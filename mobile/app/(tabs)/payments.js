import { Redirect } from 'expo-router';
import { FEATURES } from '../../lib/edition';
import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator, ScrollView, KeyboardAvoidingView } from 'react-native';
import { notify } from '../../lib/dialogs';
import {
  subscribeToExpenses,
  subscribeToCategories,
  subscribeToMembers,
  subscribeToPaymentReminderConfig,
  subscribeToCreditCards,
  subscribeToCardTransactions,
  addExpense,
  deleteExpense,
  deleteCardTransaction,
  clearTripRollupPointer,
} from '../../lib/firebase';
import { useUndoDelete } from '../../lib/useUndoDelete';
import { usePaymentInstruments } from '../../lib/usePaymentInstruments';
import { DEFAULT_PERSONS, computeBalance, todayISO, formatCurrency, parseAmountInput, isValidISODate } from '../../lib/utils';
import { reportError } from '../../lib/errorReporting';
import AppHeader from '../../components/AppHeader';
import Card from '../../components/Card';
import PickerField from '../../components/PickerField';
import DateField from '../../components/DateField';
import BalanceStrip from '../../components/BalanceStrip';
import EntryList from '../../components/EntryList';
import PaymentReminderBanner from '../../components/PaymentReminderBanner';
import UndoToast from '../../components/UndoToast';

// The early return lives in this hook-free wrapper so the body's hooks run
// in the same order on every render - returning before a later useMemo
// crashed the whole tab ("Rendered more/fewer hooks") whenever the first
// points entry arrived or the last one was deleted.
function RewardPointsCard(props) {
  const hasPoints = props.travelEntries.some((e) => Number(e.rewardPoints || 0) !== 0)
    || props.entries.some((e) => Number(e.rewardPoints || 0) !== 0);
  if (!hasPoints) return null;
  return <RewardPointsCardBody {...props} />;
}

function RewardPointsCardBody({ entries, travelEntries, dbMembers, onSaveError }) {
  // A trip rollup line carries that trip's points balance, but the trip's own
  // travel entries are already counted below - including both counted every
  // rolled-up trip's points twice.
  const pointsEntries = useMemo(() => entries.filter((e) => !e.isTripRollup), [entries]);
  const pointsBalance = useMemo(
    () => computeBalance([...pointsEntries, ...travelEntries], null, dbMembers, 'rewardPoints'),
    [pointsEntries, travelEntries, dbMembers],
  );

  const [settling, setSettling] = useState(false);
  const [amount, setAmount] = useState('');
  const [payer, setPayer] = useState('');
  const [owedBy, setOwedBy] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  function startSettling() {
    const [defaultPayer, defaultOwedBy] =
      pointsBalance.status === 'settled' ? [dbMembers[0] || '', dbMembers[1] || ''] : [pointsBalance.debtor, pointsBalance.creditor];
    setAmount(pointsBalance.status === 'settled' ? '' : Math.round(pointsBalance.amount).toString());
    setPayer(defaultPayer);
    setOwedBy(defaultOwedBy);
    setDate(todayISO());
    setNote('');
    setSettling(true);
  }

  const parsedAmount = parseAmountInput(amount) || 0;
  const previewBalance = useMemo(() => {
    if (!parsedAmount || !payer || !owedBy || payer === owedBy) return null;
    return computeBalance(
      [...pointsEntries, ...travelEntries, { rewardPoints: parsedAmount, payer, owedBy, splitType: 'settlement', split: true }],
      null,
      dbMembers,
      'rewardPoints',
    );
  }, [pointsEntries, travelEntries, parsedAmount, payer, owedBy, dbMembers]);

  async function handleConfirm() {
    const parsed = Math.round(parseAmountInput(amount) || 0);
    if (!payer || !owedBy || payer === owedBy) return;
    if (!(parsed > 0)) {
      notify('Check the points', 'Enter a whole number of points, like 1500.');
      return;
    }
    if (!isValidISODate(date)) {
      notify('Check the date', 'Use the format YYYY-MM-DD.');
      return;
    }
    setSaving(true);
    try {
      await addExpense({
        amount: 0,
        payer,
        owedBy,
        splitType: 'settlement',
        split: true,
        category: 'Settlement',
        note: note.trim(),
        date,
        ledger: 'household',
        tripId: null,
        rewardPoints: parsed,
      });
      setSettling(false);
    } catch (err) {
      onSaveError?.(err);
      notify('Could not save', err?.message || String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="px-5 py-4 mb-4">
      <View className="flex-col sm:flex-row sm:items-center sm:justify-between" style={{ gap: 16 }}>
        <View className="sm:flex-1">
          <Text className="font-display text-lg text-ink mb-1">Reward Points Owed</Text>
          {pointsBalance.status === 'settled' ? (
            <Text className="font-body-semibold text-sm text-ledger-green">All settled up across every trip</Text>
          ) : (
            <Text className="font-body text-base text-ink">
              💳 <Text className="font-body-semibold text-stamp-red">{pointsBalance.debtor}</Text>
              <Text> owes </Text>
              <Text className="font-body-semibold text-ledger-green">{pointsBalance.creditor}</Text>
              <Text> </Text>
              <Text className="font-mono-bold text-lg text-ink">{Math.round(pointsBalance.amount).toLocaleString('en-IN')} pts</Text>
            </Text>
          )}
          <Text className="font-body text-xs text-muted-text mt-1">Combined across every trip's reward points, not just one.</Text>
        </View>

        {!settling && (
          <Pressable onPress={startSettling} className="w-full sm:w-auto min-h-9 px-3.5 rounded-lg bg-ledger-green items-center justify-center">
            <Text className="font-body-semibold text-xs text-white">Record Points Payment</Text>
          </Pressable>
        )}
      </View>

      {settling && (
        <View className="mt-4 pt-4 border-t border-ink/10">
          <Text className="font-body text-sm text-ink mb-3">
            Record a real points transfer - either direction, any amount. It doesn't have to match the balance above
            or pay it down; this just logs points that actually changed hands.
          </Text>

          <View className="flex-row flex-wrap mb-3" style={{ gap: 12 }}>
            <View className="w-[calc(50%-6px)]">
              <PickerField label="Paid by" value={payer} options={dbMembers} onChange={setPayer} />
            </View>
            <View className="w-[calc(50%-6px)]">
              <PickerField label="Paid to" value={owedBy} options={dbMembers} onChange={setOwedBy} />
            </View>
          </View>
          {payer && owedBy && payer === owedBy && (
            <Text className="font-body text-xs text-stamp-red mb-3">"Paid by" and "Paid to" can't be the same person.</Text>
          )}

          <View className="flex-row flex-wrap" style={{ gap: 12 }}>
            <View className="w-[calc(50%-6px)] sm:w-[calc(33.333%-8px)]">
              <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1">Points</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="number-pad"
                className="font-mono-bold text-base text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper shadow-2xs"
              />
            </View>

            <View className="w-[calc(50%-6px)] sm:w-[calc(33.333%-8px)]">
              <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1">Date</Text>
              <DateField
                value={date}
                onChange={setDate}
                className="font-body-medium text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper shadow-2xs"
              />
            </View>

            <View className="w-full sm:w-[calc(33.333%-8px)]">
              <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1">Note (optional)</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="e.g. Transferred miles"
                className="font-body-medium text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper shadow-2xs"
              />
            </View>
          </View>

          {parsedAmount > 0 && previewBalance && (
            <Text className="font-body text-xs text-muted-text mt-3 mb-3">
              {previewBalance.status === 'settled' ? (
                <Text className="font-body-semibold text-ledger-green">This fully settles the points balance.</Text>
              ) : (
                <>
                  After this, <Text className="font-body-semibold text-ink">{previewBalance.debtor}</Text> will owe{' '}
                  <Text className="font-body-semibold text-ink">{previewBalance.creditor}</Text>{' '}
                  <Text className="font-mono-bold text-ink">{Math.round(previewBalance.amount).toLocaleString('en-IN')} pts</Text>.
                </>
              )}
            </Text>
          )}

          <View className="flex-row gap-2 mt-3">
            <Pressable
              onPress={handleConfirm}
              disabled={saving || !amount || !payer || !owedBy || payer === owedBy}
              className="flex-1 min-h-10 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50"
            >
              {saving ? <ActivityIndicator color="white" /> : <Text className="font-body-semibold text-xs text-white">Record Points Payment</Text>}
            </Pressable>
            <Pressable
              onPress={() => setSettling(false)}
              disabled={saving}
              className="flex-1 min-h-10 rounded-lg border border-ink/15 items-center justify-center disabled:opacity-50"
            >
              <Text className="font-body-semibold text-xs text-ink">Cancel</Text>
            </Pressable>
          </View>
        </View>
      )}
    </Card>
  );
}

function PaymentsScreen() {
  const [entries, setEntries] = useState(null);
  const [travelEntries, setTravelEntries] = useState([]);
  const [members, setMembers] = useState(DEFAULT_PERSONS);
  const [categories, setCategories] = useState([]);
  const [reminderConfig, setReminderConfig] = useState({ enabled: true, amountThreshold: 2000 });
  const [creditCards, setCreditCards] = useState([]);
  const [cardTransactions, setCardTransactions] = useState([]);
  const instruments = usePaymentInstruments(creditCards);

  // Mirrors household.js/travel.js - deleting a linked entry also deletes
  // the card transaction it created (see AddEntryForm's handleSubmit).
  async function deletePaymentsEntry(id) {
    const entry = [...(entries || []), ...travelEntries].find((e) => e.id === id);
    await deleteExpense(id);
    if (entry?.isTripRollup) {
      clearTripRollupPointer(id).catch((err) => reportError(err, "Deleted the trip line, but couldn't reset the trip's rollup"));
    }
    if (entry?.cardTransactionId) {
      try {
        await deleteCardTransaction(entry.cardTransactionId);
      } catch (err) {
        reportError(err, 'Deleted the entry, but could not remove its linked card transaction');
      }
    }
  }

  const { pendingDeletes, handleDelete, handleUndo, pendingDeleteList } = useUndoDelete(deletePaymentsEntry, (err) =>
    reportError(err, 'Could not delete entry'),
  );

  useEffect(() => subscribeToExpenses('household', setEntries, (err) => reportError(err, 'Could not load household entries')), []);
  useEffect(() => subscribeToExpenses('travel', setTravelEntries, (err) => reportError(err, 'Could not load travel entries')), []);
  useEffect(
    () =>
      subscribeToMembers(
        (data) => data.members?.length && setMembers(data.members),
        (err) => reportError(err, 'Could not load members'),
      ),
    [],
  );
  useEffect(
    () =>
      subscribeToCategories(
        (data) => setCategories(data.household || []),
        (err) => reportError(err, 'Could not load categories'),
      ),
    [],
  );
  useEffect(() => subscribeToPaymentReminderConfig(setReminderConfig), []);
  useEffect(() => subscribeToCreditCards(setCreditCards, (err) => reportError(err, 'Could not load credit cards')), []);
  useEffect(() => subscribeToCardTransactions(setCardTransactions, (err) => reportError(err, 'Could not load card transactions')), []);

  const paymentEntries = useMemo(
    () => (entries || []).filter((e) => e.splitType === 'settlement' || e.isTripRollup),
    [entries],
  );

  return (
    <View className="flex-1 bg-paper">
      <AppHeader badge="💰 Payments" />
      <KeyboardAvoidingView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        {/* BalanceStrip and RewardPointsCard both have their own internal
            sm:-breakpoint layouts (settlement forms meant to spread across
            a wide row) that break when squeezed into the narrow lg:w-96
            rail below - Tailwind's sm:/lg: breakpoints key off viewport
            width, not a container's actual width, so at a wide viewport
            they'd still switch into a wide-row layout inside a box nowhere
            near wide enough. Kept full-width here instead, matching
            BalanceStrip's placement on the Travel tab. */}
        <View className="px-4">
          {entries && <PaymentReminderBanner entries={entries} dbMembers={members} config={reminderConfig} />}
          {entries && <BalanceStrip entries={entries} ledger="household" dbMembers={members} instruments={instruments} />}
          {entries && <RewardPointsCard entries={entries} travelEntries={travelEntries} dbMembers={members} />}
        </View>

        <EntryList
          title="Payment History"
          emptyMessage="No payments recorded yet - settle up Household above, or add a finished trip's balance from its own Trip Summary."
          entries={paymentEntries}
          ledger="household"
          members={members}
          categories={categories}
          instruments={instruments}
          creditCards={creditCards}
          cardTransactions={cardTransactions}
          pendingDeletes={pendingDeletes}
          onDelete={handleDelete}
          onSaveError={(err) => reportError(err, 'Could not save changes')}
        />
      </ScrollView>
      </KeyboardAvoidingView>

      <UndoToast
        pendingDeleteList={pendingDeleteList}
        getLabel={(entry) => `Deleted ${entry.note ? `"${entry.note}"` : entry.category} - ${formatCurrency(entry.amount)}`}
        onUndo={handleUndo}
      />
    </View>
  );
}

// Not part of every edition (see lib/edition.js): where this screen is switched off, anyone who lands on its
// URL goes to Household, and none of its data subscriptions ever start.
export default function Payments() {
  if (!FEATURES.payments) return <Redirect href="/household" />;
  return <PaymentsScreen />;
}
