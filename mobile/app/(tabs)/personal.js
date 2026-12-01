import { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, KeyboardAvoidingView } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { FEATURES, OWNER_ACCESS_NOTICE } from '../../lib/edition';
import { useAuth } from '../../lib/AuthContext';
import { useGroup } from '../../lib/GroupContext';
import { usePersonalBalances } from '../../lib/usePersonalBalances';
import { createGroup, addExpensesToGroups } from '../../lib/firebase';
import { directGroupId, memberNameForEmail, planPersonalSettlement, uniqueMemberName, formatCurrency, parseAmountInput, todayISO, isValidISODate, waitForSave, exampleEntry } from '../../lib/utils';
import { notify } from '../../lib/dialogs';
import { reportError } from '../../lib/errorReporting';
import AppHeader from '../../components/AppHeader';
import Card from '../../components/Card';
import DateField from '../../components/DateField';

const label = 'font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1';
const input = 'font-body text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper h-11';

function firstName(user) {
  const first = String(user?.displayName || user?.email || 'Me').trim().split(/[\s@]+/)[0];
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function Summary({ owedToMe, iOwe, net }) {
  return (
    <Card className="px-4 py-4">
      <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1">Overall</Text>
      <Text className={`font-display text-2xl ${net > 0 ? 'text-ledger-green' : net < 0 ? 'text-stamp-red' : 'text-ink'}`}>
        {net > 0 ? `You are owed ${formatCurrency(net)}` : net < 0 ? `You owe ${formatCurrency(-net)}` : 'You are all settled up'}
      </Text>
      <View className="flex-row mt-3" style={{ gap: 12 }}>
        <View className="flex-1 rounded-xl border border-ink/10 bg-paper px-3 py-2">
          <Text className="font-body text-2xs text-muted-text">You Are Owed</Text>
          <Text className="font-mono-bold text-sm text-ledger-green">{formatCurrency(owedToMe)}</Text>
        </View>
        <View className="flex-1 rounded-xl border border-ink/10 bg-paper px-3 py-2">
          <Text className="font-body text-2xs text-muted-text">You Owe</Text>
          <Text className="font-mono-bold text-sm text-stamp-red">{formatCurrency(iOwe)}</Text>
        </View>
      </View>
    </Card>
  );
}

function PersonRow({ person, directId, onSettle, onAddExpense, directReady }) {
  const [open, setOpen] = useState(false);
  const [settling, setSettling] = useState(false);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const owes = person.net > 0;
  const settled = person.net === 0;
  const hasOpenGroups = person.perGroup.some((g) => g.net !== 0);
  // Owing in one group what is owed in another: nothing to pay, but each group still shows its debt.
  const cancelsOut = settled && hasOpenGroups;
  const placeName = (groupId) => {
    const group = person.perGroup.find((g) => g.groupId === groupId);
    return !group || group.kind === 'direct' ? 'Directly' : group.groupName;
  };
  const paying = cancelsOut ? 0 : parseAmountInput(amount) || 0;
  const plan = settling && (cancelsOut || paying > 0) ? planPersonalSettlement(person, paying, directId) : [];

  function startSettle() {
    setAmount(String(Math.abs(person.net)));
    setDate(todayISO());
    setNote('');
    setSettling(true);
  }

  async function handleSave() {
    if (!cancelsOut && !(paying > 0)) return notify('Check the Amount', 'Type how much was paid.');
    if (!isValidISODate(date)) return notify('Check the Date', 'Pick a valid date.');
    setSaving(true);
    try {
      await onSettle(person, paying, date, note.trim());
      setSettling(false);
    } catch (err) {
      notify('Could Not Save', err?.message || String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View className="rounded-xl border border-ink/10 bg-paper mb-2">
      <Pressable onPress={() => setOpen((v) => !v)} className="flex-row items-center px-3.5 py-3">
        <View className="w-9 h-9 rounded-full bg-ledger-green/15 items-center justify-center mr-3">
          <Text className="font-body-semibold text-sm text-ledger-green">{person.name.charAt(0).toUpperCase()}</Text>
        </View>
        <View className="flex-1 min-w-0">
          <Text className="font-body-semibold text-sm text-ink" numberOfLines={1}>{person.name}</Text>
          <Text className="font-body text-2xs text-muted-text" numberOfLines={1}>{person.email}</Text>
        </View>
        {settled ? (
          <Text className="font-body text-xs text-muted-text ml-3">settled up</Text>
        ) : (
          <View className="items-end ml-3">
            <Text className="font-body text-2xs text-muted-text">{owes ? 'owes you' : 'you owe'}</Text>
            <Text className={`font-mono-bold text-sm ${owes ? 'text-ledger-green' : 'text-stamp-red'}`}>{formatCurrency(Math.abs(person.net))}</Text>
          </View>
        )}
      </Pressable>

      {open ? (
        <View className="px-3.5 pb-3 pt-1 border-t border-ink/10">
          {person.perGroup.map((g) => (
            <View key={g.groupId} className="flex-row justify-between py-1" style={{ gap: 12 }}>
              <Text className="font-body text-xs text-muted-text flex-1" numberOfLines={1}>{g.kind === 'direct' ? 'Directly' : g.groupName}</Text>
              <Text className={`font-mono-medium text-xs ${g.net === 0 ? 'text-muted-text' : g.net > 0 ? 'text-ledger-green' : 'text-stamp-red'}`}>
                {g.net === 0 ? 'settled' : g.net > 0 ? `owes you ${formatCurrency(g.net)}` : `you owe ${formatCurrency(-g.net)}`}
              </Text>
            </View>
          ))}

          {settling ? (
            <View className="mt-3">
              <Text className="font-body text-xs text-muted-text mb-2">
                {cancelsOut
                  ? 'What you owe each other cancels out across groups. This marks each group settled; no money changes hands.'
                  : `${owes ? `${person.name} paid you back.` : `You paid ${person.name} back.`} This records a payment, not an expense, in the groups it pays off.`}
              </Text>
              <View className="flex-row" style={{ gap: 8 }}>
                {cancelsOut ? null : (
                  <View className="flex-1">
                    <Text className={label}>Amount (₹)</Text>
                    <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" className={input} />
                  </View>
                )}
                <View className="flex-1">
                  <Text className={label}>Date</Text>
                  <DateField value={date} onChange={setDate} className={input} />
                </View>
              </View>
              <Text className={`${label} mt-2`}>Note (Optional)</Text>
              <TextInput value={note} onChangeText={setNote} placeholder="UPI, cash..." className={input} />
              {plan.map((line) => (
                <Text key={line.groupId} className="font-body text-xs text-muted-text mt-1.5">
                  {placeName(line.groupId)}: {line.theyPaid ? `${person.name} pays you` : `you pay ${person.name}`} {formatCurrency(line.amount)}
                </Text>
              ))}
              <View className="flex-row gap-2 mt-3">
                <Pressable onPress={handleSave} disabled={saving} className="px-4 py-2.5 rounded-lg bg-ledger-green disabled:opacity-50">
                  <Text className="font-body-semibold text-xs text-white">{saving ? 'Saving...' : cancelsOut ? 'Mark Settled' : 'Record Payment'}</Text>
                </Pressable>
                <Pressable onPress={() => setSettling(false)} className="px-4 py-2.5 rounded-lg border border-ink/15">
                  <Text className="font-body-semibold text-xs text-muted-text">Cancel</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View className="flex-row gap-2 mt-3">
              {hasOpenGroups ? (
                <Pressable onPress={startSettle} className="px-3.5 py-2 rounded-lg bg-ledger-green">
                  <Text className="font-body-semibold text-xs text-white">Settle Up</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => onAddExpense(person)} className="px-3.5 py-2 rounded-lg border border-ink/15">
                <Text className="font-body-semibold text-xs text-ink">{directReady ? 'Add Expense' : 'Add Expense Together'}</Text>
              </Pressable>
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

function PersonalScreen() {
  const { user } = useAuth();
  const example = exampleEntry(user);
  const { groups, selectGroup } = useGroup();
  const router = useRouter();
  const me = String(user?.email || '').toLowerCase();
  const { loading, people, owedToMe, iOwe, net, groupData } = usePersonalBalances(groups, me);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [adding, setAdding] = useState(false);

  // My name as the people I already share groups with know me; the Google first name otherwise.
  function myNameAnywhere() {
    for (const g of groups || []) {
      const found = memberNameForEmail(groupData[g.id]?.memberDocs, me);
      if (found) return found;
    }
    return firstName(user);
  }

  // The hidden two-person ledger with this person, created on first use. Returns { id, myName, theirName, saved };
  // `saved` is set only while the server does not have the ledger yet.
  function ensureDirect(otherEmail, otherName) {
    const id = directGroupId(me, otherEmail);
    const existing = (groups || []).find((g) => g.id === id);
    if (existing) {
      const docs = groupData[id]?.memberDocs || [];
      return {
        id,
        myName: memberNameForEmail(docs, me) || myNameAnywhere(),
        theirName: memberNameForEmail(docs, otherEmail) || otherName,
        saved: existing.unsaved ? new Promise(() => {}) : null,
      };
    }
    const mine = myNameAnywhere();
    const theirs = uniqueMemberName(otherName, [mine]);
    const { saved } = createGroup({
      id,
      kind: 'direct',
      name: `${mine} & ${theirs}`,
      owner: { uid: user.uid, email: me, name: mine },
      others: [{ name: theirs, email: otherEmail }],
    });
    return { id, myName: mine, theirName: theirs, saved };
  }

  // Opens the ledger with someone, in the Groups tab. A new one is waited for only so long.
  async function openDirect(otherEmail, otherName) {
    const { id, saved } = ensureDirect(otherEmail, otherName);
    if (saved && !(await waitForSave(saved))) {
      saved.catch((err) => reportError(err, 'Could not create the one-to-one tab'));
      notify('Not Synced Yet', 'It is saved on this device. You can open it once it reaches the server - check your connection.');
      return;
    }
    selectGroup(id);
    router.push('/groups');
  }

  async function handleAddPerson() {
    setAdding(true);
    try {
      const otherEmail = email.trim().toLowerCase();
      if (otherEmail === me) throw new Error("That's your own email.");
      await openDirect(otherEmail, name.trim() || otherEmail.split('@')[0]);
      setName('');
      setEmail('');
    } catch (err) {
      notify('Could Not Add', err?.message || 'Something went wrong.');
    } finally {
      setAdding(false);
    }
  }

  async function handleAddExpense(person) {
    try {
      await openDirect(person.email, person.name);
    } catch (err) {
      notify('Could Not Open', err?.message || 'Something went wrong.');
    }
  }

  // The payment is entered in the groups it pays off (planPersonalSettlement), so each group's balance
  // changes with it and the same debt can't be settled a second time there.
  async function handleSettle(person, amount, date, note) {
    const directId = directGroupId(me, person.email);
    const plan = planPersonalSettlement(person, amount, directId);
    const direct = plan.some((line) => line.groupId === directId) ? ensureDirect(person.email, person.name) : null;
    const partOf = plan.length > 1 && amount > 0 ? `Part of a ${formatCurrency(amount)} payment` : '';
    const lines = plan.map((line) => {
      const docs = groupData[line.groupId]?.memberDocs;
      const myName = line.groupId === directId ? direct.myName : memberNameForEmail(docs, me);
      const theirName = line.groupId === directId ? direct.theirName : memberNameForEmail(docs, person.email);
      return {
        groupId: line.groupId,
        entry: {
          amount: line.amount,
          payer: line.theyPaid ? theirName : myName,
          owedBy: line.theyPaid ? myName : theirName,
          splitType: 'settlement',
          split: true,
          category: 'Settlement',
          note: [note, partOf].filter(Boolean).join(' · '),
          date,
          ledger: 'household',
        },
      };
    });
    // Not awaited: offline it is queued, and the form must not sit waiting for a connection.
    addExpensesToGroups(lines).catch((err) => notify('Could Not Save', err?.message || String(err)));
  }

  return (
    <View className="flex-1 bg-paper">
      <AppHeader badge="👤 Personal" />
      <KeyboardAvoidingView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
          <View className="px-4" style={{ gap: 12 }}>
            <Summary owedToMe={owedToMe} iOwe={iOwe} net={net} />

            <Card className="px-4 py-4">
              <Text className="font-display text-lg text-ink mb-2">Balances</Text>
              {groups === null || loading ? (
                <Text className="font-body text-sm text-muted-text">Loading...</Text>
              ) : people.length === 0 ? (
                <Text className="font-body text-sm text-muted-text">
                  Nothing yet. Add a person below to split expenses one-to-one, or start a group in the Groups tab.
                </Text>
              ) : (
                people.map((p) => (
                  <PersonRow
                    key={p.email}
                    person={p}
                    directId={directGroupId(me, p.email)}
                    onSettle={handleSettle}
                    onAddExpense={handleAddExpense}
                    directReady={(groups || []).some((g) => g.id === directGroupId(me, p.email))}
                  />
                ))
              )}
            </Card>

            <Card className="px-4 py-4">
              <Text className="font-display text-lg text-ink mb-1">Split with Someone</Text>
              <Text className="font-body text-xs text-muted-text mb-3">
                Add a person by Gmail to keep a one-to-one tab with them, outside any group. They need to sign in with that Google account to see it.
              </Text>
              <Text className={label}>Name</Text>
              <TextInput value={name} onChangeText={setName} placeholder={example.name} className={`${input} mb-2`} />
              <Text className={label}>Gmail</Text>
              <View className="flex-row gap-2">
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder={example.email}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  className={`${input} flex-1`}
                />
                <Pressable onPress={handleAddPerson} disabled={adding || !email.trim()} className="h-11 px-5 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50">
                  <Text className="font-body-semibold text-white text-sm">{adding ? 'Adding...' : 'Add'}</Text>
                </Pressable>
              </View>
            </Card>
            {/* Also here: someone already signed in does not see the sign-in screen again. */}
            <Text className="font-body text-2xs text-muted-text text-center px-4">{OWNER_ACCESS_NOTICE}</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// Shared edition only. The admin app has no Personal tab.
export default function Personal() {
  if (!FEATURES.groups) return <Redirect href="/household" />;
  return <PersonalScreen />;
}
