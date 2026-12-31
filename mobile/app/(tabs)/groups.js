import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, KeyboardAvoidingView } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { FEATURES } from '../../lib/edition';
import { useAuth } from '../../lib/AuthContext';
import { useGroup } from '../../lib/GroupContext';
import { createGroup, subscribeToMembers, ensureOwnMemberDoc, isReadOnly } from '../../lib/firebase';
import { groupDisplayName, waitForSave, googleFirstName, formatCurrency, EXAMPLE_GROUP } from '../../lib/utils';
import { usePersonalBalances } from '../../lib/usePersonalBalances';
import { navOrigin } from '../../lib/navOrigin';
import { notify } from '../../lib/dialogs';
import { reportError } from '../../lib/errorReporting';
import AppHeader from '../../components/AppHeader';
import Card from '../../components/Card';
import GroupPeople from '../../components/GroupPeople';
import { HouseholdScreen } from './household';

const label = 'font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1';
const input = 'font-body text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper h-11';

// Above the open group's ledger: where you are, who is in it, and a way back.
function GroupHeader() {
  const { user } = useAuth();
  const { activeGroup, selectGroup } = useGroup();
  const router = useRouter();
  const [showPeople, setShowPeople] = useState(false);
  const [memberDocs, setMemberDocs] = useState([]);
  const me = String(user?.email || '').toLowerCase();

  // A group whose creation was interrupted, or one you were added to, may lack your own person record.
  useEffect(
    () =>
      subscribeToMembers(
        (data) => {
          const docs = data.rawDocs || [];
          setMemberDocs(docs);
          if (docs.length && !isReadOnly() && !docs.some((m) => String(m.email || '').toLowerCase() === me)) {
            ensureOwnMemberDoc(user).catch((err) => reportError(err, 'Could not add you to the group'));
          }
        },
        (err) => reportError(err, 'Could not load people'),
      ),
    [me, user],
  );

  if (!activeGroup) return null;
  const isDirect = activeGroup.kind === 'direct';
  const title = isDirect ? `You & ${groupDisplayName(activeGroup, me, memberDocs)}` : activeGroup.name;

  return (
    <Card className="px-4 py-3 mb-3">
      <View className="flex-row items-center justify-between">
        <Pressable
          onPress={() => {
            selectGroup(null);
            if (isDirect && navOrigin.directFrom === 'personal') router.push('/personal');
          }}
          hitSlop={8}
        >
          <Text className="font-body-semibold text-xs text-ledger-green">{isDirect && navOrigin.directFrom === 'personal' ? '← Personal' : '← All groups'}</Text>
        </Pressable>
        <Pressable onPress={() => setShowPeople((v) => !v)} hitSlop={8}>
          <Text className="font-body-semibold text-xs text-ledger-green">
            {activeGroup.memberEmails.length} {activeGroup.memberEmails.length === 1 ? 'person' : 'people'} {showPeople ? '▴' : '▾'}
          </Text>
        </Pressable>
      </View>
      <Text className="font-display text-xl text-ink mt-1" numberOfLines={1}>{title}</Text>
      {activeGroup.memberEmails.length < 2 && !isDirect ? (
        <Text className="font-body text-xs text-muted-text mt-1">Add the people you share expenses with to start splitting.</Text>
      ) : null}
      {showPeople || (activeGroup.memberEmails.length < 2 && !isDirect) ? (
        <View className="mt-3 pt-3 border-t border-ink/10">
          <GroupPeople />
        </View>
      ) : null}
    </Card>
  );
}

function GroupList() {
  const { user } = useAuth();
  const { groups, selectGroup } = useGroup();
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const shared = (groups || []).filter((g) => g.kind === 'group');
  // The hidden one-to-one ledgers (what Personal > Add Expense opens), listed here too, with who and how much.
  const me = String(user?.email || '').toLowerCase();
  const direct = useMemo(() => (groups || []).filter((g) => g.kind === 'direct'), [groups]);
  const { people, groupData, loading: directLoading } = usePersonalBalances(groups === null ? null : direct, me);

  async function handleCreate() {
    if (!name.trim()) return;
    setCreating(true);
    try {
      const { id, saved } = createGroup({
        name,
        owner: { uid: user.uid, email: user.email, name: googleFirstName(user) },
      });
      const reached = await waitForSave(saved);
      setName('');
      if (reached) {
        selectGroup(id);
        return;
      }
      saved.catch((err) => reportError(err, 'Could not create the group'));
      notify('Not Synced Yet', 'The group is saved on this device, so there is no need to create it again. You can open it once it reaches the server - check your connection.');
    } catch (err) {
      notify('Could Not Create the Group', err?.message || 'Something went wrong.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <View className="flex-1 bg-paper">
      <AppHeader badge="👥 Groups" />
      <KeyboardAvoidingView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
          <View className="px-4" style={{ gap: 12 }}>
            <Card className="px-4 py-4">
              <Text className="font-display text-lg text-ink mb-1">Start a Group</Text>
              <Text className="font-body text-xs text-muted-text mb-3">A flat, a trip, a dinner - anything you split with other people. You add them next.</Text>
              <Text className={label}>Group Name</Text>
              <View className="flex-row gap-2">
                <TextInput
                  value={name}
                  onChangeText={setName}
                  onSubmitEditing={() => {
                    if (!creating && name.trim()) handleCreate();
                  }}
                  placeholder={EXAMPLE_GROUP}
                  className={`${input} flex-1`}
                />
                <Pressable onPress={handleCreate} disabled={creating || !name.trim()} className="h-11 px-5 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50">
                  <Text className="font-body-semibold text-white text-sm">{creating ? 'Creating...' : 'Create'}</Text>
                </Pressable>
              </View>
            </Card>

            <Card className="px-4 py-4">
              <Text className="font-display text-lg text-ink mb-2">Your Groups</Text>
              {groups === null ? (
                <Text className="font-body text-sm text-muted-text">Loading...</Text>
              ) : shared.length === 0 ? (
                <Text className="font-body text-sm text-muted-text">No groups yet. Start one above, or ask a friend to add your Gmail to theirs.</Text>
              ) : (
                shared.map((g) => (
                  <Pressable key={g.id} onPress={() => selectGroup(g.id)} disabled={g.unsaved} className="flex-row items-center justify-between rounded-xl border border-ink/10 bg-paper px-3.5 py-3 mb-2 disabled:opacity-50">
                    <View className="flex-1 min-w-0">
                      <Text className="font-body-semibold text-sm text-ink" numberOfLines={1}>{g.name}</Text>
                      <Text className="font-body text-2xs text-muted-text">
                        {g.unsaved ? 'Waiting to sync' : `${g.memberEmails.length} ${g.memberEmails.length === 1 ? 'person' : 'people'}`}
                      </Text>
                    </View>
                    <Text className="font-body-semibold text-ledger-green">›</Text>
                  </Pressable>
                ))
              )}
            </Card>

            {direct.length ? (
              <Card className="px-4 py-4">
                <Text className="font-display text-lg text-ink mb-1">Directly with People</Text>
                <Text className="font-body text-xs text-muted-text mb-3">Expenses you share one-to-one, outside any group.</Text>
                {direct.map((g) => {
                  const person = people.find((p) => p.perGroup.some((x) => x.groupId === g.id));
                  const net = person?.perGroup.find((x) => x.groupId === g.id)?.net ?? 0;
                  const name = person?.name || groupDisplayName(g, me, groupData[g.id]?.memberDocs);
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => {
                        navOrigin.directFrom = 'groups';
                        selectGroup(g.id);
                      }}
                      disabled={g.unsaved}
                      className="flex-row items-center justify-between rounded-xl border border-ink/10 bg-paper px-3.5 py-3 mb-2 disabled:opacity-50"
                    >
                      <View className="flex-1 min-w-0">
                        <Text className="font-body-semibold text-sm text-ink" numberOfLines={1}>You & {name}</Text>
                        <Text className={`font-mono-medium text-2xs mt-0.5 ${g.unsaved || directLoading || net === 0 ? 'text-muted-text' : net > 0 ? 'text-ledger-green' : 'text-stamp-red'}`}>
                          {g.unsaved ? 'Waiting to sync' : directLoading ? 'Loading…' : net === 0 ? 'settled up' : net > 0 ? `${name} owes you ${formatCurrency(net)}` : `you owe ${name} ${formatCurrency(-net)}`}
                        </Text>
                      </View>
                      <Text className="font-body-semibold text-ledger-green">›</Text>
                    </Pressable>
                  );
                })}
              </Card>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function GroupsScreen() {
  const { activeGroup } = useGroup();
  // key: opening another group remounts the ledger so no list or form carries over from the last one.
  if (activeGroup) return <HouseholdScreen key={activeGroup.id} topSlot={<GroupHeader />} />;
  return <GroupList />;
}

// Shared edition only. The admin app has no groups.
export default function Groups() {
  if (!FEATURES.groups) return <Redirect href="/household" />;
  return <GroupsScreen />;
}
