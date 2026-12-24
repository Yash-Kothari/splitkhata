import { useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';
import Card from './Card';
import PickerField from './PickerField';
import { saveCardBillingCycle } from '../lib/firebase';
import {
  formatCurrency,
  listRecentCardCycles,
  getTransactionsInCycle,
  computeCardRewardLedger,
  findCycleRecord,
  isStatementOnlyCard,
  parseAmountInput,
  getRewardCreditDate,
  cycleLastDay,
  toggleNegativeText,
} from '../lib/utils';
import { chargedOf } from '../lib/forex';

function formatReward(amount, unit) {
  return unit === 'points' ? `${Math.round(amount).toLocaleString('en-IN')} pts` : formatCurrency(amount);
}

function formatDate(dateStr) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function formatCycleMonthLabel(cycle) {
  const last = cycleLastDay(cycle.cycleEnd);
  const monthName = new Date(`${last}T00:00:00`).toLocaleDateString('en-IN', { month: 'long' });
  return `${monthName} (${formatDate(cycle.cycleStart)} – ${formatDate(last)})`;
}

// RN port of web's BillingCycleRow (inside CardsManager.jsx).
// `bare` drops the row's own box and stacks Bill above Reward, for use inside a
// card (the Last Statement tile) that is already narrow.
function BillingCycleRow({ card, cycle, transactions, cycleRecord, ledger, onSaveError, bare = false }) {
  const [billDraft, setBillDraft] = useState('');
  const [pointsDraft, setPointsDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const cycleTxns = getTransactionsInCycle(transactions, card.id, cycle.cycleStart, cycle.cycleEnd);
  // Some banks round the statement to the rupee and carry the paise into the
  // next one (see computeCardRewardLedger's cycleBills).
  const bill = ledger.cycleBills[cycle.cycleStart];
  const expectedBill = bill ? bill.statement : cycleTxns.reduce((s, t) => s + chargedOf(t), 0);
  const signedRupees = (n) => `${n > 0 ? '+' : '-'}₹${Math.abs(n).toFixed(2)}`;
  // From the card's whole reward ledger, so a Diners slab remainder carried
  // in from the previous statement is counted in this one.
  const cycleResult = ledger.cycleRewards[cycle.cycleStart];
  const expectedReward = cycleResult?.totalReward ?? 0;
  const rewardUnit = cycleResult?.unit ?? ledger.unit;

  const billConfirmed = cycleRecord?.billConfirmedAt != null;
  const pointsConfirmed = cycleRecord?.pointsConfirmedAt != null;
  const paid = cycleRecord?.paidAt != null;
  const amountMismatch = billConfirmed && cycleRecord.actualBillAmount != null
    ? Math.round((cycleRecord.actualBillAmount - expectedBill) * 100) / 100
    : null;
  const rewardMismatch = pointsConfirmed && cycleRecord.actualRewardCredited != null
    ? Math.round((cycleRecord.actualRewardCredited - expectedReward) * 100) / 100
    : null;

  async function confirmBill() {
    const amount = parseAmountInput(billDraft, { allowNegative: true });
    if (amount == null) return;
    setSaving(true);
    try {
      await saveCardBillingCycle(card.id, cycle.cycleStart, { actualBillAmount: amount, billConfirmedAt: new Date().toISOString() });
      setBillDraft('');
    } catch (err) {
      onSaveError?.(err);
    } finally {
      setSaving(false);
    }
  }

  async function togglePaid() {
    setSaving(true);
    try {
      await saveCardBillingCycle(card.id, cycle.cycleStart, { paidAt: paid ? null : new Date().toISOString() });
    } catch (err) {
      onSaveError?.(err);
    } finally {
      setSaving(false);
    }
  }

  async function confirmPoints() {
    const amount = parseAmountInput(pointsDraft, { allowNegative: true });
    if (amount == null) return;
    setSaving(true);
    try {
      await saveCardBillingCycle(card.id, cycle.cycleStart, { actualRewardCredited: amount, pointsConfirmedAt: new Date().toISOString() });
      setPointsDraft('');
    } catch (err) {
      onSaveError?.(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View className={bare ? '' : 'rounded-xl border border-ink/10 bg-paper/60 px-3.5 py-3'}>
      <Text className="font-body-semibold text-sm text-ink mb-2">
        {formatDate(cycle.cycleStart)} – {formatDate(cycleLastDay(cycle.cycleEnd))}
      </Text>
      <View className={bare ? 'gap-3' : 'flex-col sm:flex-row gap-3'}>
        <View className={bare ? '' : 'sm:flex-1'}>
          <Text className="font-body text-xs text-muted-text">Bill</Text>
          <Text className="font-mono text-xs text-ink">Expected {formatCurrency(expectedBill)}</Text>
          {bill && bill.cashbackCredit ? (
            <Text className="font-body text-2xs text-muted-text">after {formatCurrency(bill.cashbackCredit)} cashback credit from the last statement</Text>
          ) : null}
          {bill && bill.carryIn !== 0 ? (
            <Text className="font-body text-2xs text-muted-text">{signedRupees(bill.carryIn)} carried in from last statement</Text>
          ) : null}
          {bill && bill.carryOut !== 0 ? (
            <Text className="font-body text-2xs text-muted-text">
              {formatCurrency(bill.rawTotal)} rounded; {signedRupees(bill.carryOut)} goes to next statement
            </Text>
          ) : null}
          {billConfirmed ? (
            <Text className={`text-xs mt-0.5 ${amountMismatch !== 0 ? 'font-mono-bold text-stamp-red' : 'font-mono text-ledger-green'}`}>
              Actual {formatCurrency(cycleRecord.actualBillAmount)}
              {cycleRecord.actualBillAmount < 0 ? ' credit' : ''}
              {amountMismatch !== 0 ? ` (${amountMismatch > 0 ? '+' : ''}${formatCurrency(amountMismatch)})` : ''}
            </Text>
          ) : (
            <View className="flex-row gap-1.5 mt-1">
              {/* A phone's decimal keypad has no minus key; a statement can be a credit (a refund landed after it was generated). */}
              <Pressable
                onPress={() => setBillDraft(toggleNegativeText)}
                accessibilityRole="button"
                accessibilityLabel="Credit balance (negative amount)"
                className={`w-8 rounded-lg border items-center justify-center ${billDraft.trim().startsWith('-') ? 'bg-ledger-green border-ledger-green' : 'bg-paper border-ink/15'}`}
              >
                <Text className={`font-body-semibold text-sm ${billDraft.trim().startsWith('-') ? 'text-white' : 'text-muted-text'}`}>−</Text>
              </Pressable>
              <TextInput
                value={billDraft}
                onChangeText={setBillDraft}
                keyboardType="decimal-pad"
                placeholder="Actual ₹"
                className="w-20 font-body text-xs text-ink border border-ink/15 rounded-lg px-2 py-1.5 bg-paper shadow-2xs"
              />
              <Pressable onPress={confirmBill} disabled={saving || !billDraft} className="px-2.5 py-1.5 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50">
                {saving ? <ActivityIndicator color="white" size="small" /> : <Text className="font-body-semibold text-2xs text-white">Confirm</Text>}
              </Pressable>
            </View>
          )}
          <Pressable onPress={togglePaid} disabled={saving} className="flex-row items-center gap-1 mt-1.5">
            <Text className={`text-xs ${paid ? 'text-ledger-green' : 'text-muted-text underline'}`}>
              {paid ? `✓ Paid ${formatDate(cycleRecord.paidAt.slice(0, 10))}` : 'Mark as paid'}
            </Text>
          </Pressable>
        </View>
        {!isStatementOnlyCard(card) && (
        <View className={bare ? 'border-t border-ink/10 pt-3' : 'border-t border-ink/10 pt-3 sm:border-t-0 sm:pt-0 sm:flex-1'}>
          <Text className="font-body text-xs text-muted-text">Reward</Text>
          <Text className="font-mono text-xs text-ink">Expected {formatReward(expectedReward, rewardUnit)}</Text>
          {pointsConfirmed ? (
            <Text className={`text-xs mt-0.5 ${rewardMismatch !== 0 ? 'font-mono-bold text-stamp-red' : 'font-mono text-ledger-green'}`}>
              Actual {formatReward(cycleRecord.actualRewardCredited, rewardUnit)}
              {rewardMismatch !== 0 ? ` (${rewardMismatch > 0 ? '+' : ''}${Math.round(rewardMismatch)})` : ''}
            </Text>
          ) : (
            <View className="flex-row gap-1.5 mt-1">
              <TextInput
                value={pointsDraft}
                onChangeText={setPointsDraft}
                keyboardType="decimal-pad"
                placeholder="Actual"
                className="w-20 font-body text-xs text-ink border border-ink/15 rounded-lg px-2 py-1.5 bg-paper shadow-2xs"
              />
              <Pressable onPress={confirmPoints} disabled={saving || !pointsDraft} className="px-2.5 py-1.5 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50">
                {saving ? <ActivityIndicator color="white" size="small" /> : <Text className="font-body-semibold text-2xs text-white">Confirm</Text>}
              </Pressable>
            </View>
          )}
        </View>
        )}
      </View>
    </View>
  );
}

// Closed billing cycles that have transactions, newest first.
function listPastCycles(card, cardTxns, today) {
  const earliestTxnDate = cardTxns.length > 0 ? cardTxns.reduce((min, t) => (t.date < min ? t.date : min), cardTxns[0].date) : null;
  if (!earliestTxnDate) return [];
  return listRecentCardCycles(card.billingCycleDay ?? 1, today, 60)
    .slice(1)
    .filter((cyc) => cyc.cycleEnd > earliestTxnDate);
}

const cycleRecordOf = (cardBillingCycles, cardId, cycle) => findCycleRecord(cardBillingCycles, cardId, cycle.cycleStart);

// The most recent closed statement, up where the card's totals are: its bill
// and reward (expected, then the bank's figure once you Confirm it), whether it
// is paid, and the day the reward lands. It writes the same fields as the
// Billing Cycle History row, which keeps the older statements.
//
// Not for a statement-only card: there you type each statement's amount yourself, so there is
// no "expected" figure to confirm, and a statement is marked paid on its own row in the list
// (the Estimated Card Bills summary reads that, not this tile's box).
export function LastStatementCard({ card, cardTxns, cardBillingCycles, today, ledger, onSaveError }) {
  if (isStatementOnlyCard(card)) return null;
  const cycle = listPastCycles(card, cardTxns, today)[0];
  if (!cycle) return null;
  const creditDate = getRewardCreditDate(card, cycle.cycleEnd);
  const credited = creditDate <= today;
  const result = ledger.cycleRewards[cycle.cycleStart];
  const unit = result?.unit ?? ledger.unit;
  return (
    <Card className="p-4">
      <View className="flex-row items-baseline justify-between mb-0.5">
        <Text className="font-display text-base text-ink">Last Statement</Text>
        <Text className="font-body text-2xs text-muted-text">Closed {formatDate(cycleLastDay(cycle.cycleEnd))}</Text>
      </View>
      {isStatementOnlyCard(card) ? null : (
        <Text className={`font-body-semibold text-2xs mb-2 ${credited ? 'text-ledger-green' : 'text-muted-text'}`}>
          {unit === 'points' ? 'Points' : 'Cashback'} {credited ? 'credited' : 'credits'} {formatDate(creditDate)}
        </Text>
      )}
      <BillingCycleRow
        key={cycle.cycleKey}
        card={card}
        cycle={cycle}
        transactions={cardTxns}
        cycleRecord={cycleRecordOf(cardBillingCycles, card.id, cycle)}
        ledger={ledger}
        onSaveError={onSaveError}
        bare
      />
    </Card>
  );
}

// RN port of the "Billing Cycle History" section inside web's CardsManager.
export default function CardBillingHistory({ card, cardTxns, cardBillingCycles, today, ledger: ledgerProp, skipLatest = false, onSaveError }) {
  const [historyYear, setHistoryYear] = useState(null);
  const [historyCycleKey, setHistoryCycleKey] = useState(null);
  // The ledger is worked out once on the Cards screen and passed in; computing it
  // here is only the fallback for a caller that doesn't have it.
  const ledger = ledgerProp || computeCardRewardLedger(card, cardTxns, today);

  // With the Last Statement tile above showing the newest closed statement,
  // this keeps the older ones (so each statement has exactly one set of boxes).
  const pastCycles = listPastCycles(card, cardTxns, today).slice(skipLatest ? 1 : 0);

  // Same reason as the Last Statement tile: a statement-only card has no expected bill to
  // confirm, and its paid mark lives on each statement row.
  if (pastCycles.length === 0 || isStatementOnlyCard(card)) return null;

  const cyclesByYear = {};
  pastCycles.forEach((cyc) => {
    const year = cyc.cycleEnd.slice(0, 4);
    (cyclesByYear[year] = cyclesByYear[year] || []).push(cyc);
  });
  const historyYears = Object.keys(cyclesByYear).sort((a, b) => b.localeCompare(a));
  const effectiveHistoryYear = historyYears.includes(historyYear) ? historyYear : historyYears[0] || null;
  const cyclesInHistoryYear = effectiveHistoryYear ? cyclesByYear[effectiveHistoryYear] : [];
  const effectiveHistoryCycleKey = cyclesInHistoryYear.some((c) => c.cycleKey === historyCycleKey)
    ? historyCycleKey
    : cyclesInHistoryYear[0]?.cycleKey || null;
  const selectedHistoryCycle = cyclesInHistoryYear.find((c) => c.cycleKey === effectiveHistoryCycleKey) || null;
  const cycleRecordFor = (cycle) => cycleRecordOf(cardBillingCycles, card.id, cycle);

  return (
    <Card className="p-4 mb-4">
      <Text className="font-display text-base text-ink mb-3">Billing Cycle History</Text>
      <View className="flex-row gap-3 mb-3">
        <View className="flex-1">
          <PickerField
            label="Year"
            value={effectiveHistoryYear}
            options={historyYears}
            onChange={(v) => {
              setHistoryYear(v);
              setHistoryCycleKey(null);
            }}
          />
        </View>
        <View className="flex-1">
          <PickerField
            label="Month"
            value={effectiveHistoryCycleKey}
            options={cyclesInHistoryYear.map((c) => ({ value: c.cycleKey, label: formatCycleMonthLabel(c) }))}
            onChange={setHistoryCycleKey}
          />
        </View>
      </View>
      {selectedHistoryCycle && (
        <BillingCycleRow
          key={selectedHistoryCycle.cycleKey}
          card={card}
          cycle={selectedHistoryCycle}
          transactions={cardTxns}
          cycleRecord={cycleRecordFor(selectedHistoryCycle)}
          ledger={ledger}
          onSaveError={onSaveError}
        />
      )}
    </Card>
  );
}
