import { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { subscribeToMembers, addGroupMember, leaveGroup, renameGroup, setOwnName, checkGroupMemberRemoval, removeGroupMember } from '../lib/firebase';
import { describeSettlements, exampleEmail, memberLabels } from '../lib/utils';
import { useAuth } from '../lib/AuthContext';
import { useGroup } from '../lib/GroupContext';
import { notify, confirmAsync } from '../lib/dialogs';
import { reportError } from '../lib/errorReporting';

const label = 'font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1';
const input = 'font-body text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper h-11';

// Shared edition: who is in the open group, and adding people to it. Everyone here has to sign in with
// the Google account whose email you add - that is how they see the group. Members can add people; only
// the owner renames or deletes the group and removes people; anyone but the owner can leave. Leaving and
// removing both need that person to be settled up.
// onClosed: the group is no longer open (left or deleted).
export default function GroupPeople({ onClosed = null }) {
  const { user } = useAuth();
  const { activeGroup, selectGroup, removeGroup } = useGroup();
  const [memberDocs, setMemberDocs] = useState([]);
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [newName, setNewName] = useState('');
  const [removing, setRemoving] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [renaming, setRenaming] = useState(null); // { name } while you are changing your own name
  const [savingName, setSavingName] = useState(false);

  useEffect(
    () => (activeGroup ? subscribeToMembers((data) => setMemberDocs(data.rawDocs || []), (err) => reportError(err, 'Could not load people')) : undefined),
    [activeGroup],
  );

  if (!activeGroup) return null;
  const me = String(user?.email || '').toLowerCase();
  const isOwner = activeGroup.ownerUid === user?.uid;
  const isDirect = activeGroup.kind === 'direct';
  const labels = memberLabels(memberDocs);
  const nameByEmail = Object.fromEntries(memberDocs.map((m) => [String(m.email || '').toLowerCase(), m.name]));
  // Added by someone else and not signed in yet: listed by their email until they do.
  const invited = new Set(memberDocs.filter((m) => m.provisional).map((m) => String(m.email || '').toLowerCase()));

  async function handleAdd() {
    setSaving(true);
    try {
      await addGroupMember({ email });
      setEmail('');
    } catch (err) {
      notify('Could Not Add', err?.message || 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  }

  async function handleLeave() {
    setLeaving(true);
    try {
      const { openLines } = await checkGroupMemberRemoval(me);
      if (openLines.length) {
        notify('You Are Not Settled Up', `Record these payments first, then leave:\n\n${describeSettlements(openLines)}`);
        return;
      }
      const ok = await confirmAsync({
        title: `Leave ${activeGroup.name}?`,
        message: "You'll lose access to this group. Your past expenses stay in it, so everyone's balances still add up.",
        confirmLabel: 'Leave',
      });
      if (!ok) return;
      await leaveGroup(me);
      selectGroup(null);
      onClosed?.();
    } catch (err) {
      notify('Could Not Leave', err?.message || 'Something went wrong.');
    } finally {
      setLeaving(false);
    }
  }

  async function handleRemove(memberEmail) {
    const who = labels.get(memberEmail) || memberEmail;
    setRemoving(memberEmail);
    try {
      const { openLines } = await checkGroupMemberRemoval(memberEmail);
      if (openLines.length) {
        notify(`${who} Is Not Settled Up`, `Record these payments first, then remove them:\n\n${describeSettlements(openLines)}`);
        return;
      }
      const ok = await confirmAsync({
        title: `Remove ${who} from ${activeGroup.name}?`,
        message: "They lose access to this group. Past expenses stay as they are, so everyone's balances still add up.",
        confirmLabel: 'Remove',
      });
      if (ok) await removeGroupMember(memberEmail);
    } catch (err) {
      notify('Could Not Remove', err?.message || 'Something went wrong.');
    } finally {
      setRemoving('');
    }
  }

  async function handleDelete() {
    const group = activeGroup;
    const others = group.memberEmails.length - 1;
    const ok = await confirmAsync({
      title: `Delete ${group.name}?`,
      message: `This permanently deletes the group and every expense in it${others ? `, for you and the ${others === 1 ? 'other person' : `${others} other people`}` : ''}. Anything still owed in it disappears from your balances. This can't be undone.`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    onClosed?.();
    try {
      await removeGroup(group.id);
    } catch (err) {
      notify('Could Not Delete the Group', `${err?.message || 'Something went wrong.'}\n\nCheck your connection, open the group and delete it again.`);
    }
  }

  async function handleRenamePerson() {
    setSavingName(true);
    try {
      await setOwnName(me, renaming.name);
      setRenaming(null);
    } catch (err) {
      notify('Could Not Rename', err?.message || 'Something went wrong.');
    } finally {
      setSavingName(false);
    }
  }

  async function handleRename() {
    try {
      await renameGroup(newName);
      setNewName('');
    } catch (err) {
      notify('Could Not Rename', err?.message || 'Something went wrong.');
    }
  }

  return (
    <View>
      {activeGroup.memberEmails.map((e) => (
        <View key={e} className="rounded-xl border border-ink/10 bg-paper px-3 py-2 mb-1.5">
        <View className="flex-row items-center">
          <View className="flex-1 min-w-0">
            <Text className="font-body-semibold text-sm text-ink" numberOfLines={1}>
              {nameByEmail[e] || e.split('@')[0]}
              {e === me ? ' (you)' : ''}
              {invited.has(e) ? <Text className="font-body text-xs text-muted-text"> · Invited</Text> : null}
            </Text>
            <Text className="font-body text-2xs text-muted-text" numberOfLines={1}>{e}</Text>
          </View>
          {e === me ? (
            <Pressable onPress={() => setRenaming(renaming ? null : { name: nameByEmail[e] || '' })} hitSlop={6} className="ml-3 px-2 py-2">
              <Text className="font-body-semibold text-xs text-ledger-green">Change Name</Text>
            </Pressable>
          ) : null}
          {!isDirect && isOwner && e !== me ? (
            <Pressable onPress={() => handleRemove(e)} disabled={Boolean(removing)} className="ml-3 px-3 py-2 rounded-lg border border-stamp-red/40 disabled:opacity-50">
              <Text className="font-body-semibold text-xs text-stamp-red">{removing === e ? 'Removing...' : 'Remove'}</Text>
            </Pressable>
          ) : null}
        </View>
        {e === me && renaming ? (
          <View className="mt-2 pt-2 border-t border-ink/10">
            <View className="flex-row gap-2">
              <TextInput value={renaming.name} onChangeText={(v) => setRenaming({ name: v })} placeholder="Your name" className={`${input} flex-1`} />
              <Pressable onPress={handleRenamePerson} disabled={savingName || !renaming.name.trim()} className="h-11 px-4 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50">
                <Text className="font-body-semibold text-white text-sm">{savingName ? 'Saving...' : 'Save'}</Text>
              </Pressable>
            </View>
            <Text className="font-body text-2xs text-muted-text mt-1.5">
              Your name is one for your whole account: this changes it everywhere, in every group and one-to-one tab.
            </Text>
          </View>
        ) : null}
        </View>
      ))}

      {isDirect ? (
        <Text className="font-body text-2xs text-muted-text mt-1">A one-to-one ledger always has exactly these two people.</Text>
      ) : (
        <View className="mt-2">
          <Text className={label}>Add a Person by Gmail</Text>
          <View className="flex-row gap-2">
            <TextInput
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={() => {
                if (!saving && email.trim()) handleAdd();
              }}
              placeholder={exampleEmail(user)}
              autoCapitalize="none"
              keyboardType="email-address"
              className={`${input} flex-1`}
            />
            <Pressable onPress={handleAdd} disabled={saving || !email.trim()} className="h-11 px-5 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50">
              <Text className="font-body-semibold text-white text-sm">{saving ? 'Adding...' : 'Add'}</Text>
            </Pressable>
          </View>
          <Text className="font-body text-2xs text-muted-text mt-1.5">
            They need to sign in to Splitkhata with that Google account to see this group. Until they do they show as "Invited"; their name appears once they sign in.
          </Text>
        </View>
      )}

      {!isDirect && isOwner ? (
        <View className="mt-4">
          <Text className={label}>Rename Group</Text>
          <View className="flex-row gap-2">
            <TextInput value={newName} onChangeText={setNewName} placeholder={activeGroup.name} className={`${input} flex-1`} />
            <Pressable onPress={handleRename} disabled={!newName.trim()} className="h-11 px-5 rounded-xl border border-ink/15 items-center justify-center disabled:opacity-50">
              <Text className="font-body-semibold text-ink text-sm">Rename</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {!isDirect && isOwner ? (
        <Pressable onPress={handleDelete} className="mt-4 self-start px-3 py-2 rounded-lg border border-stamp-red/40">
          <Text className="font-body-semibold text-xs text-stamp-red">Delete Group</Text>
        </Pressable>
      ) : null}

      {!isDirect && !isOwner ? (
        <Pressable onPress={handleLeave} disabled={leaving} className="mt-4 self-start px-3 py-2 rounded-lg border border-stamp-red/40 disabled:opacity-50">
          <Text className="font-body-semibold text-xs text-stamp-red">{leaving ? 'Checking...' : 'Leave Group'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
