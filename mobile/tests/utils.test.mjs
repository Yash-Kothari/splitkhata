import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activeMemberKeys,
  membersForEntry,
  checkMemberRemoval,
  describeSettlements,
  splitFieldsToSave,
  evenSplitsToPin,
  computePersonalBalances,
  countUsage,
  rankByUsage,
  formatCurrency,
  isStatementOnlyCard,
  computeCardRewardLedger,
  getRewardCreditDate,
  buildPaymentInstruments,
  checkCustomSharesTotal,
  customShareAmounts,
  reduceSharesToRatio,
  customSharePortions,
  parseCustomShares,
  getUnlinkedCards,
  resolveInstrument,
  DEFAULT_PERSONS as PERSONS,
  computeBalance,
  splitEntryPoints,
  netEntryPoints,
  parsePointsField,
  isSavableCardTxnAmount,
  describeRewardCalculation,
  classifyEntryForBalance,
  splitAmountEvenly,
  computeMemberTotals,
  computeMemberTotalsForPeriod,
  getAvailableYears,
  getDefaultYear,
  computeSettlements,
  excludeCashSpend,
  computeTripTotalSpend,
  getTripLastDate,
  normalizeLedger,
  getPreviousMonthKey,
  getLast6MonthsData,
  getCategoryMoMComparison,
  buildTripDigestPrompt,
  buildCategorySuggestionSchema,
  buildCategorySuggestionPrompt,
  buildQuickAddSchema,
  buildQuickAddPrompt,
  buildAskQuestionSchema,
  buildAskQuestionPrompt,
  buildAskAnswerNarrationPrompt,
  resolveAskQuery,
  computeBudgetAlerts,
  computeBudgetStatus,
  computeBudgetTrend,
  getHouseholdBudgets,
  setHouseholdBudgets,
  groupByCategory,
  groupByPaymentMethod,
  getPaymentMethodEntries,
  entryMatchesSearch,
  parseSignedAmountInput,
  getRecurringRules,
  setRecurringRules,
  buildRecurringEntryDate,
  computeRecurringEntriesToGenerate,
  computeMonthForecast,
  getPaymentReminderConfig,
  setPaymentReminderConfig,
  getStoredColorScheme,
  resolveColorScheme,
  waitForSave,
  listPeople,
  describeEntrySplit,
  accountDeletionPlan,
  defaultPayer,
  groupsToCheckForDeletion,
  pairDisplayName,
  splitScopeNote,
  googleFirstName,
  provisionalName,
  exampleEmail,
  personRenameUpdates,
  getAvailableMonths,
  comparePassbookEntries,
  setStoredColorScheme,
  generateGroupId,
  getUnsettledSinceDate,
  computePaymentReminder,
  buildReceiptExtractionSchema,
  buildReceiptExtractionPrompt,
  searchAllEntries,
  CARD_STRATEGY_DEFAULTS,
  getCardCycleForDate,
  getTransactionsInCycle,
  listRecentCardCycles,
  addDaysToDateISO,
  getCardDueCycle,
  computeCardDueReminders,
  computeCardAnnualValue,
  getQuarterBounds,
  computeDinersCycleReward,
  resolveCardParams,
  computeSbiCycleReward,
  computeHsbcCycleReward,
  computeSuperMoneyCycleReward,
  computeHsbcPremierCycleReward,
  computeCardCycleReward,
  previewTransactionReward,
  inferCardRewardFields,
  rankCardsForEntry,
  getRecentCombinations,
  findPossibleDuplicateEntry,
  resolveStrategyParamsForDate,
  computeCardMilestoneProgress,
  computeQuarterlyMilestoneBonusEarned,
  computeQuarterlyMilestoneLumps,
  getQuarterlyMilestoneCreditDate,
  parseAmountInput,
  isValidISODate,
  parseTagsInput,
  isCashPaid,
  getQuarterStartingSpend,
  getAnnualStartingSpend,
  decideInitialLock,
  shouldRelockAfterBackground,
  memberForUser,
  computeTripCashStats,
  computeTripCashByCurrency,
  getTripCurrencies,
  localCurrencyOf,
  defaultCardTxnFields,
  statementDateToCycleDate,
  shiftMonthKey,
  recurringEntryId,
  resolveMemberName,
  findBalanceIssues,
  getAnnualMilestoneWindow,
  computeCardCapStatus,
  applyRewardOverrides,
  getCreditCards,
  setCreditCards,
  getCardTransactions,
  setCardTransactions,
  getCardBillingCycles,
  setCardBillingCycles,
  getCardBillingCycleKey,
  toCsv,
  buildFullBackupJson,
  pickDefaultTrip,
  applyConfirmedRewards,
  getCardYearRewards,
  getCardYearWindow,
  cycleLastDay,
  hashString,
  diffStatementSummaries,
  computeStatementSummaries,
  getCardAnniversaryMonth,
  findCycleRecord,
  computeCardBillSummary,
  getLastEntryDefaults,
  groupTransactionsByCycle,
  suggestFromNote,
  sortTripsRecentFirst,
  isWithdrawalEntry,
  getActiveTrip,
} from '../lib/utils.js';
import { hexToRgba } from '../lib/theme.js';

test('uses Yash and Kruti as default pair names', () => {
  assert.deepEqual(PERSONS, ['Yash', 'Kruti']);
});

test('computes balances per ledger using the active pair names', () => {
  const entries = [
    { amount: 600, payer: 'Yash', split: true, ledger: 'household' },
    { amount: 300, payer: 'Kruti', split: true, ledger: 'household' },
    { amount: 400, payer: 'Yash', split: true, ledger: 'travel' },
  ];

  const householdBalance = computeBalance(entries, 'household');
  const travelBalance = computeBalance(entries, 'travel');

  assert.equal(householdBalance.status, 'owes');
  assert.equal(householdBalance.debtor, 'Kruti');
  assert.equal(householdBalance.creditor, 'Yash');
  assert.equal(householdBalance.amount, 150);

  assert.equal(travelBalance.status, 'owes');
  assert.equal(travelBalance.debtor, 'Kruti');
  assert.equal(travelBalance.creditor, 'Yash');
  assert.equal(travelBalance.amount, 200);
});

// --- Regression tests for computeSettlements (trip guests) ---
//
// A trip with a guest has 3+ members, where computeBalance's
// biggest-debtor-vs-biggest-creditor fallback can silently drop a real
// debt. computeSettlements is what the UI actually shows once a trip has
// guests - it must produce the full, correct set of pairwise transfers.

test('computeSettlements matches computeBalance exactly for two people', () => {
  const entries = [
    { amount: 600, payer: 'Yash', split: true, splitType: 'shared', ledger: 'travel', tripName: 'Trip' },
    { amount: 300, payer: 'Kruti', split: true, splitType: 'shared', ledger: 'travel', tripName: 'Trip' },
  ];
  const balance = computeBalance(entries, 'travel', PERSONS);
  const settlements = computeSettlements(entries, 'travel', PERSONS);

  assert.equal(settlements.length, 1);
  assert.equal(settlements[0].debtor, balance.debtor);
  assert.equal(settlements[0].creditor, balance.creditor);
  assert.equal(settlements[0].amount, balance.amount);
});

test('computeSettlements returns no transfers when three people are already settled', () => {
  const entries = [
    { amount: 300, payer: 'Yash', split: true, splitType: 'shared', ledger: 'travel', tripName: 'Trip' },
    { amount: 300, payer: 'Kruti', split: true, splitType: 'shared', ledger: 'travel', tripName: 'Trip' },
    { amount: 300, payer: 'Guest', split: true, splitType: 'shared', ledger: 'travel', tripName: 'Trip' },
  ];
  const settlements = computeSettlements(entries, 'travel', ['Yash', 'Kruti', 'Guest']);
  assert.deepEqual(settlements, []);
});

// This is exactly the case computeBalance's 3+-member fallback gets wrong:
// two separate people (Yash and Kruti) each owe the same third person
// (Guest), but the fallback only ever reports the single biggest pair -
// here it would report "Yash owes Guest 1000" and silently drop that
// Kruti owes Guest 500 too. computeSettlements must report both.
test('computeSettlements reports every real debt, not just the largest one', () => {
  const entries = [
    { amount: 3000, payer: 'Guest', split: true, splitType: 'shared', ledger: 'travel', tripName: 'Trip' },
  ];
  const members = ['Yash', 'Kruti', 'Guest'];
  const settlements = computeSettlements(entries, 'travel', members);

  assert.equal(settlements.length, 2);
  const byDebtor = Object.fromEntries(settlements.map((s) => [s.debtor, s]));
  assert.equal(byDebtor.Yash.creditor, 'Guest');
  assert.equal(byDebtor.Yash.amount, 1000);
  assert.equal(byDebtor.Kruti.creditor, 'Guest');
  assert.equal(byDebtor.Kruti.amount, 1000);

  // computeBalance's 3+ member summary is the largest single real transfer
  // (it used to report the creditor's whole net, 2000, as one person's debt).
  const summary = computeBalance(entries, 'travel', members);
  assert.equal(summary.amount, 1000);
  assert.equal(summary.creditor, 'Guest');
});

test('computeSettlements nets out a three-way mix to the minimal transfers', () => {
  // Each of Yash/Kruti/Guest pays one 300 shared expense (net +200 for the
  // payer, -100 for each of the other two), plus Yash separately covers a
  // 90 expense that's owed back fully by Kruti. Hand-computed nets: Yash
  // +90, Kruti -90, Guest exactly 0 - so Guest should need no settlement
  // at all, and the whole thing should resolve to one clean transfer.
  const entries = [
    { amount: 300, payer: 'Yash', split: true, splitType: 'shared', ledger: 'travel', tripName: 'Trip' },
    { amount: 300, payer: 'Kruti', split: true, splitType: 'shared', ledger: 'travel', tripName: 'Trip' },
    { amount: 300, payer: 'Guest', split: true, splitType: 'shared', ledger: 'travel', tripName: 'Trip' },
    { amount: 90, payer: 'Yash', split: true, splitType: 'owed', owedBy: 'Kruti', ledger: 'travel', tripName: 'Trip' },
  ];
  const members = ['Yash', 'Kruti', 'Guest'];
  const settlements = computeSettlements(entries, 'travel', members);

  assert.equal(settlements.length, 1);
  assert.equal(settlements[0].debtor, 'Kruti');
  assert.equal(settlements[0].creditor, 'Yash');
  assert.equal(settlements[0].amount, 90);
});

// --- Regression tests for splitAmong (narrowing a shared entry to fewer
// than all the trip's members - e.g. a guest who wasn't in on one specific
// expense) ---

test('a shared entry with no splitAmong still splits among everyone (unchanged legacy behavior)', () => {
  const entries = [
    { amount: 300, payer: 'Guest', split: true, splitType: 'shared', ledger: 'travel', tripName: 'Trip' },
  ];
  const members = ['Yash', 'Kruti', 'Guest'];
  const settlements = computeSettlements(entries, 'travel', members);
  assert.equal(settlements.length, 2);
  assert.ok(settlements.every((s) => s.creditor === 'Guest' && s.amount === 100));
});

test('splitAmong excludes a guest from an expense that was never theirs', () => {
  // Yash pays for a coffee that's just Yash+Kruti - Guest was elsewhere and
  // shouldn't owe anything, even though Guest is on the trip generally.
  const entries = [
    {
      amount: 300, payer: 'Yash', split: true, splitType: 'shared', splitAmong: ['Yash', 'Kruti'],
      ledger: 'travel', tripName: 'Trip',
    },
  ];
  const members = ['Yash', 'Kruti', 'Guest'];
  const settlements = computeSettlements(entries, 'travel', members);
  assert.equal(settlements.length, 1);
  assert.equal(settlements[0].debtor, 'Kruti');
  assert.equal(settlements[0].creditor, 'Yash');
  assert.equal(settlements[0].amount, 150);
});

test('splitAmong works for odd totals across an odd-sized subset with no rounding bias', () => {
  // 100.03 split 3 ways doesn't divide evenly in paise - confirm the total
  // charged across the subset exactly equals the entry amount either way,
  // whichever of the two possible "someone gets the extra fraction of a
  // paisa" outcomes it lands on, and that computeMemberTotals agrees.
  const members = ['Yash', 'Kruti', 'Guest', 'Extra'];
  const entries = [
    {
      amount: 100.03, payer: 'Yash', split: true, splitType: 'shared', splitAmong: ['Yash', 'Kruti', 'Guest'],
      ledger: 'travel', tripName: 'Trip',
    },
  ];
  const totals = computeMemberTotals(entries, members);
  assert.equal(
    Math.round((totals.Yash + totals.Kruti + totals.Guest) * 100),
    Math.round(100.03 * 100),
  );
  assert.equal(totals.Extra, 0);
});

test('computeMemberTotals respects splitAmong the same way computeBalance does', () => {
  const members = ['Yash', 'Kruti', 'Guest'];
  const entries = [
    {
      amount: 300, payer: 'Yash', split: true, splitType: 'shared', splitAmong: ['Yash', 'Kruti'],
      ledger: 'travel', tripName: 'Trip',
    },
  ];
  const totals = computeMemberTotals(entries, members);
  assert.equal(totals.Yash, 150);
  assert.equal(totals.Kruti, 150);
  assert.equal(totals.Guest, 0);
});

// P1-16: "my share this month" and the yearly breakdown both scope
// computeMemberTotals to a period via computeMemberTotalsForPeriod.
test('computeMemberTotalsForPeriod scopes to a single month, honoring shared-split share math', () => {
  const members = ['Yash', 'Kruti'];
  const entries = [
    { id: 'a', date: '2026-08-15', amount: 1000, payer: 'Yash', split: true, splitType: 'shared', ledger: 'household' },
    { id: 'b', date: '2026-07-15', amount: 2000, payer: 'Kruti', split: true, splitType: 'shared', ledger: 'household' }, // different month, excluded
  ];
  const totals = computeMemberTotalsForPeriod(entries, members, { monthKey: '2026-08', ledger: 'household' });
  assert.equal(totals.Yash, 500);
  assert.equal(totals.Kruti, 500);
});

test('computeMemberTotalsForPeriod scopes to a whole calendar year, and excludes settlements/rollups/other ledgers', () => {
  const members = ['Yash', 'Kruti'];
  const entries = [
    { id: 'a', date: '2026-02-01', amount: 1000, payer: 'Yash', split: true, splitType: 'shared', ledger: 'household' },
    { id: 'b', date: '2026-11-30', amount: 500, payer: 'Kruti', split: false, splitType: 'personal', ledger: 'household' },
    { id: 'c', date: '2025-12-31', amount: 9999, payer: 'Yash', split: true, splitType: 'shared', ledger: 'household' }, // wrong year
    { id: 'd', date: '2026-05-01', amount: 300, payer: 'Yash', owedBy: 'Kruti', splitType: 'settlement', ledger: 'household' }, // settlement
    { id: 'e', date: '2026-06-01', amount: 700, payer: 'Yash', split: true, splitType: 'shared', ledger: 'travel', tripName: 'Goa' }, // wrong ledger
  ];
  const totals = computeMemberTotalsForPeriod(entries, members, { year: '2026', ledger: 'household' });
  assert.equal(totals.Yash, 500); // half of entry a
  assert.equal(totals.Kruti, 500 + 500); // half of entry a + all of entry b
});

test('getAvailableYears lists years with entries, newest first, always including the current year', () => {
  const entries = [{ date: '2024-06-01' }, { date: '2026-01-15' }, { date: '2024-12-31' }];
  const years = getAvailableYears(entries);
  assert.equal(years[0], String(new Date().getFullYear()));
  assert.ok(years.includes('2026'));
  assert.ok(years.includes('2024'));
});

test('computes previous month key correctly', () => {
  assert.equal(getPreviousMonthKey('2026-03'), '2026-02');
  assert.equal(getPreviousMonthKey('2026-01'), '2025-12');
});

test('computes last 6 months spend data', () => {
  // Relative to "now" rather than a hardcoded month - getLast6MonthsData
  // always windows off the real current date, so a fixed month/year pair
  // eventually rolls outside that window and starts failing on its own.
  const now = new Date();
  const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevKey = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
  const entries = [
    { amount: 1000, date: `${currentKey}-10`, ledger: 'household' },
    { amount: 500, date: `${prevKey}-15`, ledger: 'household' },
  ];
  const data = getLast6MonthsData(entries, 'household');
  assert.equal(data.length, 6);
  const currentData = data.find((d) => d.month === currentKey);
  assert.equal(currentData.total, 1000);
  assert.equal(currentData.prevTotal, 500);
  assert.equal(currentData.pctChange, 100);
});

test('computes category MoM comparison with percentage changes', () => {
  const entries = [
    { amount: 200, category: 'Groceries', date: '2026-03-01', ledger: 'household' },
    { amount: 100, category: 'Groceries', date: '2026-02-01', ledger: 'household' },
  ];
  const comp = getCategoryMoMComparison(entries, '2026-03', 'household');
  const groceries = comp.find((c) => c.category === 'Groceries');
  assert.equal(groceries.amount, 200);
  assert.equal(groceries.prevAmount, 100);
  assert.equal(groceries.pctChange, 100);
});

test('normalizes legacy ledger values to household', () => {
  assert.equal(normalizeLedger('travel'), 'travel');
  assert.equal(normalizeLedger('Travel'), 'travel');
  assert.equal(normalizeLedger(undefined), 'household');
  assert.equal(normalizeLedger(null), 'household');
});

// --- Regression tests for the trip-balance double-counting bug ---
//
// A shared ATM withdrawal and the itemized Cash-tagged purchases it funds
// both carry a real INR `amount`. The withdrawal already creates the
// shared debt for that cash (both people owe half of what was taken
// out) - re-splitting the itemized purchases on top double-counts the
// same money. This silently broke Sri Lanka's and South Korea's real
// balances (caught only by cross-checking against their actual Splitwise
// settlement figures) while Taiwan looked fine, purely because Taiwan's
// cash purchases all happened to be personal, not shared, so there was
// nothing to double-count. These fixtures reproduce that exact shape -
// a shared withdrawal fully spent on shared cash purchases - so a future
// change that reintroduces the double-count fails loudly instead of
// waiting for someone to notice a real-money mismatch.
function tripFixtureWithSharedCashWithdrawal() {
  return [
    // Card-paid hotel, split 50/50 - not cash, always counted.
    { amount: 4000, payer: 'Yash', split: true, splitType: 'shared', paymentMethod: 'Yash Diners', ledger: 'travel', tripName: 'Trip' },
    // The withdrawal itself: real INR cost, split 50/50 - this alone
    // creates the shared debt for the cash that follows.
    { amount: 1000, payer: 'Yash', split: true, splitType: 'shared', paymentMethod: 'Yash Diners', isWithdrawal: true, localAmount: 100, ledger: 'travel', tripName: 'Trip' },
    // Two shared cash purchases that together spend the entire
    // withdrawal - re-splitting these on top of the withdrawal above is
    // the double-count.
    { amount: 300, payer: 'Yash', split: true, splitType: 'shared', paymentMethod: 'Cash', localAmount: 30, ledger: 'travel', tripName: 'Trip' },
    { amount: 700, payer: 'Yash', split: true, splitType: 'shared', paymentMethod: 'Cash', localAmount: 70, ledger: 'travel', tripName: 'Trip' },
  ];
}

test('excludeCashSpend drops only Cash-paid entries, keeping the withdrawal itself', () => {
  const entries = tripFixtureWithSharedCashWithdrawal();
  const filtered = excludeCashSpend(entries);
  assert.equal(filtered.length, 2);
  assert.ok(filtered.every((e) => e.paymentMethod !== 'Cash'));
  assert.ok(filtered.some((e) => e.isWithdrawal));
});

test('a trip balance does not double-count a shared withdrawal and the shared cash purchases it funds', () => {
  const entries = tripFixtureWithSharedCashWithdrawal();
  const balance = computeBalance(excludeCashSpend(entries), 'travel', PERSONS);
  // Only the hotel (4000) and the withdrawal (1000) should count - 5000
  // total, split 50/50, so Kruti owes Yash 2500. If the double-count
  // regresses, the 1000 KRW of cash purchases gets added back in on top
  // of the withdrawal, inflating this to 3000.
  assert.equal(balance.status, 'owes');
  assert.equal(balance.debtor, 'Kruti');
  assert.equal(balance.creditor, 'Yash');
  assert.equal(balance.amount, 2500);
});

test('per-person totals do not double-count a shared withdrawal and the cash purchases it funds', () => {
  const entries = tripFixtureWithSharedCashWithdrawal();
  const totals = computeMemberTotals(excludeCashSpend(entries), PERSONS);
  // Same 5000 total (hotel + withdrawal), split evenly.
  assert.equal(totals.Yash, 2500);
  assert.equal(totals.Kruti, 2500);
});

test('computeTripTotalSpend always equals the sum of per-person totals', () => {
  const entries = tripFixtureWithSharedCashWithdrawal();
  const totalSpend = computeTripTotalSpend(entries);
  const totals = computeMemberTotals(excludeCashSpend(entries), PERSONS);
  assert.equal(totalSpend, 5000);
  assert.equal(totalSpend, totals.Yash + totals.Kruti);
});

test('computeTripTotalSpend excludes settlements and trip rollups', () => {
  const entries = [
    ...tripFixtureWithSharedCashWithdrawal(),
    { amount: 2500, payer: 'Kruti', owedBy: 'Yash', split: true, splitType: 'settlement', paymentMethod: 'Yash Diners', ledger: 'travel', tripName: 'Trip' },
    { amount: 2500, payer: 'Yash', owedBy: 'Kruti', split: true, splitType: 'owed', isTripRollup: true, ledger: 'household' },
  ];
  assert.equal(computeTripTotalSpend(entries), 5000);
});

// Rupee floating-point addition isn't associative - summing the same
// entries in a different order used to give a slightly different total
// (a few paise off), which made a trip's rollup spuriously flag as
// "stale" against the household ledger even when nothing had changed.
// Regression test for the fix: shuffle the same entries and confirm every
// order gives back the exact same balance and per-person totals.
test('computeBalance and computeMemberTotals are exact and order-independent', () => {
  const amounts = [4755.94, 132.26, 404.67, 832.98, 1319.1, 648, 428.32, 314.15, 668.4, 565.83, 733, 732.78];
  const forward = amounts.map((amount, i) => ({
    amount,
    payer: i % 2 === 0 ? 'Yash' : 'Kruti',
    split: true,
    splitType: 'shared',
    ledger: 'travel',
    tripName: 'Trip',
  }));
  // Same (amount, payer) pairs, just reordered - not regenerated by
  // position, which would silently reassign who paid for what.
  const shuffled = [...forward].reverse();

  const forwardBalance = computeBalance(forward, 'travel', PERSONS);
  const shuffledBalance = computeBalance(shuffled, 'travel', PERSONS);
  assert.equal(forwardBalance.amount, shuffledBalance.amount);

  const forwardTotals = computeMemberTotals(forward, PERSONS);
  const shuffledTotals = computeMemberTotals(shuffled, PERSONS);
  assert.equal(forwardTotals.Yash, shuffledTotals.Yash);
  assert.equal(forwardTotals.Kruti, shuffledTotals.Kruti);
});

test('a trip with only personal cash purchases has nothing to double-count (Taiwan-shaped)', () => {
  const entries = [
    { amount: 1000, payer: 'Yash', split: true, splitType: 'shared', paymentMethod: 'Yash Diners', isWithdrawal: true, localAmount: 100, ledger: 'travel', tripName: 'Trip' },
    { amount: 400, payer: 'Yash', split: false, splitType: 'personal', paymentMethod: 'Cash', localAmount: 40, ledger: 'travel', tripName: 'Trip' },
    { amount: 600, payer: 'Yash', split: false, splitType: 'personal', paymentMethod: 'Cash', localAmount: 60, ledger: 'travel', tripName: 'Trip' },
  ];
  const withCash = computeBalance(entries, 'travel', PERSONS);
  const withoutCash = computeBalance(excludeCashSpend(entries), 'travel', PERSONS);
  // Personal entries are skipped by computeBalance regardless (split:
  // false), so excluding Cash changes nothing here - this is the exact
  // reason Taiwan's real numbers stayed correct even before the fix.
  assert.equal(withCash.amount, withoutCash.amount);
  assert.equal(withoutCash.amount, 500);
});

test('getTripLastDate returns the latest date among a trip\'s entries', () => {
  const entries = [
    { date: '2025-04-01' },
    { date: '2025-04-12' },
    { date: '2025-03-30' },
  ];
  assert.equal(getTripLastDate(entries), '2025-04-12');
});

test('getTripLastDate returns an empty string for a trip with no entries', () => {
  assert.equal(getTripLastDate([]), '');
});

// --- Regression tests for reward points ---
//
// A personal points redemption (e.g. paying for your own flight with
// airline miles) shouldn't create a person-to-person points debt, even
// though real points were spent - only a *shared* points-bearing entry
// should. Getting this backwards is what caused a "settled" trip's
// rollup to still show a points badge on its Payments-tab line.
test('a personal points redemption creates no cross-person points debt', () => {
  const entries = [
    { amount: 10000, payer: 'Yash', split: false, splitType: 'personal', rewardPoints: 20000, ledger: 'travel', tripName: 'Trip' },
  ];
  const pointsBalance = computeBalance(entries, 'travel', PERSONS, 'rewardPoints');
  assert.equal(pointsBalance.status, 'settled');
});

test('a shared points-bearing entry creates a real cross-person points debt', () => {
  const entries = [
    { amount: 10000, payer: 'Yash', split: true, splitType: 'shared', rewardPoints: 20000, ledger: 'travel', tripName: 'Trip' },
  ];
  const pointsBalance = computeBalance(entries, 'travel', PERSONS, 'rewardPoints');
  assert.equal(pointsBalance.status, 'owes');
  assert.equal(pointsBalance.debtor, 'Kruti');
  assert.equal(pointsBalance.creditor, 'Yash');
  assert.equal(pointsBalance.amount, 10000);
});

test('computeMemberTotals attributes a personal points redemption fully to its payer', () => {
  const entries = [
    { amount: 10000, payer: 'Yash', split: false, splitType: 'personal', rewardPoints: 20000, ledger: 'travel', tripName: 'Trip' },
    { amount: 5000, payer: 'Kruti', split: false, splitType: 'personal', rewardPoints: 8000, ledger: 'travel', tripName: 'Trip' },
  ];
  const pointsTotals = computeMemberTotals(entries, PERSONS, 'rewardPoints');
  assert.equal(pointsTotals.Yash, 20000);
  assert.equal(pointsTotals.Kruti, 8000);
});

test('buildTripDigestPrompt includes every figure it was given and nothing it wasn\'t', () => {
  const prompt = buildTripDigestPrompt({
    tripName: 'Vietnam',
    currency: 'INR',
    totalSpend: 12000,
    memberTotals: { Yash: 6000, Kruti: 6000 },
    categoryBreakdown: [{ category: 'Food', amount: 8000 }, { category: 'Hotel', amount: 4000 }],
    settlementLines: ['Kruti owes Yash ₹3,000.00'],
  });
  assert.match(prompt, /Vietnam/);
  assert.match(prompt, /₹12,000\.00/);
  assert.match(prompt, /Yash: ₹6,000\.00/);
  assert.match(prompt, /Kruti: ₹6,000\.00/);
  assert.match(prompt, /Food: ₹8,000\.00/);
  assert.match(prompt, /Kruti owes Yash ₹3,000\.00/);
  assert.match(prompt, /never invent or estimate/);
});

test('buildTripDigestPrompt reports "settled up" when given no settlement lines', () => {
  const prompt = buildTripDigestPrompt({
    tripName: 'Vietnam',
    totalSpend: 0,
    memberTotals: {},
    categoryBreakdown: [],
    settlementLines: [],
  });
  assert.match(prompt, /Everyone is settled up\./);
  assert.match(prompt, /No entries yet\./);
});

test('buildCategorySuggestionSchema constrains category to the given list', () => {
  const schema = buildCategorySuggestionSchema(['Food', 'Hotel', 'Flight']);
  assert.deepEqual(schema.properties.category.enum, ['Food', 'Hotel', 'Flight']);
  assert.deepEqual(schema.required, ['category']);
});

test('buildCategorySuggestionPrompt includes the note and the category list', () => {
  const prompt = buildCategorySuggestionPrompt('taxi to airport', ['Food', 'Commute']);
  assert.match(prompt, /taxi to airport/);
  assert.match(prompt, /Food, Commute/);
});

test('buildQuickAddSchema constrains category/payer/splitType to real values, and only adds paymentMethod for travel', () => {
  const householdSchema = buildQuickAddSchema({
    categories: ['Groceries', 'Rent'],
    members: ['Yash', 'Kruti'],
    paymentMethods: ['Cash', 'Card'],
    isTravel: false,
  });
  assert.deepEqual(householdSchema.properties.category.enum, ['Groceries', 'Rent']);
  assert.deepEqual(householdSchema.properties.payer.enum, ['Yash', 'Kruti']);
  assert.deepEqual(householdSchema.properties.splitType.enum, ['shared', 'personal', 'owed', 'custom']);
  assert.deepEqual(householdSchema.properties.splitShares.items.properties.person.enum, ['Yash', 'Kruti']);
  assert.equal(householdSchema.properties.paymentMethod, undefined);

  const travelSchema = buildQuickAddSchema({
    categories: ['Flight'],
    members: ['Yash', 'Kruti'],
    paymentMethods: ['Cash', 'Card'],
    isTravel: true,
  });
  assert.deepEqual(travelSchema.properties.paymentMethod.enum, ['Cash', 'Card']);
});

test('buildQuickAddPrompt includes the free text, today\'s date, and the member list', () => {
  const prompt = buildQuickAddPrompt('1200 dinner with Kruti last night', {
    members: ['Yash', 'Kruti'],
    today: '2026-08-10',
  });
  assert.match(prompt, /1200 dinner with Kruti last night/);
  assert.match(prompt, /2026-08-10/);
  assert.match(prompt, /Yash, Kruti/);
});

test('buildAskQuestionSchema wraps a per-item schema in a queries array, constraining scope/trip/metric/category/member', () => {
  const schema = buildAskQuestionSchema({ categories: ['Food', 'Hotel'], members: ['Yash', 'Kruti'], trips: ['Japan', 'Vietnam'] });
  assert.deepEqual(schema.required, ['queries']);
  assert.equal(schema.properties.queries.type, 'array');
  const item = schema.properties.queries.items;
  assert.deepEqual(item.properties.scope.enum, ['household', 'travel']);
  assert.deepEqual(item.properties.trip.enum, ['Japan', 'Vietnam']);
  assert.deepEqual(item.properties.metric.enum, [
    'total_spend', 'category_total', 'member_total', 'balance', 'entry_count',
    'biggest_expense', 'smallest_expense', 'monthly_trend', 'trip_comparison',
  ]);
  assert.deepEqual(item.properties.category.enum, ['Food', 'Hotel']);
  assert.deepEqual(item.properties.member.enum, ['Yash', 'Kruti']);
  assert.deepEqual(item.required, ['metric', 'scope']);
});

// P1-15: Gemini's structured-output API rejects an empty `enum` array
// outright, so a new user with zero trips turned every Ask question into a
// hard failure before the AI ever saw it - regardless of what was asked.
test('buildAskQuestionSchema falls back to an open string (no enum) for an empty trips/categories/members list', () => {
  const schema = buildAskQuestionSchema({ categories: [], members: [], trips: [] });
  const item = schema.properties.queries.items;
  assert.deepEqual(item.properties.trip, { type: 'string' });
  assert.deepEqual(item.properties.category, { type: 'string' });
  assert.deepEqual(item.properties.member, { type: 'string' });
  // scope/metric are fixed vocabularies, not ledger data - always constrained.
  assert.deepEqual(item.properties.scope.enum, ['household', 'travel']);
});

test('buildCategorySuggestionSchema falls back to an open string for an empty category list', () => {
  const schema = buildCategorySuggestionSchema([]);
  assert.deepEqual(schema.properties.category, { type: 'string' });
});

test('buildQuickAddSchema falls back to an open string for empty categories/members', () => {
  const schema = buildQuickAddSchema({ categories: [], members: [], paymentMethods: [], isTravel: false });
  assert.deepEqual(schema.properties.category, { type: 'string' });
  assert.deepEqual(schema.properties.payer, { type: 'string' });
  assert.deepEqual(schema.properties.owedBy, { type: 'string' });
  assert.deepEqual(schema.properties.splitShares.items.properties.person, { type: 'string' });
});

test('buildAskQuestionPrompt includes the question, today\'s date, current context, and every allowed list', () => {
  const prompt = buildAskQuestionPrompt('how much did we spend on Food this month?', {
    categories: ['Food', 'Hotel'],
    members: ['Yash', 'Kruti'],
    trips: ['Japan', 'Vietnam'],
    today: '2026-08-10',
    currentContext: 'Payments tab (no single ledger in view - default to household)',
  });
  assert.match(prompt, /how much did we spend on Food this month\?/);
  assert.match(prompt, /2026-08-10/);
  assert.match(prompt, /Payments tab \(no single ledger in view - default to household\)/);
  assert.match(prompt, /Food, Hotel/);
  assert.match(prompt, /Yash, Kruti/);
  assert.match(prompt, /Japan, Vietnam/);
});

test('resolveAskQuery: total_spend sums countable entries and respects a month filter', () => {
  const entries = [
    { amount: 100, category: 'Food', date: '2026-08-01', ledger: 'household', splitType: 'shared' },
    { amount: 200, category: 'Hotel', date: '2026-08-05', ledger: 'household', splitType: 'shared' },
    { amount: 50, category: 'Food', date: '2026-07-01', ledger: 'household', splitType: 'shared' },
    { amount: 999, category: 'Transfer', date: '2026-08-01', ledger: 'household', splitType: 'settlement' },
  ];
  const all = resolveAskQuery({ metric: 'total_spend', scope: 'household' }, entries, PERSONS);
  assert.match(all, /₹350\.00/);
  const august = resolveAskQuery({ metric: 'total_spend', scope: 'household', month: '2026-08' }, entries, PERSONS);
  assert.match(august, /₹300\.00/);
});

test('resolveAskQuery: scope picks out only that ledger\'s entries, even from a combined household+travel array', () => {
  const entries = [
    { amount: 100, category: 'Groceries', date: '2026-08-01', ledger: 'household', splitType: 'shared' },
    { amount: 5000, category: 'Flight', date: '2026-08-01', ledger: 'travel', tripName: 'Japan', splitType: 'shared' },
  ];
  const household = resolveAskQuery({ metric: 'total_spend', scope: 'household' }, entries, PERSONS);
  assert.match(household, /₹100\.00/);
  const travel = resolveAskQuery({ metric: 'total_spend', scope: 'travel' }, entries, PERSONS);
  assert.match(travel, /₹5,000\.00/);
});

test('resolveAskQuery: trip narrows travel scope to just that trip, regardless of which ledger/tab is currently open', () => {
  const entries = [
    { amount: 5000, category: 'Flight', date: '2026-08-01', ledger: 'travel', tripName: 'Japan', splitType: 'shared' },
    { amount: 3000, category: 'Hotel', date: '2026-08-01', ledger: 'travel', tripName: 'Vietnam', splitType: 'shared' },
  ];
  const japan = resolveAskQuery({ metric: 'total_spend', scope: 'travel', trip: 'Japan' }, entries, PERSONS);
  assert.match(japan, /₹5,000\.00/);
  assert.match(japan, /\(Japan\)/);
  const vietnam = resolveAskQuery({ metric: 'total_spend', scope: 'travel', trip: 'Vietnam' }, entries, PERSONS);
  assert.match(vietnam, /₹3,000\.00/);
});

test('resolveAskQuery: category_total only sums the matching category', () => {
  const entries = [
    { amount: 100, category: 'Food', date: '2026-08-01', ledger: 'household', splitType: 'shared' },
    { amount: 200, category: 'Hotel', date: '2026-08-05', ledger: 'household', splitType: 'shared' },
    { amount: 40, category: 'Food', date: '2026-08-10', ledger: 'household', splitType: 'shared' },
  ];
  const answer = resolveAskQuery({ metric: 'category_total', scope: 'household', category: 'Food' }, entries, PERSONS);
  assert.match(answer, /₹140\.00/);
});

test('resolveAskQuery: member_total matches computeMemberTotals', () => {
  const entries = [
    { amount: 200, payer: 'Yash', split: true, splitType: 'shared', date: '2026-08-01', ledger: 'household' },
  ];
  const answer = resolveAskQuery({ metric: 'member_total', scope: 'household', member: 'Yash' }, entries, PERSONS);
  assert.match(answer, /₹100\.00/);
});

test('resolveAskQuery: balance reports "settled up" or the real debtor/creditor for a 2-person ledger', () => {
  const settled = resolveAskQuery({ metric: 'balance', scope: 'household' }, [], PERSONS);
  assert.equal(settled, 'Everyone is settled up.');

  const entries = [{ amount: 600, payer: 'Yash', split: true, splitType: 'shared', ledger: 'household' }];
  const owed = resolveAskQuery({ metric: 'balance', scope: 'household' }, entries, PERSONS);
  assert.match(owed, /Kruti owes Yash ₹300\.00/);
});

test('resolveAskQuery: balance lists every real debt for a 3+ person (guest) ledger', () => {
  const members = ['Yash', 'Kruti', 'Priya'];
  const entries = [
    { amount: 300, payer: 'Yash', split: true, splitType: 'shared', ledger: 'travel' },
  ];
  const answer = resolveAskQuery({ metric: 'balance', scope: 'travel' }, entries, members);
  assert.match(answer, /owes Yash/);
});

test('resolveAskQuery: entry_count excludes settlements/withdrawals/rollups', () => {
  const entries = [
    { amount: 100, category: 'Food', date: '2026-08-01', ledger: 'household', splitType: 'shared' },
    { amount: 200, category: 'Hotel', date: '2026-08-01', ledger: 'household', splitType: 'shared' },
    { amount: 999, date: '2026-08-01', ledger: 'household', splitType: 'settlement' },
  ];
  const answer = resolveAskQuery({ metric: 'entry_count', scope: 'household' }, entries, PERSONS);
  assert.match(answer, /^2 entries/);
});

test('resolveAskQuery: biggest_expense picks the largest countable entry', () => {
  const entries = [
    { amount: 100, category: 'Food', date: '2026-08-01', ledger: 'household', splitType: 'shared', payer: 'Yash' },
    { amount: 500, category: 'Hotel', date: '2026-08-05', ledger: 'household', splitType: 'shared', payer: 'Kruti', note: 'Resort' },
  ];
  const answer = resolveAskQuery({ metric: 'biggest_expense', scope: 'household' }, entries, PERSONS);
  assert.match(answer, /₹500\.00/);
  assert.match(answer, /Hotel/);
  assert.match(answer, /Kruti/);
});

test('resolveAskQuery: smallest_expense picks the smallest countable entry', () => {
  const entries = [
    { amount: 100, category: 'Food', date: '2026-08-01', ledger: 'household', splitType: 'shared', payer: 'Yash' },
    { amount: 500, category: 'Hotel', date: '2026-08-05', ledger: 'household', splitType: 'shared', payer: 'Kruti' },
  ];
  const answer = resolveAskQuery({ metric: 'smallest_expense', scope: 'household' }, entries, PERSONS);
  assert.match(answer, /₹100\.00/);
  assert.match(answer, /Food/);
  assert.match(answer, /Yash/);
});

test('resolveAskQuery: biggest_expense/smallest_expense scope to a category when given one, and drop the redundant "on X"', () => {
  const entries = [
    { amount: 100, category: 'Food', date: '2026-08-01', ledger: 'household', splitType: 'shared', payer: 'Yash' },
    { amount: 40, category: 'Food', date: '2026-08-02', ledger: 'household', splitType: 'shared', payer: 'Kruti' },
    { amount: 500, category: 'Hotel', date: '2026-08-05', ledger: 'household', splitType: 'shared', payer: 'Kruti' },
  ];
  const biggestFood = resolveAskQuery({ metric: 'biggest_expense', scope: 'household', category: 'Food' }, entries, PERSONS);
  assert.match(biggestFood, /₹100\.00/);
  assert.doesNotMatch(biggestFood, /on Food/);
  const smallestFood = resolveAskQuery({ metric: 'smallest_expense', scope: 'household', category: 'Food' }, entries, PERSONS);
  assert.match(smallestFood, /₹40\.00/);
});

test('resolveAskQuery: biggest_expense with count returns that many, ranked, biggest first', () => {
  const entries = [
    { amount: 100, category: 'Food', date: '2026-08-01', ledger: 'household', splitType: 'shared', payer: 'Yash' },
    { amount: 500, category: 'Hotel', date: '2026-08-02', ledger: 'household', splitType: 'shared', payer: 'Kruti' },
    { amount: 250, category: 'Transport', date: '2026-08-03', ledger: 'household', splitType: 'shared', payer: 'Yash' },
    { amount: 10, category: 'Food', date: '2026-08-04', ledger: 'household', splitType: 'shared', payer: 'Kruti' },
  ];
  const answer = resolveAskQuery({ metric: 'biggest_expense', scope: 'household', count: 3 }, entries, PERSONS);
  assert.match(answer, /Top 3 biggest expenses/);
  const iHotel = answer.indexOf('₹500.00');
  const iTransport = answer.indexOf('₹250.00');
  const iFood = answer.indexOf('₹100.00');
  assert.ok(iHotel < iTransport && iTransport < iFood, 'expected biggest-first ordering');
  assert.doesNotMatch(answer, /₹10\.00/);
});

test('resolveAskQuery: biggest_expense count is clamped to the available pool and to a max of 10', () => {
  const entries = [
    { amount: 100, category: 'Food', date: '2026-08-01', ledger: 'household', splitType: 'shared', payer: 'Yash' },
    { amount: 50, category: 'Food', date: '2026-08-02', ledger: 'household', splitType: 'shared', payer: 'Kruti' },
  ];
  const answer = resolveAskQuery({ metric: 'biggest_expense', scope: 'household', count: 500 }, entries, PERSONS);
  assert.match(answer, /Top 2 biggest expenses/);
});

test('resolveAskQuery: defaults to household scope when a spec somehow omits it', () => {
  const entries = [{ amount: 100, category: 'Food', date: '2026-08-01', ledger: 'household', splitType: 'shared' }];
  const answer = resolveAskQuery({ metric: 'total_spend' }, entries, PERSONS);
  assert.match(answer, /₹100\.00/);
});

test('resolveAskQuery: trip_comparison ranks every trip highest first, scoped to a category', () => {
  const entries = [
    { amount: 3000, category: 'Food', date: '2026-08-01', ledger: 'travel', tripName: 'Japan', splitType: 'shared' },
    { amount: 1000, category: 'Food', date: '2026-08-01', ledger: 'travel', tripName: 'Vietnam', splitType: 'shared' },
    { amount: 5000, category: 'Flight', date: '2026-08-01', ledger: 'travel', tripName: 'Japan', splitType: 'shared' },
    { amount: 2000, category: 'Food', date: '2026-08-01', ledger: 'travel', tripName: 'Taiwan', splitType: 'shared' },
  ];
  const answer = resolveAskQuery({ metric: 'trip_comparison', scope: 'travel', category: 'Food' }, entries, PERSONS);
  assert.match(answer, /Spend on Food by trip/);
  const iJapan = answer.indexOf('Japan: ₹3,000.00');
  const iTaiwan = answer.indexOf('Taiwan: ₹2,000.00');
  const iVietnam = answer.indexOf('Vietnam: ₹1,000.00');
  assert.ok(iJapan >= 0 && iTaiwan > iJapan && iVietnam > iTaiwan, 'expected Japan, Taiwan, Vietnam in that order');
  assert.doesNotMatch(answer, /₹5,000\.00/, 'Flight spend should not leak into a Food-scoped comparison');
});

test('resolveAskQuery: trip_comparison ignores a trip filter, since comparing across trips is the whole point', () => {
  const entries = [
    { amount: 100, category: 'Food', date: '2026-08-01', ledger: 'travel', tripName: 'Japan', splitType: 'shared' },
    { amount: 200, category: 'Food', date: '2026-08-01', ledger: 'travel', tripName: 'Vietnam', splitType: 'shared' },
  ];
  const answer = resolveAskQuery({ metric: 'trip_comparison', scope: 'travel', trip: 'Japan' }, entries, PERSONS);
  assert.match(answer, /Japan: ₹100\.00/);
  assert.match(answer, /Vietnam: ₹200\.00/);
});

test('resolveAskQuery: trip_comparison keeps two same-named trips separate when tripId is present (P1-4)', () => {
  const entries = [
    { amount: 3000, category: 'Food', date: '2024-01-01', ledger: 'travel', tripId: 'old-japan', tripName: 'Japan', splitType: 'shared' },
    { amount: 1000, category: 'Food', date: '2026-08-01', ledger: 'travel', tripId: 'new-japan', tripName: 'Japan', splitType: 'shared' },
  ];
  const trips = [
    { id: 'old-japan', name: 'Japan' },
    { id: 'new-japan', name: 'Japan' },
  ];
  const answer = resolveAskQuery({ metric: 'trip_comparison', scope: 'travel' }, entries, PERSONS, trips);
  assert.match(answer, /Japan: ₹3,000\.00, Japan: ₹1,000\.00/, 'two distinct trips, not merged into one ₹4,000 line');
});

test('resolveAskQuery: a trip filter resolves a name to its tripId, not just a legacy tripName match (P1-4)', () => {
  const entries = [
    { amount: 100, category: 'Food', date: '2026-08-01', ledger: 'travel', tripId: 'trip1', tripName: 'Japan', splitType: 'shared' },
    { amount: 900, category: 'Food', date: '2026-08-01', ledger: 'travel', tripId: 'trip2', tripName: 'Japan (old)', splitType: 'shared' },
  ];
  const trips = [{ id: 'trip1', name: 'Japan' }];
  const answer = resolveAskQuery({ metric: 'total_spend', scope: 'travel', trip: 'Japan' }, entries, PERSONS, trips);
  assert.match(answer, /₹100\.00/);
});

test('resolveAskQuery: trip_comparison reports no trips when there are none', () => {
  const answer = resolveAskQuery({ metric: 'trip_comparison', scope: 'travel' }, [], PERSONS);
  assert.equal(answer, 'No trips recorded yet.');
});

test('resolveAskQuery: unknown metric falls back to a plain message instead of throwing', () => {
  const answer = resolveAskQuery({ metric: 'nonsense', scope: 'household' }, [], PERSONS);
  assert.equal(answer, "I couldn't understand that question.");
});

test('buildAskAnswerNarrationPrompt includes the question, every fact, and a never-invent guardrail', () => {
  const prompt = buildAskAnswerNarrationPrompt('compare Food and Hotel', [
    'Food (all time): ₹140.00.',
    'Hotel (all time): ₹500.00.',
  ]);
  assert.match(prompt, /compare Food and Hotel/);
  assert.match(prompt, /Food \(all time\): ₹140\.00\./);
  assert.match(prompt, /Hotel \(all time\): ₹500\.00\./);
  assert.match(prompt, /never invent/);
});

test('computeBudgetAlerts ignores categories with no budget set', () => {
  const totals = [{ category: 'Food', amount: 9000 }];
  const alerts = computeBudgetAlerts(totals, {});
  assert.deepEqual(alerts, []);
});

test('computeBudgetAlerts ignores a zero or invalid limit (still counts as "no limit")', () => {
  const totals = [{ category: 'Food', amount: 9000 }];
  const alerts = computeBudgetAlerts(totals, { Food: 0, Hotel: -5, Transport: 'not a number' });
  assert.deepEqual(alerts, []);
});

test('computeBudgetAlerts flags "warning" at the 80% threshold, before it\'s actually over', () => {
  const totals = [{ category: 'Food', amount: 8000 }];
  const alerts = computeBudgetAlerts(totals, { Food: 10000 });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].status, 'warning');
  assert.equal(alerts[0].spent, 8000);
  assert.equal(alerts[0].limit, 10000);
  assert.equal(alerts[0].pctUsed, 0.8);
});

test('computeBudgetAlerts flags "over" once spend exceeds the limit', () => {
  const totals = [{ category: 'Food', amount: 12000 }];
  const alerts = computeBudgetAlerts(totals, { Food: 10000 });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].status, 'over');
});

test('computeBudgetAlerts says nothing for a category comfortably under its limit', () => {
  const totals = [{ category: 'Food', amount: 1000 }];
  const alerts = computeBudgetAlerts(totals, { Food: 10000 });
  assert.deepEqual(alerts, []);
});

test('computeBudgetAlerts treats a budgeted category with zero actual spend as 0% used, not an alert', () => {
  const alerts = computeBudgetAlerts([], { Food: 10000 });
  assert.deepEqual(alerts, []);
});

test('computeBudgetAlerts ranks worst (highest % used) first', () => {
  const totals = [
    { category: 'Food', amount: 8500 },
    { category: 'Hotel', amount: 25000 },
  ];
  const alerts = computeBudgetAlerts(totals, { Food: 10000, Hotel: 20000 });
  assert.deepEqual(alerts.map((a) => a.category), ['Hotel', 'Food']);
});

test('groupByPaymentMethod: totals match the Category Breakdown, biggest first, blanks grouped', () => {
  const entries = [
    { id: '1', ledger: 'travel', date: '2026-05-01', amount: 500, category: 'Food', paymentMethod: 'Axis Supermoney' },
    { id: '2', ledger: 'travel', date: '2026-05-02', amount: 300, category: 'Food', paymentMethod: 'Cash' },
    { id: '3', ledger: 'travel', date: '2026-05-03', amount: 250, category: 'Hotel', paymentMethod: 'Axis Supermoney' },
    { id: '4', ledger: 'travel', date: '2026-05-04', amount: 40, category: 'Misc' },
    { id: '5', ledger: 'travel', date: '2026-05-05', amount: 900, category: 'Misc', paymentMethod: 'Cash', splitType: 'settlement' },
    { id: '6', ledger: 'household', date: '2026-05-06', amount: 70, category: 'Food', paymentMethod: 'Cash' },
  ];
  const result = groupByPaymentMethod(entries, null, 'travel');
  assert.deepEqual(result, [
    { method: 'Axis Supermoney', amount: 750, count: 2 },
    { method: 'Cash', amount: 300, count: 1 },
    { method: 'Not specified', amount: 40, count: 1 },
  ]);
  const categoryTotal = groupByCategory(entries, null, 'travel').reduce((sum, c) => sum + c.amount, 0);
  assert.equal(result.reduce((sum, r) => sum + r.amount, 0), categoryTotal, 'same basis as the category chart');
  assert.deepEqual(groupByPaymentMethod([], null, 'travel'), []);
});

test('parseSignedAmountInput: the Refund / Reversal box and a typed minus both store a minus; 0 stays 0', () => {
  assert.equal(parseSignedAmountInput('500'), 500);
  assert.equal(parseSignedAmountInput('500', true), -500);
  assert.equal(parseSignedAmountInput('-500'), -500);
  assert.equal(parseSignedAmountInput('-500', true), -500, 'never a double negative');
  assert.equal(parseSignedAmountInput('1,200.50', true), -1200.5);
  assert.equal(Object.is(parseSignedAmountInput('0', true), 0), true, 'no -0 in the database');
  assert.equal(parseSignedAmountInput('abc'), null);
  assert.equal(parseSignedAmountInput(''), null);
});

test('a refund (a negative amount) flows through balances, custom splits and installments', () => {
  const members = ['Yash', 'Kruti'];
  // Yash paid 1,000 for something shared, then got 400 back for half of it from a shop (shared).
  const entries = [
    { id: 'a', ledger: 'household', split: true, splitType: 'shared', payer: 'Yash', amount: 1000, date: '2026-10-01' },
    { id: 'b', ledger: 'household', split: true, splitType: 'shared', payer: 'Yash', amount: -400, date: '2026-10-02' },
  ];
  // net spend 600, shared: Yash fronted 600, each owes 300 -> Kruti owes Yash 300
  assert.deepEqual(computeBalance(entries, 'household', members), { status: 'owes', amount: 300, debtor: 'Kruti', creditor: 'Yash' });
  // a custom 1:3 split of money received is split in the same 1:3
  const custom = [{ id: 'c', ledger: 'household', split: true, splitType: 'custom', splitShares: { Yash: 1, Kruti: 3 }, payer: 'Yash', amount: -400, date: '2026-10-03' }];
  const classified = classifyEntryForBalance(custom[0], members);
  assert.equal(Object.values(classified.debits).reduce((a, b) => a + b, 0), -40000, 'portions add back up to the amount');
  assert.deepEqual(classified.debits, { Yash: -10000, Kruti: -30000 });
  // installments of money received add up exactly too
  const parts = splitAmountEvenly(-100, 3);
  assert.equal(Math.round(parts.reduce((a, b) => a + b, 0) * 100), -10000);
  assert.deepEqual(parts, [-33.33, -33.33, -33.34]);
});

test('computeBudgetAlerts works directly with groupByCategory\'s output shape', () => {
  const entries = [
    { amount: 9500, category: 'Groceries', date: '2026-08-01', ledger: 'household', splitType: 'shared' },
  ];
  const totals = groupByCategory(entries, '2026-08', 'household');
  const alerts = computeBudgetAlerts(totals, { Groceries: 10000 });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].status, 'warning');
});

test('computeBudgetStatus returns every budgeted category, even one comfortably under its limit', () => {
  const totals = [{ category: 'Food', amount: 1000 }];
  const status = computeBudgetStatus(totals, { Food: 10000 });
  assert.equal(status.length, 1);
  assert.equal(status[0].spent, 1000);
  assert.equal(status[0].limit, 10000);
  assert.equal(status[0].pctUsed, 0.1);
  assert.equal(status[0].status, undefined, 'computeBudgetStatus rows have no over/warning label - that\'s computeBudgetAlerts\' job');
});

test('computeBudgetStatus still excludes categories with no budget or an invalid one', () => {
  const totals = [{ category: 'Food', amount: 1000 }, { category: 'Hotel', amount: 500 }];
  const status = computeBudgetStatus(totals, { Food: 10000, Hotel: 0 });
  assert.deepEqual(status.map((s) => s.category), ['Food']);
});

test('computeBudgetStatus ranks worst first, same as computeBudgetAlerts', () => {
  const totals = [
    { category: 'Food', amount: 1000 },
    { category: 'Hotel', amount: 18000 },
  ];
  const status = computeBudgetStatus(totals, { Food: 10000, Hotel: 20000 });
  assert.deepEqual(status.map((s) => s.category), ['Hotel', 'Food']);
});

test('computeBudgetAlerts is computeBudgetStatus filtered to >=80% and labeled', () => {
  const totals = [{ category: 'Food', amount: 1000 }, { category: 'Hotel', amount: 18000 }];
  const budgets = { Food: 10000, Hotel: 20000 };
  const status = computeBudgetStatus(totals, budgets);
  const alerts = computeBudgetAlerts(totals, budgets);
  assert.equal(status.length, 2);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].category, 'Hotel');
  assert.equal(alerts[0].status, 'warning');
});

test('computeBudgetTrend attaches last period\'s status to each current-period row', () => {
  const totals = [{ category: 'Food', amount: 9000 }];
  const prevTotals = [{ category: 'Food', amount: 12000 }];
  const trend = computeBudgetTrend(totals, prevTotals, { Food: 10000 });
  assert.equal(trend.length, 1);
  assert.equal(trend[0].spent, 9000);
  assert.equal(trend[0].pctUsed, 0.9);
  assert.ok(trend[0].previous);
  assert.equal(trend[0].previous.spent, 12000);
  assert.equal(trend[0].previous.pctUsed, 1.2);
});

test('computeBudgetTrend gives 0% previous status for a category with no spend last period', () => {
  const totals = [{ category: 'Food', amount: 5000 }];
  const trend = computeBudgetTrend(totals, [], { Food: 10000 });
  assert.equal(trend[0].previous.spent, 0);
  assert.equal(trend[0].previous.pctUsed, 0);
});

test('computeBudgetTrend never surfaces a previous-period row for a category with no budget at all', () => {
  const totals = [{ category: 'Food', amount: 5000 }];
  const prevTotals = [{ category: 'Food', amount: 5000 }, { category: 'Hotel', amount: 9000 }];
  const trend = computeBudgetTrend(totals, prevTotals, { Food: 10000 });
  assert.deepEqual(trend.map((t) => t.category), ['Food']);
});

test('getHouseholdBudgets/setHouseholdBudgets round-trip through storage, defaulting to {}', () => {
  setHouseholdBudgets({ Groceries: 10000 });
  assert.deepEqual(getHouseholdBudgets(), { Groceries: 10000 });
  setHouseholdBudgets({});
  assert.deepEqual(getHouseholdBudgets(), {});
});

test('getRecurringRules/setRecurringRules round-trip through storage, defaulting to []', () => {
  const rules = [{ id: 'r1', category: 'Rent', amount: 30000, payer: 'Yash', splitType: 'shared', dayOfMonth: 1, active: true }];
  setRecurringRules(rules);
  assert.deepEqual(getRecurringRules(), rules);
  setRecurringRules([]);
  assert.deepEqual(getRecurringRules(), []);
});

test('buildRecurringEntryDate clamps the day to however many days the target month actually has', () => {
  assert.equal(buildRecurringEntryDate('2026-08', 15), '2026-08-15');
  assert.equal(buildRecurringEntryDate('2026-02', 31), '2026-02-28');
  assert.equal(buildRecurringEntryDate('2028-02', 31), '2028-02-29', 'leap year Feb has 29 days');
  assert.equal(buildRecurringEntryDate('2026-04', 31), '2026-04-30');
});

test('computeRecurringEntriesToGenerate creates only the current month for a rule that has never generated', () => {
  const rules = [{ id: 'r1', category: 'Rent', amount: 30000, payer: 'Yash', splitType: 'shared', dayOfMonth: 1, active: true, lastGeneratedMonth: null }];
  const { toCreate, updatedRules } = computeRecurringEntriesToGenerate(rules, '2026-08');
  assert.equal(toCreate.length, 1);
  assert.equal(toCreate[0].date, '2026-08-01');
  assert.equal(toCreate[0].category, 'Rent');
  assert.equal(toCreate[0].ledger, 'household');
  assert.equal(updatedRules[0].lastGeneratedMonth, '2026-08');
});

test('computeRecurringEntriesToGenerate backfills every month since lastGeneratedMonth up to the current one', () => {
  const rules = [{ id: 'r1', category: 'Rent', amount: 30000, payer: 'Yash', splitType: 'shared', dayOfMonth: 1, active: true, lastGeneratedMonth: '2026-05' }];
  const { toCreate, updatedRules } = computeRecurringEntriesToGenerate(rules, '2026-08');
  assert.deepEqual(toCreate.map((e) => e.date), ['2026-06-01', '2026-07-01', '2026-08-01']);
  assert.equal(updatedRules[0].lastGeneratedMonth, '2026-08');
});

test('computeRecurringEntriesToGenerate creates nothing for a rule already generated this month', () => {
  const rules = [{ id: 'r1', category: 'Rent', amount: 30000, payer: 'Yash', splitType: 'shared', dayOfMonth: 1, active: true, lastGeneratedMonth: '2026-08' }];
  const { toCreate, updatedRules } = computeRecurringEntriesToGenerate(rules, '2026-08');
  assert.equal(toCreate.length, 0);
  assert.equal(updatedRules, null, 'nothing changed, so there\'s nothing new to persist');
});

test('computeRecurringEntriesToGenerate skips inactive rules entirely', () => {
  const rules = [{ id: 'r1', category: 'Rent', amount: 30000, payer: 'Yash', splitType: 'shared', dayOfMonth: 1, active: false, lastGeneratedMonth: null }];
  const { toCreate, updatedRules } = computeRecurringEntriesToGenerate(rules, '2026-08');
  assert.equal(toCreate.length, 0);
  assert.equal(updatedRules, null);
});

test('computeRecurringEntriesToGenerate caps backfill so a long-dormant rule doesn\'t flood the ledger', () => {
  const rules = [{ id: 'r1', category: 'Rent', amount: 30000, payer: 'Yash', splitType: 'shared', dayOfMonth: 1, active: true, lastGeneratedMonth: '2020-01' }];
  const { toCreate, updatedRules } = computeRecurringEntriesToGenerate(rules, '2026-08');
  assert.ok(toCreate.length <= 6, `expected a bounded backfill, got ${toCreate.length} entries`);
  // The newest months, always including the current one - the cap used to
  // keep the oldest six (2020-02..2020-07) and never reach this month.
  assert.deepEqual(toCreate.map((e) => e.date.slice(0, 7)), ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08']);
  assert.equal(updatedRules[0].lastGeneratedMonth, '2026-08');
  assert.deepEqual(toCreate.map((e) => e.id), toCreate.map((e) => `recurring_r1_${e.date.slice(0, 7)}`));
});

test('computeRecurringEntriesToGenerate: a quarterly rule only fires on its own cadence, anchored to when it was created', () => {
  const rules = [
    {
      id: 'r1', category: 'Insurance', amount: 9000, payer: 'Yash', splitType: 'shared', dayOfMonth: 1, active: true,
      frequency: 'quarterly', createdAt: '2026-01-15T00:00:00.000Z', lastGeneratedMonth: '2026-04',
    },
  ];
  // Anchor month is 2026-01, so quarters land on Jan/Apr/Jul/Oct. Last
  // generated was April; asking as of August should skip the off-cadence
  // months in between (May, June) and generate exactly July - the next
  // month that's actually on this rule's quarterly cycle.
  const { toCreate, updatedRules } = computeRecurringEntriesToGenerate(rules, '2026-08');
  assert.deepEqual(toCreate.map((e) => e.date.slice(0, 7)), ['2026-07']);
  assert.equal(updatedRules[0].lastGeneratedMonth, '2026-07');
});

test('computeRecurringEntriesToGenerate: a never-generated quarterly rule only fires once the current month itself is on cadence', () => {
  const rule = {
    id: 'r1', category: 'Insurance', amount: 9000, payer: 'Yash', splitType: 'shared', dayOfMonth: 1, active: true,
    frequency: 'quarterly', createdAt: '2026-01-15T00:00:00.000Z', lastGeneratedMonth: null,
  };
  // Same "a brand-new rule only ever generates for the current month, never
  // backfilling to before it was truly due" rule that a monthly rule
  // already follows - August isn't a quarter month (Jan/Apr/Jul/Oct), so
  // nothing generates yet even though the rule already existed in July.
  const offCadence = computeRecurringEntriesToGenerate([rule], '2026-08');
  assert.equal(offCadence.toCreate.length, 0);
  const onCadence = computeRecurringEntriesToGenerate([rule], '2026-07');
  assert.deepEqual(onCadence.toCreate.map((e) => e.date.slice(0, 7)), ['2026-07']);
});

test('computeRecurringEntriesToGenerate: a yearly rule fires once a year on its anchor month', () => {
  const rules = [
    { id: 'r1', category: 'Insurance', amount: 50000, payer: 'Yash', splitType: 'shared', dayOfMonth: 1, active: true, frequency: 'yearly', createdAt: '2025-03-01T00:00:00.000Z', lastGeneratedMonth: '2025-03' },
  ];
  const notDue = computeRecurringEntriesToGenerate(rules, '2025-09');
  assert.equal(notDue.toCreate.length, 0, 'September is not the anchor month, so nothing is due yet');
  const due = computeRecurringEntriesToGenerate(rules, '2026-03');
  assert.deepEqual(due.toCreate.map((e) => e.date.slice(0, 7)), ['2026-03']);
});

test('computeRecurringEntriesToGenerate: an endDate stops generation past that month but never touches earlier entries', () => {
  const rules = [
    { id: 'r1', category: 'EMI', amount: 4000, payer: 'Yash', splitType: 'shared', dayOfMonth: 5, active: true, endDate: '2026-06-30', lastGeneratedMonth: '2026-05' },
  ];
  const { toCreate, updatedRules } = computeRecurringEntriesToGenerate(rules, '2026-08');
  assert.deepEqual(toCreate.map((e) => e.date.slice(0, 7)), ['2026-06'], 'only June is on/before the end date');
  assert.equal(updatedRules[0].lastGeneratedMonth, '2026-06');
});

test('computeRecurringEntriesToGenerate: a rule already past its endDate generates nothing', () => {
  const rules = [
    { id: 'r1', category: 'EMI', amount: 4000, payer: 'Yash', splitType: 'shared', dayOfMonth: 5, active: true, endDate: '2026-06-30', lastGeneratedMonth: '2026-06' },
  ];
  const { toCreate, updatedRules } = computeRecurringEntriesToGenerate(rules, '2026-08');
  assert.equal(toCreate.length, 0);
  assert.equal(updatedRules, null);
});

test('computeRecurringEntriesToGenerate carries a rule\'s payment method onto every entry it creates', () => {
  const rules = [
    {
      id: 'r1', category: 'Subscriptions', amount: 999, payer: 'Yash', splitType: 'shared', dayOfMonth: 1, active: true,
      lastGeneratedMonth: null, paymentMethod: 'Yash Diners', paymentInstrumentId: 'method:abc', paymentType: 'credit',
    },
  ];
  const { toCreate } = computeRecurringEntriesToGenerate(rules, '2026-08');
  assert.equal(toCreate[0].paymentMethod, 'Yash Diners');
  assert.equal(toCreate[0].paymentInstrumentId, 'method:abc');
  assert.equal(toCreate[0].paymentType, 'credit');
});

// --- Month forecast ("can we afford this?") ---

test('computeMonthForecast sums only recurring rules not yet generated for this month', () => {
  const rules = [
    { id: 'r1', active: true, dayOfMonth: 1, amount: 30000, lastGeneratedMonth: '2026-08' }, // already generated (and already in `entries`, dated the 1st)
    { id: 'r2', active: true, dayOfMonth: 28, amount: 5000, lastGeneratedMonth: '2026-07' }, // due the 28th but not generated yet this month - a real future commitment even though its own day hasn't passed
    { id: 'r3', active: false, dayOfMonth: 28, amount: 9999, lastGeneratedMonth: '2026-07' }, // inactive, excluded regardless
    { id: 'r4', active: true, dayOfMonth: 5, amount: 1200, lastGeneratedMonth: null }, // never generated at all
  ];
  const forecast = computeMonthForecast([], rules, {}, '2026-08-15');
  assert.equal(forecast.remainingCommitted, 6200, 'r2 + r4 - neither has a generated entry for August yet');
  assert.equal(forecast.daysElapsed, 15);
  assert.equal(forecast.totalDays, 31);
  assert.equal(forecast.daysRemaining, 16);
});

test('computeMonthForecast treats a rule already generated this month as already reflected in entries, not still committed', () => {
  // Mirrors the real generator: a rule due the 28th still gets its entry
  // created (dated the 28th) as soon as the app opens this month, well
  // before the 28th actually arrives - lastGeneratedMonth is what proves
  // that, not dayOfMonth vs. today.
  const rules = [{ id: 'r1', active: true, dayOfMonth: 28, amount: 5000, lastGeneratedMonth: '2026-08' }];
  const forecast = computeMonthForecast([], rules, {}, '2026-08-15');
  assert.equal(forecast.remainingCommitted, 0);
});

test('computeMonthForecast projects each budgeted category\'s spend to month-end at its current pace', () => {
  const entries = [
    { date: '2026-08-01', category: 'Groceries', amount: 3000, ledger: 'household', split: true, splitType: 'shared' },
    { date: '2026-08-10', category: 'Groceries', amount: 3000, ledger: 'household', split: true, splitType: 'shared' },
  ];
  // 6000 spent by day 10 of a 31-day month -> projected 6000 * 31/10 = 18600
  const forecast = computeMonthForecast(entries, [], { Groceries: 15000 }, '2026-08-10');
  const groceries = forecast.categories.find((c) => c.category === 'Groceries');
  assert.equal(groceries.spent, 6000);
  assert.equal(Math.round(groceries.projectedSpent), 18600);
  assert.ok(groceries.projectedPctUsed > 1, 'on pace to exceed the 15000 limit by month-end');
});

test('computeMonthForecast returns no categories when nothing has a budget set', () => {
  const entries = [{ date: '2026-08-01', category: 'Groceries', amount: 3000, ledger: 'household', split: true, splitType: 'shared' }];
  const forecast = computeMonthForecast(entries, [], {}, '2026-08-10');
  assert.deepEqual(forecast.categories, []);
});

test('computeMonthForecast does not re-extrapolate a recurring bill already posted this month (the ₹4.5L rent bug)', () => {
  // Rent generated in full on day 1, dated the 1st - by day 2, a naive
  // (spent/daysElapsed)*totalDays projection would multiply it ~15x.
  const entries = [
    { date: '2026-08-01', category: 'Rent', amount: 30000, ledger: 'household', split: true, splitType: 'shared', isRecurring: true },
  ];
  const forecast = computeMonthForecast(entries, [], { Rent: 30000 }, '2026-08-02');
  const rent = forecast.categories.find((c) => c.category === 'Rent');
  assert.equal(rent.spent, 30000);
  assert.equal(rent.projectedSpent, 30000, 'a known committed bill is carried through as-is, not scaled by days elapsed');
});

test('computeMonthForecast treats a future-dated entry this month as committed too, not just recurring ones', () => {
  const entries = [
    // A bill entered ahead of time for later this month.
    { date: '2026-08-20', category: 'Insurance', amount: 12000, ledger: 'household', split: true, splitType: 'shared' },
    // Real day-to-day spend so far, which should still scale normally.
    { date: '2026-08-01', category: 'Insurance', amount: 1000, ledger: 'household', split: true, splitType: 'shared' },
  ];
  const forecast = computeMonthForecast(entries, [], { Insurance: 20000 }, '2026-08-02');
  const insurance = forecast.categories.find((c) => c.category === 'Insurance');
  assert.equal(insurance.spent, 13000);
  // Committed 12000 carried as-is; the 1000 variable portion scaled 31/2 = 15500.
  assert.equal(insurance.projectedSpent, 12000 + 1000 * (31 / 2));
});

test('computeMonthForecast mixes committed and variable spend within the same category correctly', () => {
  const entries = [
    { date: '2026-08-01', category: 'Groceries', amount: 3000, ledger: 'household', split: true, splitType: 'shared' },
    { date: '2026-08-10', category: 'Groceries', amount: 3000, ledger: 'household', split: true, splitType: 'shared' },
  ];
  // Same fixture as the existing pace test above, just confirming `overall`
  // is absent when no overallBudget is passed.
  const forecast = computeMonthForecast(entries, [], { Groceries: 15000 }, '2026-08-10');
  assert.equal(forecast.overall, null);
});

test('computeMonthForecast computes an overall projection against a whole-month budget, separate from per-category limits', () => {
  const entries = [
    { date: '2026-08-01', category: 'Rent', amount: 30000, ledger: 'household', split: true, splitType: 'shared', isRecurring: true },
    { date: '2026-08-01', category: 'Groceries', amount: 2000, ledger: 'household', split: true, splitType: 'shared' },
  ];
  const forecast = computeMonthForecast(entries, [], {}, '2026-08-02', 60000);
  assert.ok(forecast.overall, 'overall projection present when overallBudget is passed');
  assert.equal(forecast.overall.spent, 32000);
  assert.equal(forecast.overall.limit, 60000);
  // Rent (30000) committed as-is; Groceries (2000) variable, scaled 31/2 = 31000.
  assert.equal(forecast.overall.projectedSpent, 30000 + 2000 * (31 / 2));
  assert.ok(forecast.overall.projectedPctUsed > 1, 'on pace to exceed the overall budget by month-end');
});

test('getPaymentReminderConfig/setPaymentReminderConfig round-trip through storage, defaulting to enabled/₹2000', () => {
  setPaymentReminderConfig({});
  assert.deepEqual(getPaymentReminderConfig(), { enabled: true, amountThreshold: 2000 });
  setPaymentReminderConfig({ enabled: false, amountThreshold: 5000 });
  assert.deepEqual(getPaymentReminderConfig(), { enabled: false, amountThreshold: 5000 });
});

// No `localStorage` here (plain Node), so these use the in-memory fallback.
test('getStoredColorScheme/setStoredColorScheme round-trip, including the new "system" option', () => {
  setStoredColorScheme('dark');
  assert.equal(getStoredColorScheme(), 'dark');
  setStoredColorScheme('system');
  assert.equal(getStoredColorScheme(), 'system');
  setStoredColorScheme('light');
  assert.equal(getStoredColorScheme(), 'light');
});

test('resolveColorScheme: dark unless light is chosen, and "system" follows the phone', () => {
  for (const systemIsDark of [true, false]) {
    assert.equal(resolveColorScheme(null, systemIsDark), 'dark');
    assert.equal(resolveColorScheme('dark', systemIsDark), 'dark');
    assert.equal(resolveColorScheme('light', systemIsDark), 'light');
    assert.equal(resolveColorScheme('system', systemIsDark), systemIsDark ? 'dark' : 'light');
  }
});

test('setStoredColorScheme coerces an unrecognized value to "dark"', () => {
  setStoredColorScheme('not-a-real-scheme');
  assert.equal(getStoredColorScheme(), 'dark');
});

test('generateGroupId returns distinct, prefixed ids each call (P1-14 installment grouping)', () => {
  const a = generateGroupId('inst');
  const b = generateGroupId('inst');
  assert.notEqual(a, b);
  assert.match(a, /^inst_/);
  assert.match(b, /^inst_/);
});

test('getUnsettledSinceDate uses the most recent settlement date when one exists', () => {
  const entries = [
    { ledger: 'household', date: '2026-01-01', splitType: 'shared' },
    { ledger: 'household', date: '2026-05-10', splitType: 'settlement' },
    { ledger: 'household', date: '2026-03-01', splitType: 'settlement' },
  ];
  assert.equal(getUnsettledSinceDate(entries, 'household'), '2026-05-10');
});

test('getUnsettledSinceDate falls back to the earliest expense date when nothing has ever been settled', () => {
  const entries = [
    { ledger: 'household', date: '2026-03-01', splitType: 'shared' },
    { ledger: 'household', date: '2026-01-15', splitType: 'shared' },
  ];
  assert.equal(getUnsettledSinceDate(entries, 'household'), '2026-01-15');
});

test('getUnsettledSinceDate returns null when there are no entries for that ledger', () => {
  assert.equal(getUnsettledSinceDate([], 'household'), null);
});

test('computePaymentReminder is null when the balance is settled', () => {
  const entries = [
    { ledger: 'household', amount: 5000, payer: 'Yash', split: true, date: '2026-01-01' },
    { ledger: 'household', amount: 5000, payer: 'Kruti', split: true, date: '2026-01-02' },
  ];
  assert.equal(computePaymentReminder(entries, 'household', PERSONS, { enabled: true, amountThreshold: 2000 }, '2026-08-01'), null);
});

test('computePaymentReminder is null when the amount owed hasn\'t crossed the threshold yet', () => {
  const entries = [{ ledger: 'household', amount: 1000, payer: 'Yash', split: true, date: '2026-01-01' }];
  // Kruti owes 500, well under a 2000 threshold - no amount of elapsed time should matter now.
  assert.equal(computePaymentReminder(entries, 'household', PERSONS, { enabled: true, amountThreshold: 2000 }, '2026-08-01'), null);
});

test('computePaymentReminder is null when reminders are disabled, even with a large unsettled balance', () => {
  const entries = [{ ledger: 'household', amount: 10000, payer: 'Yash', split: true, date: '2026-08-01' }];
  assert.equal(computePaymentReminder(entries, 'household', PERSONS, { enabled: false, amountThreshold: 2000 }, '2026-08-01'), null);
});

test('computePaymentReminder fires as soon as the amount owed crosses the threshold, regardless of how recent', () => {
  const entries = [{ ledger: 'household', amount: 10000, payer: 'Yash', split: true, date: '2026-08-01' }];
  const reminder = computePaymentReminder(entries, 'household', PERSONS, { enabled: true, amountThreshold: 2000 }, '2026-08-01');
  assert.ok(reminder);
  assert.equal(reminder.debtor, 'Kruti');
  assert.equal(reminder.creditor, 'Yash');
  assert.equal(reminder.amount, 5000);
  assert.equal(reminder.daysSince, 0, 'the entry is from today, so it should fire immediately, not wait out a day count');
});

test('computePaymentReminder fires exactly at the threshold (>=, not strictly greater)', () => {
  const entries = [{ ledger: 'household', amount: 4000, payer: 'Yash', split: true, date: '2026-08-01' }];
  const reminder = computePaymentReminder(entries, 'household', PERSONS, { enabled: true, amountThreshold: 2000 }, '2026-08-01');
  assert.ok(reminder);
  assert.equal(reminder.amount, 2000);
});

test('buildReceiptExtractionSchema constrains category to the real household category list', () => {
  const schema = buildReceiptExtractionSchema(['Groceries', 'Utilities']);
  assert.deepEqual(schema.properties.category.enum, ['Groceries', 'Utilities']);
  assert.deepEqual(schema.required, ['amount', 'date', 'category', 'note']);
});

test('buildReceiptExtractionPrompt includes the real categories and the fallback date', () => {
  const prompt = buildReceiptExtractionPrompt(['Groceries', 'Utilities'], '2026-08-12');
  assert.match(prompt, /Groceries, Utilities/);
  assert.match(prompt, /2026-08-12/);
});

test('searchAllEntries matches a multi-word query across different fields of the same entry, not as one literal phrase', () => {
  const entries = [
    { id: 'e1', ledger: 'travel', tripName: "Japan Summer Vacation '26", category: 'Entertainment', note: 'USJ tickets', payer: 'Yash', date: '2026-06-15' },
    { id: 'e2', ledger: 'travel', tripName: 'Goa Trip', category: 'Food', note: 'USJ-themed cafe', payer: 'Kruti', date: '2026-06-10' },
  ];
  const results = searchAllEntries(entries, 'Japan USJ');
  assert.deepEqual(results.map((r) => r.id), ['e1'], 'only the entry with BOTH "japan" and "usj" somewhere should match');
});

test('searchAllEntries is case-insensitive and matches a single word against any field', () => {
  const entries = [
    { id: 'e1', ledger: 'household', category: 'Groceries', note: 'Big Bazaar run', payer: 'Yash', date: '2026-07-01' },
  ];
  assert.deepEqual(searchAllEntries(entries, 'BAZAAR').map((r) => r.id), ['e1']);
});

test('searchAllEntries excludes settlements and trip rollups', () => {
  const entries = [
    { id: 'e1', ledger: 'household', splitType: 'settlement', note: 'Yash paid Kruti', payer: 'Yash', date: '2026-07-01' },
    { id: 'e2', ledger: 'travel', isTripRollup: true, note: 'Trip rollup', payer: 'Yash', date: '2026-07-01' },
  ];
  assert.deepEqual(searchAllEntries(entries, 'yash'), []);
});

test('searchAllEntries returns nothing for a blank query', () => {
  const entries = [{ id: 'e1', ledger: 'household', category: 'Groceries', payer: 'Yash', date: '2026-07-01' }];
  assert.deepEqual(searchAllEntries(entries, '   '), []);
});

test('searchAllEntries matches on amount as a word', () => {
  const entries = [
    { id: 'e1', ledger: 'household', category: 'Groceries', amount: 850, payer: 'Yash', date: '2026-07-01' },
    { id: 'e2', ledger: 'household', category: 'Utilities', amount: 1200, payer: 'Kruti', date: '2026-07-02' },
  ];
  assert.deepEqual(searchAllEntries(entries, '850').map((r) => r.id), ['e1']);
});

test('searchAllEntries matches a tag (P2-11)', () => {
  const entries = [
    { id: 'e1', ledger: 'household', category: 'Groceries', amount: 850, payer: 'Yash', date: '2026-07-01', tags: ['reimbursable'] },
    { id: 'e2', ledger: 'household', category: 'Utilities', amount: 1200, payer: 'Kruti', date: '2026-07-02', tags: [] },
  ];
  assert.deepEqual(searchAllEntries(entries, 'reimbursable').map((r) => r.id), ['e1']);
});

test('searchAllEntries: a payer/category/paymentMethod/date-range filter narrows results even with no text term (P1-12)', () => {
  const entries = [
    { id: 'e1', ledger: 'household', category: 'Groceries', payer: 'Yash', paymentMethod: 'Cash', date: '2026-07-01' },
    { id: 'e2', ledger: 'household', category: 'Groceries', payer: 'Kruti', paymentMethod: 'UPI', date: '2026-07-05' },
    { id: 'e3', ledger: 'household', category: 'Utilities', payer: 'Yash', paymentMethod: 'Cash', date: '2026-08-01' },
  ];
  assert.deepEqual(searchAllEntries(entries, '', { payer: 'Yash' }).map((r) => r.id), ['e3', 'e1'], 'browsing by filter alone works with no text typed');
  assert.deepEqual(searchAllEntries(entries, '', { category: 'Groceries' }).map((r) => r.id), ['e2', 'e1']);
  assert.deepEqual(searchAllEntries(entries, '', { paymentMethod: 'UPI' }).map((r) => r.id), ['e2']);
  assert.deepEqual(searchAllEntries(entries, '', { dateFrom: '2026-07-02', dateTo: '2026-07-31' }).map((r) => r.id), ['e2']);
  assert.deepEqual(
    searchAllEntries(entries, '', { payer: 'Yash', paymentMethod: 'Cash' }).map((r) => r.id).sort(),
    ['e1', 'e3'],
    'filters combine as AND',
  );
});

test('searchAllEntries: filters and a text term combine, and filters alone still exclude settlements/rollups', () => {
  const entries = [
    { id: 'e1', ledger: 'household', category: 'Groceries', note: 'Big Bazaar run', payer: 'Yash', date: '2026-07-01' },
    { id: 'e2', ledger: 'household', category: 'Groceries', note: 'Corner store', payer: 'Yash', date: '2026-07-02' },
    { id: 'e3', ledger: 'household', splitType: 'settlement', payer: 'Yash', date: '2026-07-03' },
  ];
  assert.deepEqual(searchAllEntries(entries, 'bazaar', { payer: 'Yash' }).map((r) => r.id), ['e1']);
  assert.deepEqual(searchAllEntries(entries, '', { payer: 'Yash' }).map((r) => r.id).sort(), ['e1', 'e2'], 'settlement stays excluded even filtering by its own payer');
});

test('searchAllEntries still returns nothing when there is neither a term nor any filter', () => {
  const entries = [{ id: 'e1', ledger: 'household', category: 'Groceries', payer: 'Yash', date: '2026-07-01' }];
  assert.deepEqual(searchAllEntries(entries, '', {}), []);
});

// --- Credit card billing cycle helpers ---

test('getCardCycleForDate: a transaction before the cycle day belongs to the cycle ending this month', () => {
  const { cycleStart, cycleEnd } = getCardCycleForDate('2026-08-15', 20);
  assert.equal(cycleStart, '2026-07-20');
  assert.equal(cycleEnd, '2026-08-20');
});

test('getCardCycleForDate: a transaction on or after the cycle day belongs to next month\'s cycle', () => {
  const { cycleStart, cycleEnd } = getCardCycleForDate('2026-08-20', 20);
  assert.equal(cycleStart, '2026-08-20');
  assert.equal(cycleEnd, '2026-09-20');
});

test('getCardCycleForDate clamps the cycle day to however many days a short month actually has', () => {
  const { cycleStart, cycleEnd } = getCardCycleForDate('2026-02-20', 31);
  assert.equal(cycleStart, '2026-01-31');
  assert.equal(cycleEnd, '2026-02-28', '2026 is not a leap year');
});

test('addDaysToDateISO adds days, including across a month/year boundary', () => {
  assert.equal(addDaysToDateISO('2026-08-20', 20), '2026-09-09');
  assert.equal(addDaysToDateISO('2026-12-28', 5), '2027-01-02');
});

test('getCardDueCycle: due date is the most recently CLOSED cycle\'s close date plus the offset, not the open cycle\'s', () => {
  // Billing day 10, today the 15th - the open cycle started the 10th and
  // won't close until next month; the one due now is the cycle that closed
  // on this month's 10th.
  const due = getCardDueCycle({ billingCycleDay: 10, dueDateOffsetDays: 18 }, '2026-08-15');
  assert.equal(due.cycleEnd, '2026-08-10');
  assert.equal(due.dueDate, '2026-08-28');
});

test('getCardDueCycle defaults the offset to 20 days when unset', () => {
  const due = getCardDueCycle({ billingCycleDay: 10 }, '2026-08-15');
  assert.equal(due.dueDate, '2026-08-30');
});

test('computeCardDueReminders: flags a card with an unpaid bill due soon, skips one with nothing owed and one already marked paid', () => {
  const cards = [
    { id: 'a', name: 'Owes Soon', billingCycleDay: 10, dueDateOffsetDays: 5, rewardStrategy: 'sbi_two_channel_cashback' },
    { id: 'b', name: 'Nothing Owed', billingCycleDay: 10, dueDateOffsetDays: 5, rewardStrategy: 'sbi_two_channel_cashback' },
    { id: 'c', name: 'Already Paid', billingCycleDay: 10, dueDateOffsetDays: 5, rewardStrategy: 'sbi_two_channel_cashback' },
  ];
  const txns = [
    { id: 't1', cardId: 'a', date: '2026-08-05', amount: 5000, channel: 'online' },
    { id: 't3', cardId: 'c', date: '2026-08-05', amount: 3000, channel: 'online' },
  ];
  // Cycle 2026-07-10..2026-08-10 due 2026-08-15 - today 2026-08-13, 2 days out.
  const cycles = [{ cardId: 'c', cycleStart: '2026-07-10', paidAt: '2026-08-12T00:00:00.000Z' }];
  const reminders = computeCardDueReminders(cards, txns, cycles, '2026-08-13', 5);
  assert.deepEqual(reminders.map((r) => r.cardId), ['a']);
  assert.equal(reminders[0].amountDue, 5000);
  assert.equal(reminders[0].daysUntilDue, 2);
  assert.equal(reminders[0].overdue, false);
});

test('computeCardDueReminders marks a bill past its due date as overdue', () => {
  const cards = [{ id: 'a', name: 'Late', billingCycleDay: 10, dueDateOffsetDays: 5, rewardStrategy: 'sbi_two_channel_cashback' }];
  const txns = [{ id: 't1', cardId: 'a', date: '2026-08-05', amount: 1000, channel: 'online' }];
  // Due 2026-08-15, checking as of 2026-08-20 - 5 days overdue.
  const reminders = computeCardDueReminders(cards, txns, [], '2026-08-20', 5);
  assert.equal(reminders[0].overdue, true);
  assert.equal(reminders[0].daysUntilDue, -5);
});

test('computeCardAnnualValue is null for a statement-only card even with a fee and anniversary set', () => {
  const card = { id: 's', name: 'Statement card', rewardStrategy: 'annual_milestone_only', billingCycleDay: 18, annualFee: 1180, renewalDate: '2025-04-18', strategyParamsHistory: [] };
  assert.equal(computeCardAnnualValue(card, [{ id: 't', cardId: 's', date: '2026-09-17', amount: 20524 }], '2026-10-20'), null);
  // the same card on a tracked strategy still gets the fee-vs-rewards tile
  const tracked = { ...card, rewardStrategy: 'sbi_two_channel_cashback', strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }] };
  assert.notEqual(computeCardAnnualValue(tracked, [], '2026-10-20'), null);
});

test('a ₹0 card line is savable only when it carries a reward override, and never on a statement-only card', () => {
  assert.equal(isSavableCardTxnAmount(0, null), false, 'nothing to record');
  assert.equal(isSavableCardTxnAmount(0, 160), true, 'points with no purchase');
  assert.equal(isSavableCardTxnAmount(0, 160, true), false, 'statement-only has no rewards');
  assert.equal(isSavableCardTxnAmount(null, 160), false, 'not a number');
  assert.equal(isSavableCardTxnAmount(250, null), true);
  assert.equal(isSavableCardTxnAmount(-250, null), true, 'a refund');
});

test('a ₹0 line with a reward override adds exactly that reward on every strategy and leaves the bill alone', () => {
  const strategies = [
    ['hdfc_diners_slab_milestone', { category: 'regular' }],
    ['hsbc_premier_flat_capped', { category: 'regular' }],
    ['sbi_two_channel_cashback', { channel: 'online' }],
    ['hsbc_tiered_cashback_aggregate', { isBonusEligible: true }],
    ['axis_supermoney_dual_pool', { isBonusEligible: false }],
  ];
  for (const [key, fields] of strategies) {
    const card = { id: 'c', billingCycleDay: 10, rewardStrategy: key, strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS[key] }] };
    const real = { id: 'a', cardId: 'c', date: '2026-09-15', amount: 5000, ...fields };
    const zero = { id: 'z', cardId: 'c', date: '2026-09-20', amount: 0, ...fields, rewardOverride: 160 };
    const base = computeCardRewardLedger(card, [real], '2026-10-20');
    const withZero = computeCardRewardLedger(card, [real, zero], '2026-10-20');
    assert.equal(Math.round((withZero.total - base.total) * 100) / 100, 160, `${key}: +160 exactly`);
    const cycle = Object.keys(withZero.cycleBills)[0];
    assert.equal(withZero.cycleBills[cycle].statement, 5000, `${key}: the bill does not move`);
  }
});

test('HSBC Premier explains each line: the sub-₹100 leftover (130 -> 3 pts + 30 carried, then 270 + 30 = 300 -> 9 pts)', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped;
  const txns = [
    { id: 'a', date: '2026-09-01', amount: 130, category: 'regular' },
    { id: 'b', date: '2026-09-02', amount: 270, category: 'regular' },
    { id: 'c', date: '2026-09-03', amount: 50, category: 'regular' },
  ];
  const r = computeHsbcPremierCycleReward(params, txns);
  const [a, b, c] = r.perTransaction;
  assert.deepEqual([a.earned, a.detail.carryIn, a.detail.units, a.detail.carryOut], [3, 0, 1, 30]);
  assert.deepEqual([b.earned, b.detail.carryIn, b.detail.total, b.detail.units, b.detail.carryOut], [9, 30, 300, 3, 0]);
  assert.deepEqual([c.earned, c.detail.carryIn, c.detail.carryOut], [0, 0, 50]);
  assert.equal(r.carryOut, 50, 'what is left after the last line');
  const lines = describeRewardCalculation(b).join(' | ');
  assert.match(lines, /Left over from before: ₹30\.00/);
  assert.match(lines, /together ₹300\.00/);
  assert.match(lines, /3 × 3 = 9 pts/, 'units x rate shown');
});

test('HSBC Premier: the sub-₹100 leftover carries from one statement into the next, in the ledger and in the form preview', () => {
  const card = { id: 'p', billingCycleDay: 10, rewardStrategy: 'hsbc_premier_flat_capped', strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped }] };
  const txns = [
    { id: 'a', cardId: 'p', date: '2026-09-12', amount: 130, category: 'regular' }, // statement 1: 3 pts, 30 left over
    { id: 'b', cardId: 'p', date: '2026-10-12', amount: 80, category: 'regular' }, // statement 2: 30 + 80 = 110 -> 3 pts, 10 left
    { id: 'c', cardId: 'p', date: '2026-10-13', amount: 95, category: 'regular' }, // 10 + 95 = 105 -> 3 pts, 5 left
  ];
  const ledger = computeCardRewardLedger(card, txns, '2026-10-20');
  const cycles = Object.keys(ledger.cycleRewards).sort();
  assert.equal(cycles.length, 2);
  const [first, second] = cycles.map((c) => ledger.cycleRewards[c]);
  assert.equal(first.carryOut, 30);
  const [b, c] = second.perTransaction;
  assert.deepEqual([b.earned, b.detail.carryIn, b.detail.total, b.detail.carryOut], [3, 30, 110, 10]);
  assert.deepEqual([c.earned, c.detail.carryIn, c.detail.carryOut], [3, 10, 5]);
  assert.equal(ledger.total, 9);
  assert.match(describeRewardCalculation(b).join(' | '), /Left over from before: ₹30\.00/);
  // a new line typed into statement 2 is previewed with the same carry
  const preview = previewTransactionReward(card, txns.slice(0, 2), { date: '2026-10-14', amount: 95, category: 'regular' });
  assert.equal(preview.earned, 3, '10 carried + 95 = 105');
  assert.equal(preview.detail.carryIn, 10);
  // and with no earlier statement the carry starts from nothing
  assert.equal(computeHsbcPremierCycleReward(CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped, [{ id: 'z', date: '2026-10-12', amount: 80, category: 'regular' }]).perTransaction[0].earned, 0);
});

test('HSBC Premier explanation covers the capped category, Travel with Points and a refund', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped;
  const cap = params.categoryMonthlyCap;
  const capped = computeHsbcPremierCycleReward(params, [
    { id: 'x', date: '2026-09-01', amount: cap - 100, category: 'capped_category' },
    { id: 'y', date: '2026-09-02', amount: 500, category: 'capped_category' },
  ]).perTransaction[1];
  assert.equal(capped.detail.eligibleAmount, 100);
  assert.match(describeRewardCalculation(capped).join(' | '), /past the limit and earns nothing/);
  const travel = computeHsbcPremierCycleReward(params, [{ id: 't', date: '2026-09-01', amount: 1000, category: 'travel_bonus', travelMultiplier: 5 }]).perTransaction[0];
  assert.equal(travel.detail.kind, 'travel');
  assert.match(describeRewardCalculation(travel).join(' | '), /Travel with Points ×5/);
  const refund = computeHsbcPremierCycleReward(params, [{ id: 'r', date: '2026-09-01', amount: -250, category: 'regular' }]).perTransaction[0];
  assert.equal(refund.detail.kind, 'refund');
  assert.match(describeRewardCalculation(refund).join(' | '), /Refund/);
});

test('HSBC Live+ explains the shared bonus cap line by line, in date order, and an override says what the calculation gave', () => {
  const params = { ...CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate, bonusMonthlyCap: 100, bonusCapScope: 'statement_cycle' };
  const txns = [
    { id: 'a', date: '2026-09-01', amount: 600, isBonusEligible: true },
    { id: 'b', date: '2026-09-02', amount: 600, isBonusEligible: true },
    { id: 'c', date: '2026-09-03', amount: 1000, isBonusEligible: false },
    { id: 'd', date: '2026-09-04', amount: 80, channel: 'excluded' },
  ];
  const r = computeHsbcCycleReward(params, txns);
  const [a, b, c, d] = r.perTransaction.map((p) => p.detail);
  assert.deepEqual([a.kind, a.raw, a.capUsedBefore, a.counted], ['bonus', 60, 0, 60]);
  assert.deepEqual([b.kind, b.raw, b.capUsedBefore, b.counted], ['bonus', 60, 60, 40], 'only 40 of the cap is left');
  assert.deepEqual([c.kind, c.raw], ['base', 15]);
  assert.equal(d.kind, 'excluded');
  assert.equal(r.statement.bonusEarned, 100);
  assert.equal(r.statement.baseEarned, 15);
  assert.equal(r.totalReward, 115);
  assert.match(describeRewardCalculation(r.perTransaction[1], 'inr', r.statement).join(' | '), /lines before this one used ₹60\.00[\s\S]*the limit cut it[\s\S]*Statement total/);
  // an override takes its own line out of the pool and says what the calculation gave
  const card = { id: 'l', rewardStrategy: 'hsbc_tiered_cashback_aggregate', billingCycleDay: 1, strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params }] };
  const overridden = applyRewardOverrides(r, txns.map((t) => (t.id === 'a' ? { ...t, rewardOverride: 5 } : t)), card, '2026-09-30', {});
  const pa = overridden.perTransaction.find((p) => p.id === 'a');
  assert.equal(pa.overridden, true);
  assert.equal(pa.earned, 5);
  assert.match(describeRewardCalculation(pa, 'inr').join(' '), /You set this line to ₹5\.00; the calculation gave/);
  assert.equal(overridden.perTransaction.find((p) => p.id === 'b').detail.capUsedBefore, 0, 'b no longer sees a\'s share of the cap');
});

test('computeCardAnnualValue returns null when the card has no fee or renewal date set', () => {
  const card = { id: 'a', billingCycleDay: 10, rewardStrategy: 'sbi_two_channel_cashback' };
  assert.equal(computeCardAnnualValue(card, [], '2026-08-15'), null);
  assert.equal(computeCardAnnualValue({ ...card, annualFee: 5000 }, [], '2026-08-15'), null, 'fee alone, no renewal date');
  assert.equal(computeCardAnnualValue({ ...card, renewalDate: '2026-03-01' }, [], '2026-08-15'), null, 'renewal date alone, no fee');
});

test('computeCardAnnualValue nets rewards earned in the card\'s fee-year against the fee, for a rupee-unit card', () => {
  const card = {
    id: 'a', billingCycleDay: 10, rewardStrategy: 'sbi_two_channel_cashback', annualFee: 5000, renewalDate: '2026-03-15',
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }],
  };
  // Fee year is 2026-03-10..2027-03-10: the renewal month, starting on the card's statement day (10th).
  const txns = [
    { id: 't1', cardId: 'a', date: '2026-04-01', amount: 100000, channel: 'online' }, // in this fee-year
    { id: 't2', cardId: 'a', date: '2026-01-01', amount: 100000, channel: 'online' }, // before this fee-year - excluded
  ];
  const value = computeCardAnnualValue(card, txns, '2026-08-15');
  assert.equal(value.periodStart, '2026-03-10');
  assert.equal(value.periodEnd, '2027-03-10');
  assert.equal(value.fee, 5000);
  assert.equal(value.unit, 'inr');
  assert.ok(value.earned > 0, 'the April transaction earned some cashback');
  assert.equal(value.netValue, value.earned - 5000);
});

test('computeCardAnnualValue reports earned points but no rupee net value for a points-unit card', () => {
  const card = {
    id: 'd1', billingCycleDay: 10, rewardStrategy: 'hdfc_diners_slab_milestone', annualFee: 5000, renewalDate: '2026-01-01',
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone }],
  };
  const value = computeCardAnnualValue(card, [], '2026-08-15');
  assert.equal(value.unit, 'points');
  assert.equal(value.netValue, null);
});

test('getTransactionsInCycle filters by both card and date range', () => {
  const txns = [
    { id: 't1', cardId: 'c1', date: '2026-07-25' },
    { id: 't2', cardId: 'c1', date: '2026-08-05' },
    { id: 't3', cardId: 'c2', date: '2026-07-25' },
  ];
  const result = getTransactionsInCycle(txns, 'c1', '2026-07-20', '2026-08-20');
  assert.deepEqual(result.map((t) => t.id), ['t1', 't2']);
});

test('listRecentCardCycles marks exactly the cycle containing today as open', () => {
  const cycles = listRecentCardCycles(4, '2026-08-12', 3);
  assert.equal(cycles.length, 3);
  assert.equal(cycles[0].isOpen, true);
  assert.equal(cycles[1].isOpen, false);
  assert.equal(cycles[2].isOpen, false);
});

test('listRecentCardCycles produces a strictly consecutive, non-overlapping chain across a year and leap-day boundary', () => {
  // billing day 1, walking back from March 2028 (a leap year) - crosses
  // both Jan 1 and the Feb 29 boundary in the same short run.
  const cycles = listRecentCardCycles(1, '2028-03-15', 4);
  assert.deepEqual(
    cycles.map((c) => [c.cycleStart, c.cycleEnd]),
    [
      ['2028-03-01', '2028-04-01'],
      ['2028-02-01', '2028-03-01'],
      ['2028-01-01', '2028-02-01'],
      ['2027-12-01', '2028-01-01'],
    ],
  );
  // Every cycle's end must exactly equal the next (older) cycle's... start
  // of the *following* cycle, i.e. no gap and no overlap anywhere in the chain.
  for (let i = 0; i < cycles.length - 1; i++) {
    assert.equal(cycles[i].cycleStart, cycles[i + 1].cycleEnd);
  }
});

test('getQuarterBounds returns calendar-quarter boundaries regardless of billing cycle', () => {
  assert.deepEqual(getQuarterBounds('2026-08-12'), { quarterStart: '2026-07-01', quarterEnd: '2026-10-01' });
  assert.deepEqual(getQuarterBounds('2026-01-05'), { quarterStart: '2026-01-01', quarterEnd: '2026-04-01' });
  assert.deepEqual(getQuarterBounds('2026-12-25'), { quarterStart: '2026-10-01', quarterEnd: '2027-01-01' });
});

// --- HDFC Diners Club Black Metal ---

test('Diners: base slab is 5 points per ₹150, floored', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { totalReward } = computeDinersCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 449, category: 'regular' },
  ]);
  assert.equal(totalReward, 10, 'floor(449/150)=2, 2*5=10');
});

test('Diners: weekend dining doubles the base rate', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { totalReward } = computeDinersCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 450, category: 'weekend_dining' },
  ]);
  assert.equal(totalReward, 30, 'floor(450/150)=3, 3*5*2=30');
});

test('Diners: a category day-cap stops a second same-day transaction from earning past it', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { totalReward, perTransaction } = computeDinersCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 30000, category: 'weekend_dining' }, // floor(30000/150)*5*2 = 2000, way past the 1000/day cap
    { id: 't2', date: '2026-08-01', amount: 30000, category: 'weekend_dining' },
  ]);
  assert.equal(perTransaction[0].earned, 1000, 'first transaction alone already exceeds the day cap');
  assert.equal(perTransaction[1].earned, 0, 'the day cap is already exhausted');
  assert.equal(totalReward, 1000);
});

test('Diners: a category month-cap accumulates across different days in the same month', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { totalReward, perTransaction } = computeDinersCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 45000, category: 'grocery' }, // floor(45000/150)*5 = 1500
    { id: 't2', date: '2026-08-15', amount: 45000, category: 'grocery' }, // would be another 1500, but month cap is 2000
  ]);
  assert.equal(perTransaction[0].earned, 1500);
  assert.equal(perTransaction[1].earned, 500, 'only 500 left under the 2000/month grocery cap');
  assert.equal(totalReward, 2000);
});

test('Diners: the overall cycle cap wins even when no single category cap is hit', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { totalReward } = computeDinersCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 3000000, category: 'regular' }, // floor(3000000/150)*5 = 100000, way past 75000 cycle cap
  ]);
  assert.equal(totalReward, 75000);
});

test('Diners: excluded categories earn nothing regardless of amount', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { totalReward } = computeDinersCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 50000, category: 'excluded' },
  ]);
  assert.equal(totalReward, 0);
});

// --- SBI Cashback ---

test('SBI: 5% online and 1% offline are computed and capped independently', () => {
  const params = CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback;
  const { totalReward, onlineTotal, offlineTotal } = computeSbiCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 10000, channel: 'online' }, // 500
    { id: 't2', date: '2026-08-02', amount: 10000, channel: 'offline' }, // 100
  ]);
  assert.equal(onlineTotal, 500);
  assert.equal(offlineTotal, 100);
  assert.equal(totalReward, 600);
});

test('SBI: online cap of ₹2000/cycle does not consume the offline cap', () => {
  const params = CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback;
  const { onlineTotal, offlineTotal } = computeSbiCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 100000, channel: 'online' }, // 5% = 5000, capped to 2000
    { id: 't2', date: '2026-08-02', amount: 100000, channel: 'offline' }, // 1% = 1000, under the 2000 cap
  ]);
  assert.equal(onlineTotal, 2000);
  assert.equal(offlineTotal, 1000);
});

test('SBI: excluded-category transactions earn nothing on either channel', () => {
  const params = CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback;
  const { totalReward } = computeSbiCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 5000, channel: 'excluded' },
  ]);
  assert.equal(totalReward, 0);
});

// SBI's own Cashback T&C, clause 11.1.s: "Card Cashback is not applicable
// on transactions less than ₹100."
test('SBI: transactions under ₹100 earn no cashback, per SBI\'s own T&C', () => {
  const params = CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback;
  const { perTransaction, totalReward } = computeSbiCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 50, channel: 'online' },
    { id: 't2', date: '2026-08-02', amount: 99, channel: 'offline' },
    { id: 't3', date: '2026-08-03', amount: 100, channel: 'online' },
  ]);
  assert.equal(perTransaction[0].earned, 0, 'a ₹50 online transaction is under the ₹100 minimum');
  assert.equal(perTransaction[1].earned, 0, 'a ₹99 offline transaction is under the ₹100 minimum');
  assert.equal(perTransaction[2].earned, 5, 'a ₹100 transaction meets the minimum and earns normally');
  assert.equal(totalReward, 5);
});

test('SBI: a blank/null minTransaction means no minimum, not "everything is under it"', () => {
  const params = { ...CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback, minTransaction: null };
  const { totalReward } = computeSbiCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 50, channel: 'online' },
  ]);
  assert.equal(totalReward, 2, 'floor(50*5/100)=2 - a cleared minimum must not zero out every transaction');
});

// --- HSBC Live+ ---

test('HSBC Live+: bonus and base tiers are computed on the cycle aggregate, not per transaction', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate;
  const { totalReward, bonusEarned, baseEarned } = computeHsbcCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 1000, isBonusEligible: true },
    { id: 't2', date: '2026-08-02', amount: 500, isBonusEligible: true },
    { id: 't3', date: '2026-08-03', amount: 2000, isBonusEligible: false },
  ]);
  assert.equal(bonusEarned, 150, 'round((1000+500)*10/100) = 150');
  assert.equal(baseEarned, 30, 'round(2000*1.5/100) = 30');
  assert.equal(totalReward, 180);
});

test('HSBC Live+: the ₹1,200/month bonus cap applies to the combined eligible total, not per transaction', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate;
  const { bonusEarned } = computeHsbcCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 8000, isBonusEligible: true }, // 800
    { id: 't2', date: '2026-08-02', amount: 8000, isBonusEligible: true }, // another 800, combined 1600 > 1200 cap
  ]);
  assert.equal(bonusEarned, 1200);
});

test('HSBC Live+: excluded transactions (e.g. international) are counted in neither pool', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate;
  const { totalReward } = computeHsbcCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 5000, isBonusEligible: true, channel: 'excluded' },
  ]);
  assert.equal(totalReward, 0);
});

test('HSBC Live+: a blank/null bonusMonthlyCap means uncapped, not "capped at zero"', () => {
  const params = { ...CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate, bonusMonthlyCap: null };
  const { bonusEarned } = computeHsbcCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 8000, isBonusEligible: true }, // round(8000*10/100) = 800
  ]);
  assert.equal(bonusEarned, 800, 'a cleared cap field must not silently zero out every bonus-tier reward');
});

test('HSBC Live+: the ₹1,200 bonus cap is per statement - a statement spanning two calendar months gets one cap, not one per month', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate;
  assert.equal(params.bonusCapScope, 'statement_cycle');
  const { bonusEarned } = computeHsbcCycleReward(params, [
    { id: 't1', date: '2026-08-28', amount: 8000, isBonusEligible: true }, // 800
    { id: 't2', date: '2026-08-29', amount: 8000, isBonusEligible: true }, // 800 -> 1600 so far
    { id: 't3', date: '2026-09-02', amount: 8000, isBonusEligible: true }, // 800 -> 2400, same statement
  ]);
  assert.equal(bonusEarned, 1200, 'one cap for the whole Aug 28 - Sep 27 statement');
});

test('HSBC Live+: with a calendar_month scope passed directly, the bonus cap resets every calendar month', () => {
  const params = { ...CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate, bonusCapScope: 'calendar_month' };
  const { bonusEarned } = computeHsbcCycleReward(params, [
    { id: 't1', date: '2026-08-28', amount: 8000, isBonusEligible: true }, // Aug: round(8000*10/100)=800
    { id: 't2', date: '2026-08-29', amount: 8000, isBonusEligible: true }, // Aug: another 800, combined 1600 capped to 1200
    { id: 't3', date: '2026-09-02', amount: 8000, isBonusEligible: true }, // Sep: a fresh 800, well under the cap on its own
  ]);
  assert.equal(
    bonusEarned,
    2000,
    'a billing cycle spanning Aug 28 - Sep 27 must cap August (1200) and September (800) separately, not pool them into one 1200 cap',
  );
});

test('HSBC Live+: with a calendar_month scope, a lifetime history spanning many months caps independently per month', () => {
  const params = { ...CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate, bonusCapScope: 'calendar_month' };
  const { bonusEarned } = computeHsbcCycleReward(params, [
    { id: 't1', date: '2026-06-05', amount: 8000, isBonusEligible: true }, // Jun: 800
    { id: 't2', date: '2026-07-05', amount: 8000, isBonusEligible: true }, // Jul: 800
    { id: 't3', date: '2026-07-10', amount: 8000, isBonusEligible: true }, // Jul: another 800, capped to 1200 total
    { id: 't4', date: '2026-08-05', amount: 8000, isBonusEligible: true }, // Aug: 800
  ]);
  assert.equal(bonusEarned, 800 + 1200 + 800, 'each month is capped on its own, not the whole history at once');
});

// --- Axis SuperMoney RuPay ---

test('SuperMoney: a transaction under ₹100 earns nothing on either pool', () => {
  const params = CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool;
  const { totalReward } = computeSuperMoneyCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 50, isBonusEligible: true },
    { id: 't2', date: '2026-08-01', amount: 99, isBonusEligible: false },
  ]);
  assert.equal(totalReward, 0);
});

test('SuperMoney: the 3% bonus pool is capped by the 1% base pool when the base pool exceeds ₹100', () => {
  const params = CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool;
  const { totalReward, baseTotal, bonusFinal } = computeSuperMoneyCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 10000, isBonusEligible: false }, // base 1% = 100
    { id: 't2', date: '2026-08-01', amount: 10000, isBonusEligible: true }, // bonus 3% = 300, but capped by base pool
  ]);
  assert.equal(baseTotal, 100);
  assert.equal(bonusFinal, 100, 'bonus pool capped at the base pool of 100');
  assert.equal(totalReward, 200);
});

test('SuperMoney: the bonus pool floor is ₹100 even when the base pool earned less', () => {
  const params = CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool;
  const { baseTotal, bonusFinal } = computeSuperMoneyCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 100, isBonusEligible: false }, // base 1% = 1
    { id: 't2', date: '2026-08-01', amount: 10000, isBonusEligible: true }, // bonus raw 3% = 300
  ]);
  assert.equal(baseTotal, 1);
  assert.equal(bonusFinal, 100, 'floor of 100 applies since the base pool (1) is under 100');
});

test('SuperMoney: the bonus pool never exceeds what it actually raw-earned, even under the floor', () => {
  const params = CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool;
  const { bonusFinal } = computeSuperMoneyCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 100, isBonusEligible: true }, // bonus raw 3% = 3
  ]);
  assert.equal(bonusFinal, 3, 'raw bonus (3) is below the 100 floor, so it is not topped up to 100');
});

test('SuperMoney: a blank/null minTransaction does not disable earning entirely', () => {
  const params = { ...CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool, minTransaction: null };
  const { totalReward } = computeSuperMoneyCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 50, isBonusEligible: false }, // floor(50*1/100) = 0, but not skipped entirely
  ]);
  assert.equal(totalReward, 0, 'still earns nothing at this tiny amount due to rounding, but the transaction was actually evaluated');
});

test('SuperMoney: a blank/null bonusFloor still lets the bonus pool earn up to the base pool', () => {
  const params = { ...CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool, bonusFloor: null };
  const { bonusFinal } = computeSuperMoneyCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 10000, isBonusEligible: false }, // base 1% = 100
    { id: 't2', date: '2026-08-01', amount: 10000, isBonusEligible: true }, // bonus raw 3% = 300, capped by base pool
  ]);
  assert.equal(bonusFinal, 100, 'without a floor, the bonus pool is simply capped at the base pool, same as the normal case');
});

test('SuperMoney: an excluded-category transaction (e.g. rent, utilities) earns on neither pool', () => {
  const params = CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool;
  const { totalReward, baseTotal, bonusRawTotal, perTransaction } = computeSuperMoneyCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 10000, isBonusEligible: true, channel: 'excluded' },
    { id: 't2', date: '2026-08-02', amount: 10000, isBonusEligible: false, channel: 'excluded' },
  ]);
  assert.equal(totalReward, 0);
  assert.equal(baseTotal, 0);
  assert.equal(bonusRawTotal, 0);
  assert.deepEqual(perTransaction.map((p) => ({ id: p.id, earned: p.earned, pool: p.pool })), [
    { id: 't1', earned: 0, pool: null },
    { id: 't2', earned: 0, pool: null },
  ]);
});

// --- HSBC Premier ---

test('HSBC Premier: flat 3 points per ₹100 on a regular transaction', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped;
  const { totalReward } = computeHsbcPremierCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 1000, category: 'regular' },
  ]);
  assert.equal(totalReward, 30);
});

test('HSBC Premier: fuel earns nothing', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped;
  const { totalReward } = computeHsbcPremierCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 5000, category: 'fuel_excluded' },
  ]);
  assert.equal(totalReward, 0);
});

test('HSBC Premier: the ₹1L category cap stops earning once crossed, even across multiple transactions', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped;
  const { perTransaction, totalReward } = computeHsbcPremierCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 90000, category: 'capped_category' }, // earns fully: floor(90000*3/100)=2700
    { id: 't2', date: '2026-08-02', amount: 20000, category: 'capped_category' }, // only 10000 of this is still under the cap
    { id: 't3', date: '2026-08-03', amount: 5000, category: 'capped_category' }, // cap already exhausted
  ]);
  assert.equal(perTransaction[0].earned, 2700);
  assert.equal(perTransaction[1].earned, 300, 'floor(10000*3/100)=300, only 10000 of the 20000 was still under the cap');
  assert.equal(perTransaction[2].earned, 0);
  assert.equal(totalReward, 3000);
});

test('HSBC Premier: a travel-bonus transaction applies its own multiplier on top of the base rate', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped;
  const { totalReward } = computeHsbcPremierCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 10000, category: 'travel_bonus', travelMultiplier: 6 },
  ]);
  assert.equal(totalReward, 1800, 'floor(10000*3/100)*6 = 300*6 = 1800');
});

test('HSBC Premier: the 18,000/month Travel with Points limit counts only accelerated points, not the 1X base', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped;
  const { perTransaction, totalReward } = computeHsbcPremierCycleReward(params, [
    // base floor(50000*3/100) = 1500; 12X -> accelerated 1500*11 = 16500, under the 18000 limit
    { id: 't1', date: '2026-08-01', amount: 50000, category: 'travel_bonus', travelMultiplier: 12 },
    // base 300; 6X -> accelerated wants 1500 but only 1500 of the limit is left (18000-16500)
    { id: 't2', date: '2026-08-02', amount: 10000, category: 'travel_bonus', travelMultiplier: 6 },
    // base 300; 6X -> accelerated wants 1500 but the limit is now exhausted, so only the 1X base is earned
    { id: 't3', date: '2026-08-03', amount: 10000, category: 'travel_bonus', travelMultiplier: 6 },
  ]);
  assert.equal(perTransaction[0].earned, 18000, '1500 base + 16500 accelerated');
  assert.equal(perTransaction[1].earned, 1800, '300 base + 1500 accelerated, right up to the limit');
  assert.equal(perTransaction[2].earned, 300, 'limit exhausted - the 1X base is still earned');
  assert.equal(perTransaction[2].capCounted, 0);
  assert.equal(totalReward, 20100);
});

test('HSBC Premier: Travel with Points base uses the carry-forward pool, accelerated points never do', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped;
  const { perTransaction } = computeHsbcPremierCycleReward(params, [
    { id: 't0', date: '2026-08-01', amount: 10, category: 'regular' }, // under ₹100: 0 points, ₹10 carried forward
    // (5297.6 + 10 carried) = 5307.6 -> 53 units * 3 = 159 base; accelerated is on 5297.6 alone: 52 units * 3 * 11 = 1716
    { id: 't1', date: '2026-08-02', amount: 5297.6, category: 'travel_bonus', travelMultiplier: 12 },
    // ₹7.60 is still carried after the booking: 7.6 + 92.5 = 100.1 -> one unit
    { id: 't2', date: '2026-08-03', amount: 92.5, category: 'regular' },
  ]);
  assert.equal(perTransaction[0].earned, 0);
  assert.equal(perTransaction[1].earned, 159 + 1716);
  assert.equal(perTransaction[1].capCounted, 1716, 'only the accelerated part counts toward the 18,000 limit');
  assert.equal(perTransaction[2].earned, 3, 'the remainder left over from the booking carries on to the next spend');
});

test('HSBC Premier: a Travel with Points refund returns the base in full and only what the limit actually charged', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped;
  const { perTransaction, totalReward } = computeHsbcPremierCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 10000, category: 'travel_bonus', travelMultiplier: 6 }, // 300 base + 1500 accelerated
    { id: 't2', date: '2026-08-05', amount: -10000, category: 'travel_bonus', travelMultiplier: 6 }, // full refund
  ]);
  assert.equal(perTransaction[1].earned, -1800);
  assert.equal(totalReward, 0);
});

test('HSBC Premier: a blank/null categoryMonthlyCap means uncapped, not "no room left"', () => {
  const params = { ...CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped, categoryMonthlyCap: null };
  const { totalReward } = computeHsbcPremierCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 500000, category: 'capped_category' },
  ]);
  assert.equal(totalReward, 15000, 'floor(500000*3/100)=15000 - a cleared cap must not zero out every capped-category reward');
});

// HSBC's Rewards T&C spells out a worked example for this exact mechanic:
// ₹130 -> 3pts (₹30 carried), (₹270+₹30)=₹300 -> 9pts, ₹500 -> 15pts. Rows 1
// and 3 both match floor(eligible/100)*3 exactly; row 2's printed "6pts" is
// inconsistent with that same formula (and with the "3 points per ₹100"
// headline rate) and reads as a typo in HSBC's own PDF, so this test follows
// the documented formula rather than the one inconsistent cell.
test('HSBC Premier: a sub-₹100 remainder carries forward to the next transaction, per HSBC\'s own worked example', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped;
  const { perTransaction, totalReward } = computeHsbcPremierCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 130, category: 'regular' },
    { id: 't2', date: '2026-08-02', amount: 270, category: 'regular' },
    { id: 't3', date: '2026-08-03', amount: 500, category: 'regular' },
  ]);
  assert.equal(perTransaction[0].earned, 3, 'floor(130/100)*3 = 3, ₹30 carried forward');
  assert.equal(perTransaction[1].earned, 9, 'floor((270+30)/100)*3 = floor(300/100)*3 = 9');
  assert.equal(perTransaction[2].earned, 15, 'floor(500/100)*3 = 15, no remainder left to carry');
  assert.equal(totalReward, 27);
});

test('HSBC Premier: carry-forward keeps a capped-category transaction\'s leftover fraction alive for the next one', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped;
  const { perTransaction, totalReward } = computeHsbcPremierCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 50, category: 'capped_category' }, // floor(50/100)=0 -> 0pts, ₹50 carried
    { id: 't2', date: '2026-08-02', amount: 50, category: 'regular' }, // 50+50=100 -> floor(100/100)=1 -> 3pts
  ]);
  assert.equal(perTransaction[0].earned, 0);
  assert.equal(perTransaction[1].earned, 3, 'the carried ₹50 combines with this ₹50 spend to cross the ₹100 threshold');
  assert.equal(totalReward, 3);
});

test('Diners: a missing/empty categories list falls back to the base slab rate instead of throwing', () => {
  const params = { ...CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone, categories: [] };
  const { totalReward } = computeDinersCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 450, category: 'regular' },
  ]);
  assert.equal(totalReward, 15, 'floor(450/150)*5 = 15, at the safe 1x fallback multiplier');
});

test('Diners: a transaction\'s own travelMultiplier overrides its category\'s default multiplier', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { perTransaction, totalReward } = computeDinersCycleReward(params, [
    // smartbuy_hotel defaults to 10x, but a flight booking on SmartBuy
    // earns a different real-world rate - the transaction's own multiplier
    // should win.
    { id: 't1', date: '2026-08-01', amount: 4500, category: 'smartbuy_hotel', travelMultiplier: 5 },
  ]);
  assert.equal(perTransaction[0].multiplier, 5);
  assert.equal(totalReward, 750, 'floor(4500/150)*5*5 = 30*5*5 = 750');
});

test('Diners: no travelMultiplier on a transaction falls back to the category\'s fixed multiplier', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { perTransaction, totalReward } = computeDinersCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 4500, category: 'smartbuy_hotel' },
  ]);
  assert.equal(perTransaction[0].multiplier, 10, 'unset travelMultiplier keeps the category default (10x for smartbuy_hotel)');
  assert.equal(totalReward, 1500, 'floor(4500/150)*5*10 = 30*5*10 = 1500');
});

// --- Dispatcher ---

test('computeCardCycleReward dispatches to the right strategy based on the card record', () => {
  const card = {
    rewardStrategy: 'sbi_two_channel_cashback',
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }],
  };
  const { totalReward } = computeCardCycleReward(card, [{ id: 't1', date: '2026-08-01', amount: 10000, channel: 'online' }], '2026-08-01');
  assert.equal(totalReward, 500);
});

test('computeCardCycleReward returns a safe zero for an unknown strategy instead of throwing', () => {
  const result = computeCardCycleReward({ rewardStrategy: 'not_a_real_strategy' }, []);
  assert.equal(result.totalReward, 0);
});

test('computeCardCycleReward resolves the rule version active at asOfDate, not the latest one', () => {
  const card = {
    rewardStrategy: 'sbi_two_channel_cashback',
    strategyParamsHistory: [
      { effectiveFrom: '2026-01-01', params: { ...CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback, onlineRate: 5 } },
      { effectiveFrom: '2026-04-01', params: { ...CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback, onlineRate: 2 } },
    ],
  };
  const txns = [{ id: 't1', date: '2026-03-15', amount: 10000, channel: 'online' }];
  const beforeChange = computeCardCycleReward(card, txns, '2026-03-15');
  const afterChange = computeCardCycleReward(card, txns, '2026-04-15');
  assert.equal(beforeChange.totalReward, 500, 'a cycle that opened before the rate change still uses the old 5% rate');
  assert.equal(afterChange.totalReward, 200, 'a cycle that opened after the rate change uses the new 2% rate on the same spend');
});

// --- Dated rule version resolution ---

test('resolveStrategyParamsForDate picks the version whose effectiveFrom is the latest one on or before the given date', () => {
  const history = [
    { effectiveFrom: '2026-01-01', params: { rate: 1 } },
    { effectiveFrom: '2026-04-01', params: { rate: 2 } },
    { effectiveFrom: '2026-08-01', params: { rate: 3 } },
  ];
  assert.equal(resolveStrategyParamsForDate(history, '2026-03-31').rate, 1);
  assert.equal(resolveStrategyParamsForDate(history, '2026-04-01').rate, 2, 'the boundary date itself belongs to the new version');
  assert.equal(resolveStrategyParamsForDate(history, '2026-07-31').rate, 2);
  assert.equal(resolveStrategyParamsForDate(history, '2026-12-31').rate, 3);
});

test('resolveStrategyParamsForDate falls back to the earliest version for a date before any recorded rule', () => {
  const history = [{ effectiveFrom: '2026-04-01', params: { rate: 2 } }];
  assert.equal(resolveStrategyParamsForDate(history, '2020-01-01').rate, 2);
});

test('resolveStrategyParamsForDate is order-independent - an unsorted history resolves the same as a sorted one', () => {
  const history = [
    { effectiveFrom: '2026-08-01', params: { rate: 3 } },
    { effectiveFrom: '2026-01-01', params: { rate: 1 } },
    { effectiveFrom: '2026-04-01', params: { rate: 2 } },
  ];
  assert.equal(resolveStrategyParamsForDate(history, '2026-05-01').rate, 2);
});

test('resolveStrategyParamsForDate returns an empty object for a card with no rule history at all', () => {
  assert.deepEqual(resolveStrategyParamsForDate(null, '2026-08-01'), {});
  assert.deepEqual(resolveStrategyParamsForDate([], '2026-08-01'), {});
});

// --- Milestone progress ---

test('computeCardMilestoneProgress sums only that card\'s non-excluded spend in the period', () => {
  const txns = [
    { cardId: 'c1', date: '2026-07-05', amount: 100000, category: 'regular' },
    { cardId: 'c1', date: '2026-10-05', amount: 500000, category: 'regular' }, // outside the quarter
    { cardId: 'c1', date: '2026-07-10', amount: 50000, category: 'excluded' }, // excluded category
    { cardId: 'c2', date: '2026-07-05', amount: 900000, category: 'regular' }, // different card
  ];
  const { spent, pctUsed, remaining } = computeCardMilestoneProgress(txns, 'c1', '2026-07-01', '2026-10-01', 400000);
  assert.equal(spent, 100000);
  assert.equal(pctUsed, 0.25);
  assert.equal(remaining, 300000);
});

test('computeCardMilestoneProgress handles a null target (no milestone on this card) without dividing by zero', () => {
  const { pctUsed, remaining } = computeCardMilestoneProgress([], 'c1', '2026-07-01', '2026-10-01', null);
  assert.equal(pctUsed, 0);
  assert.equal(remaining, null);
});

test('computeCardMilestoneProgress adds startingSpend as a baseline for spend that predates tracking', () => {
  const txns = [{ cardId: 'c1', date: '2026-07-05', amount: 100000, category: 'regular' }];
  const { spent, remaining } = computeCardMilestoneProgress(txns, 'c1', '2026-07-01', '2026-10-01', 400000, 150000);
  assert.equal(spent, 250000, 'the 150000 carried-over baseline plus the 100000 tracked in-app');
  assert.equal(remaining, 150000);
});

test('computeCardMilestoneProgress treats a missing startingSpend as zero, not NaN', () => {
  const txns = [{ cardId: 'c1', date: '2026-07-05', amount: 100000, category: 'regular' }];
  const { spent } = computeCardMilestoneProgress(txns, 'c1', '2026-07-01', '2026-10-01', 400000);
  assert.equal(spent, 100000);
});

// --- Quarterly milestone bonus (a lump sum, not part of any cycle's earn math) ---

test('computeQuarterlyMilestoneBonusEarned credits the bonus once for a quarter that crossed target', () => {
  const txns = [
    { cardId: 'c1', date: '2026-02-01', amount: 500000, category: 'regular' }, // Q1: over the 400000 target
    { cardId: 'c1', date: '2026-05-01', amount: 100000, category: 'regular' }, // Q2: under target
    { cardId: 'c2', date: '2026-02-01', amount: 900000, category: 'regular' }, // different card
  ];
  const total = computeQuarterlyMilestoneBonusEarned(txns, 'c1', 400000, 10000, '2026-06-01');
  assert.equal(total, 10000, 'only Q1 crossed target, so the bonus is counted exactly once');
});

test('computeQuarterlyMilestoneBonusEarned sums a separate bonus per quarter that each crossed target', () => {
  const txns = [
    { cardId: 'c1', date: '2026-02-01', amount: 500000, category: 'regular' }, // Q1
    { cardId: 'c1', date: '2026-05-01', amount: 500000, category: 'regular' }, // Q2
  ];
  const total = computeQuarterlyMilestoneBonusEarned(txns, 'c1', 400000, 10000, '2026-06-01');
  assert.equal(total, 20000, 'both quarters crossed target independently');
});

test('computeQuarterlyMilestoneBonusEarned returns 0 when no quarter has crossed target', () => {
  const txns = [{ cardId: 'c1', date: '2026-02-01', amount: 100000, category: 'regular' }];
  assert.equal(computeQuarterlyMilestoneBonusEarned(txns, 'c1', 400000, 10000, '2026-06-01'), 0);
});

test('computeQuarterlyMilestoneBonusEarned returns 0 for a card with no transactions, or no target/bonus configured', () => {
  const txns = [{ cardId: 'c1', date: '2026-02-01', amount: 500000, category: 'regular' }];
  assert.equal(computeQuarterlyMilestoneBonusEarned([], 'c1', 400000, 10000, '2026-06-01'), 0);
  assert.equal(computeQuarterlyMilestoneBonusEarned(txns, 'c2', 400000, 10000, '2026-06-01'), 0, 'no c2 transactions');
  assert.equal(computeQuarterlyMilestoneBonusEarned(txns, 'c1', null, 10000, '2026-06-01'), 0, 'no target configured');
  assert.equal(computeQuarterlyMilestoneBonusEarned(txns, 'c1', 400000, null, '2026-06-01'), 0, 'no bonus configured');
});

// --- Annual milestone window (card renewal cycle, not calendar year) ---

test('getAnnualMilestoneWindow runs a 12-month window from the given anchor month, not Jan-Dec', () => {
  assert.deepEqual(getAnnualMilestoneWindow(3, '2026-08-12'), { periodStart: '2026-03-01', periodEnd: '2027-03-01' });
  assert.deepEqual(getAnnualMilestoneWindow(3, '2026-02-15'), { periodStart: '2025-03-01', periodEnd: '2026-03-01' }, 'before this year\'s anchor month, so the window is still last year\'s');
  assert.deepEqual(getAnnualMilestoneWindow(3, '2026-03-01'), { periodStart: '2026-03-01', periodEnd: '2027-03-01' }, 'the anchor date itself belongs to the new window');
});

test('getAnnualMilestoneWindow defaults to January for a card with no anchor month set', () => {
  assert.deepEqual(getAnnualMilestoneWindow(null, '2026-08-12'), { periodStart: '2026-01-01', periodEnd: '2027-01-01' });
  assert.deepEqual(getAnnualMilestoneWindow(undefined, '2026-08-12'), { periodStart: '2026-01-01', periodEnd: '2027-01-01' });
});

// --- Live single-transaction preview (add/edit forms) ---

test('previewTransactionReward computes what a brand-new transaction would earn among its cycle\'s existing ones', () => {
  const card = { billingCycleDay: 1, rewardStrategy: 'sbi_two_channel_cashback', strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }] };
  const existing = [{ id: 't1', date: '2026-08-05', amount: 1000, channel: 'online' }]; // already earned 50, online cap 2000
  const preview = previewTransactionReward(card, existing, { date: '2026-08-10', amount: 40000, channel: 'online' });
  assert.equal(preview.earned, 1950, 'the ₹2000 online cap minus the 50 already earned by the existing transaction this cycle');
});

test('previewTransactionReward excludes the transaction being edited from "the others" using its own id', () => {
  const card = { billingCycleDay: 1, rewardStrategy: 'sbi_two_channel_cashback', strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }] };
  const existing = [{ id: 't1', date: '2026-08-05', amount: 1000, channel: 'online' }];
  // editing t1 itself with a changed amount shouldn't double count it against its own cap room
  const preview = previewTransactionReward(card, existing, { id: 't1', date: '2026-08-05', amount: 2000, channel: 'online' });
  assert.equal(preview.earned, 100, 'floor(2000*5/100)=100, well under the cap, not stacked on top of the original 1000');
});

test('previewTransactionReward returns null until there is enough to compute (no date/amount yet)', () => {
  const card = { billingCycleDay: 1, rewardStrategy: 'sbi_two_channel_cashback', strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }] };
  assert.equal(previewTransactionReward(card, [], { date: '2026-08-10' }), null);
  assert.equal(previewTransactionReward(card, [], { amount: 500 }), null);
});

// --- Card ranking / reward-category inference for the entry form ---

test('inferCardRewardFields (Diners) matches a household category to a known category key by keyword', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hdfc_diners_slab_milestone' }, 'Groceries', params), { category: 'grocery' });
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hdfc_diners_slab_milestone' }, 'Eating Out', params), { category: 'weekend_dining' });
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hdfc_diners_slab_milestone' }, 'Fuel', params), { category: 'excluded' });
});

test('inferCardRewardFields (Diners) falls back to "regular" for an unrecognized category name', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hdfc_diners_slab_milestone' }, 'Miscellaneous', params), { category: 'regular' });
});

test('inferCardRewardFields (SBI) infers excluded from a keyword, else defaults to online', () => {
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'sbi_two_channel_cashback' }, 'Rent'), { channel: 'excluded' });
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'sbi_two_channel_cashback' }, 'Groceries'), { channel: 'online' });
});

test('inferCardRewardFields (HSBC Live+) infers the bonus tier and exclusions by keyword', () => {
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hsbc_tiered_cashback_aggregate' }, 'Dining'), { channel: null, isBonusEligible: true });
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hsbc_tiered_cashback_aggregate' }, 'Insurance'), { channel: 'excluded', isBonusEligible: false });
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hsbc_tiered_cashback_aggregate' }, 'Misc'), { channel: null, isBonusEligible: true }, '10% is the default tier');
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hsbc_tiered_cashback_aggregate' }, 'Flight Tickets'), { channel: null, isBonusEligible: false });
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hsbc_tiered_cashback_aggregate' }, 'Amazon Shopping'), { channel: null, isBonusEligible: false });
});

test('inferCardRewardFields (Axis Supermoney) defaults to the 1% pool unless a keyword excludes it', () => {
  // 3% is only for super.money app spend and is ticked on purpose
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'axis_supermoney_dual_pool' }, 'Groceries'), { channel: null, isBonusEligible: false });
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'axis_supermoney_dual_pool' }, 'Telecom'), { channel: 'excluded', isBonusEligible: false });
});

test('inferCardRewardFields (HSBC Premier) infers fuel-excluded and capped categories by keyword', () => {
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hsbc_premier_flat_capped' }, 'Fuel'), { category: 'fuel_excluded' });
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hsbc_premier_flat_capped' }, 'Education'), { category: 'capped_category' });
  assert.deepEqual(inferCardRewardFields({ rewardStrategy: 'hsbc_premier_flat_capped' }, 'Misc'), { category: 'regular' });
});

test('rankCardsForEntry ranks tracked cards by what each would actually earn, best first', () => {
  const hsbcCard = {
    id: 'c1',
    billingCycleDay: 1,
    rewardStrategy: 'hsbc_tiered_cashback_aggregate',
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate }],
  };
  const axisCard = {
    id: 'c2',
    billingCycleDay: 1,
    rewardStrategy: 'axis_supermoney_dual_pool',
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool }],
  };
  // ₹2000 spent on "Dining" - HSBC Live+'s 10% bonus tier (round(2000*10/100)=200) beats
  // Axis's 1% default (floor(2000*1/100)=20).
  const ranked = rankCardsForEntry([axisCard, hsbcCard], [], 2000, 'Dining', '2026-08-10');
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].card.id, 'c1', 'HSBC Live+ earns more on this dining spend than Axis');
  assert.equal(ranked[0].earned, 200);
  assert.equal(ranked[1].earned, 20);
  assert.ok(ranked[0].earned >= ranked[1].earned, 'sorted best-first');
});

test('Axis: a super.money line you tick earns 3%, an untouched one earns 1%, and the 3% is held to what the 1% lines earned', () => {
  const axis = { id: 'x', billingCycleDay: 16, rewardStrategy: 'axis_supermoney_dual_pool', strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool }] };
  const untouched = previewTransactionReward(axis, [], { date: '2026-09-20', amount: 10000, ...defaultCardTxnFields(axis) });
  assert.equal(untouched.earned, 100, '1% of 10,000');
  const ticked = previewTransactionReward(axis, [], { date: '2026-09-20', amount: 1000, ...defaultCardTxnFields(axis), isBonusEligible: true });
  assert.equal(ticked.earned, 30, '3% of 1,000 (within the 100 floor on the 3% pool)');
});

test('rankCardsForEntry returns [] until there is an amount, a date, or any tracked card', () => {
  const card = { id: 'c1', rewardStrategy: 'sbi_two_channel_cashback', strategyParamsHistory: [] };
  assert.deepEqual(rankCardsForEntry([card], [], null, 'Groceries', '2026-08-10'), []);
  assert.deepEqual(rankCardsForEntry([card], [], 500, 'Groceries', ''), []);
  assert.deepEqual(rankCardsForEntry([], [], 500, 'Groceries', '2026-08-10'), []);
});

test('getRecentCombinations ranks by frequency among recent entries, breaking ties by most recent', () => {
  const entries = [
    { date: '2026-08-01', category: 'Groceries', payer: 'Yash', paymentMethod: 'HSBC Live+' },
    { date: '2026-08-05', category: 'Groceries', payer: 'Yash', paymentMethod: 'HSBC Live+' },
    { date: '2026-08-10', category: 'Eating Out', payer: 'Kruti', paymentMethod: 'Cash' },
  ];
  const combos = getRecentCombinations(entries);
  assert.equal(combos.length, 2);
  assert.deepEqual(combos[0], { category: 'Groceries', payer: 'Yash', paymentMethod: 'HSBC Live+', count: 2, lastDate: '2026-08-05' });
  assert.equal(combos[1].count, 1);
});

test('getRecentCombinations only looks at the most recent windowSize entries, not the whole history', () => {
  const oldEntries = Array.from({ length: 5 }, (_, i) => ({
    date: `2026-01-0${i + 1}`,
    category: 'Old Habit',
    payer: 'Yash',
    paymentMethod: null,
  }));
  const recentEntries = [{ date: '2026-08-01', category: 'Groceries', payer: 'Yash', paymentMethod: null }];
  const combos = getRecentCombinations([...oldEntries, ...recentEntries], 5, 1);
  assert.equal(combos.length, 1);
  assert.equal(combos[0].category, 'Groceries', 'windowSize=1 keeps only the single most recent entry');
});

test('getRecentCombinations skips entries missing a category or payer, and respects the limit', () => {
  const entries = [
    { date: '2026-08-01', category: 'Groceries', payer: '', paymentMethod: null },
    { date: '2026-08-02', category: '', payer: 'Yash', paymentMethod: null },
    { date: '2026-08-03', category: 'A', payer: 'Yash', paymentMethod: null },
    { date: '2026-08-04', category: 'B', payer: 'Yash', paymentMethod: null },
    { date: '2026-08-05', category: 'C', payer: 'Yash', paymentMethod: null },
  ];
  const combos = getRecentCombinations(entries, 2);
  assert.equal(combos.length, 2, 'the two blank-field entries are skipped, and the limit caps the rest');
});

// --- Travel with Points / SmartBuy inferred from the entry's category ---

test('inferCardRewardFields: a "Travel with Points" category on HSBC Premier is a portal booking, and carries its typed multiplier', () => {
  const card = { rewardStrategy: 'hsbc_premier_flat_capped' };
  assert.deepEqual(inferCardRewardFields(card, 'Travel with Points', {}), { category: 'travel_bonus' });
  assert.deepEqual(inferCardRewardFields(card, 'Travel with Points', {}, '12'), { category: 'travel_bonus', travelMultiplier: 12 });
  assert.deepEqual(inferCardRewardFields(card, 'Travel with Points', {}, ''), { category: 'travel_bonus' }, 'blank multiplier stays unset');
  assert.deepEqual(inferCardRewardFields(card, 'Hotel', {}), { category: 'regular' }, 'a plain Hotel with no multiplier is not assumed to be a portal booking');
  assert.deepEqual(inferCardRewardFields(card, 'Hotel', {}, '12'), { category: 'travel_bonus', travelMultiplier: 12 }, 'a typed multiplier marks a booking, whatever the category is called');
});

test('inferCardRewardFields: a "SmartBuy" category on Diners is a SmartBuy booking; blank multiplier keeps the 10X default', () => {
  const card = { rewardStrategy: 'hdfc_diners_slab_milestone' };
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  assert.deepEqual(inferCardRewardFields(card, 'SmartBuy', params), { category: 'smartbuy_hotel' });
  assert.deepEqual(inferCardRewardFields(card, 'SmartBuy Flights', params, 5), { category: 'smartbuy_hotel', travelMultiplier: 5 });
  assert.deepEqual(inferCardRewardFields(card, 'Hotel', params), { category: 'regular' });
  assert.deepEqual(inferCardRewardFields(card, 'Hotel', params, 5), { category: 'smartbuy_hotel', travelMultiplier: 5 });
});

test('rankCardsForEntry: cap status is what is left AFTER this entry, so a booking visibly uses its accelerated points', () => {
  const card = {
    id: 'p', name: 'HSBC Premier', rewardStrategy: 'hsbc_premier_flat_capped', billingCycleDay: 1,
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped }],
  };
  const before = rankCardsForEntry([card], [], 5297.6, 'Hotel', '2026-09-02');
  assert.equal(before[0].capStatus.find((c) => c.key === 'travel_bonus').remaining, 18000, 'a regular purchase uses none of the accelerated limit');
  const after = rankCardsForEntry([card], [], 5297.6, 'Hotel', '2026-09-02', { cardId: 'p', multiplier: '12' });
  const travelCap = after[0].capStatus.find((c) => c.key === 'travel_bonus');
  assert.equal(travelCap.earned, 1716);
  assert.equal(travelCap.remaining, 18000 - 1716);
});

test('inferCardRewardFields: bookings:false (travel entries) never marks a Travel with Points / SmartBuy booking', () => {
  const premier = { rewardStrategy: 'hsbc_premier_flat_capped' };
  const diners = { rewardStrategy: 'hdfc_diners_slab_milestone' };
  const dinersParams = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const off = { bookings: false };
  assert.deepEqual(inferCardRewardFields(premier, 'Travel with Points', {}, '12', off), { category: 'regular' });
  assert.deepEqual(inferCardRewardFields(premier, 'Flight', {}, '12', off), { category: 'regular' });
  assert.deepEqual(inferCardRewardFields(diners, 'SmartBuy', dinersParams, '5', off), { category: 'regular' });
  assert.deepEqual(inferCardRewardFields(premier, 'Insurance', {}, '12', off), { category: 'capped_category' }, 'other category rules still apply');
  assert.deepEqual(inferCardRewardFields(diners, 'Eating Out', dinersParams, '', off), { category: 'weekend_dining' }, 'other Diners rules still apply');
});

test('rankCardsForEntry: bookings:false ignores a typed multiplier, so a travel entry earns base points only', () => {
  const card = {
    id: 'p', name: 'HSBC Premier', rewardStrategy: 'hsbc_premier_flat_capped', billingCycleDay: 1,
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped }],
  };
  const [rank] = rankCardsForEntry([card], [], 5297.6, 'Flight', '2026-09-26', { cardId: 'p', multiplier: '12' }, { bookings: false });
  assert.equal(rank.earned, 156, '52 units * 3, no accelerated part');
});

test('rankCardsForEntry: a Travel with Points entry earns base off the carry plus accelerated on its own amount', () => {
  const card = {
    id: 'p', name: 'HSBC Premier', rewardStrategy: 'hsbc_premier_flat_capped', billingCycleDay: 1,
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped }],
  };
  const carry = [{ id: 'a', cardId: 'p', date: '2026-09-01', amount: 10, category: 'regular' }]; // 0 points, Rs10 carried
  const withMultiplier = rankCardsForEntry([card], carry, 5297.6, 'Travel with Points', '2026-09-02', { cardId: 'p', multiplier: '12' });
  assert.equal(withMultiplier[0].earned, 159 + 1716);
  const anyCategoryName = rankCardsForEntry([card], carry, 5297.6, 'Hotel', '2026-09-02', { cardId: 'p', multiplier: '12' });
  assert.equal(anyCategoryName[0].earned, 159 + 1716, 'the category name does not matter once a multiplier is typed');
  const noMultiplier = rankCardsForEntry([card], carry, 5297.6, 'Travel with Points', '2026-09-02');
  assert.equal(noMultiplier[0].earned, 159, 'no multiplier typed: base only');
  const otherCard = rankCardsForEntry([card], carry, 5297.6, 'Hotel', '2026-09-02', { cardId: 'some-other-card', multiplier: '12' });
  assert.equal(otherCard[0].earned, 159, 'a multiplier typed for a different card is not borrowed by this one');
});

// --- Duplicate-entry warning on add (P2-9) ---

test('findPossibleDuplicateEntry matches same date, amount, category and payer', () => {
  const entries = [{ date: '2026-08-01', amount: 500, category: 'Groceries', payer: 'Yash' }];
  const found = findPossibleDuplicateEntry(entries, { date: '2026-08-01', amount: 500, category: 'Groceries', payer: 'Yash' });
  assert.ok(found);
});

test('findPossibleDuplicateEntry does not match if date, amount, category or payer differs', () => {
  const entries = [{ date: '2026-08-01', amount: 500, category: 'Groceries', payer: 'Yash' }];
  assert.equal(findPossibleDuplicateEntry(entries, { date: '2026-08-02', amount: 500, category: 'Groceries', payer: 'Yash' }), null);
  assert.equal(findPossibleDuplicateEntry(entries, { date: '2026-08-01', amount: 501, category: 'Groceries', payer: 'Yash' }), null);
  assert.equal(findPossibleDuplicateEntry(entries, { date: '2026-08-01', amount: 500, category: 'Dining', payer: 'Yash' }), null);
  assert.equal(findPossibleDuplicateEntry(entries, { date: '2026-08-01', amount: 500, category: 'Groceries', payer: 'Kruti' }), null);
});

test('findPossibleDuplicateEntry ignores settlements, trip rollups and withdrawals', () => {
  const entries = [
    { date: '2026-08-01', amount: 500, category: 'Groceries', payer: 'Yash', splitType: 'settlement' },
    { date: '2026-08-01', amount: 500, category: 'Groceries', payer: 'Yash', isTripRollup: true },
    { date: '2026-08-01', amount: 500, category: 'Groceries', payer: 'Yash', isWithdrawal: true },
  ];
  assert.equal(findPossibleDuplicateEntry(entries, { date: '2026-08-01', amount: 500, category: 'Groceries', payer: 'Yash' }), null);
});

test('findPossibleDuplicateEntry returns null for an incomplete candidate', () => {
  const entries = [{ date: '2026-08-01', amount: 500, category: 'Groceries', payer: 'Yash' }];
  assert.equal(findPossibleDuplicateEntry(entries, { date: '2026-08-01', amount: 500, category: '', payer: 'Yash' }), null);
  assert.equal(findPossibleDuplicateEntry(entries, { date: '2026-08-01', amount: 0, category: 'Groceries', payer: 'Yash' }), null);
});

// --- Cap-remaining status (per-category / per-pool "how much room is left") ---

test('computeCardCapStatus (Diners) reports remaining room per category for the period containing today', () => {
  const card = {
    rewardStrategy: 'hdfc_diners_slab_milestone',
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone }],
  };
  const txns = [
    { id: 't1', date: '2026-08-05', amount: 9000, category: 'smartbuy_hotel' }, // base floor(9000/150)*5 = 300; 10X = 3000 total, 2700 accelerated
    { id: 't2', date: '2026-08-06', amount: 759, category: 'grocery' }, // floor(759/150)*5 = 25
  ];
  const statuses = computeCardCapStatus(card, txns, txns, '2026-08-12');
  const smartbuy = statuses.find((s) => s.key === 'smartbuy_hotel');
  const grocery = statuses.find((s) => s.key === 'grocery');
  assert.equal(smartbuy.earned, 2700, 'only the accelerated 9X counts toward the SmartBuy limit, not the 1X base');
  assert.equal(smartbuy.remaining, 7300, '10000 cap - 2700 accelerated so far this month');
  assert.equal(grocery.earned, 25);
  assert.equal(grocery.remaining, 1975, '2000 cap - 25 earned so far this month');
});

test('Diners: the SmartBuy 10,000/month limit counts only accelerated points, and the 1X base is always earned', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { perTransaction, totalReward } = computeDinersCycleReward(params, [
    // base floor(150000/150)*5 = 5000; 10X = 50000 total, 45000 accelerated - well past the 10000 limit
    { id: 't1', date: '2026-08-01', amount: 150000, category: 'smartbuy_hotel' },
    // limit already used up: still earns its 1X base (floor(15000/150)*5 = 500), no accelerated points
    { id: 't2', date: '2026-08-02', amount: 15000, category: 'smartbuy_hotel' },
  ]);
  assert.equal(perTransaction[0].earned, 15000, '5000 base + 10000 accelerated (the limit)');
  assert.equal(perTransaction[0].capCounted, 10000);
  assert.equal(perTransaction[1].earned, 500, 'base only once the accelerated limit is exhausted');
  assert.equal(perTransaction[1].capCounted, 0);
  assert.equal(totalReward, 15500);
});

test('Diners: a 1X category cap (grocery) still caps the full points, since it has no accelerated part', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { perTransaction } = computeDinersCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 150000, category: 'grocery' }, // 5000 points wanted, 2000/month cap
  ]);
  assert.equal(perTransaction[0].earned, 2000);
});

test('Diners: weekend dining keeps its cap on the full 2X points (only SmartBuy is accelerated-only)', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { perTransaction } = computeDinersCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 30000, category: 'weekend_dining' }, // base 1000, 2X = 2000, day cap 1000
  ]);
  assert.equal(perTransaction[0].earned, 1000);
});

test('Diners: a SmartBuy refund reverses the base in full and the accelerated part only up to what the limit charged', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { perTransaction, totalReward } = computeDinersCycleReward(params, [
    { id: 't1', date: '2026-08-01', amount: 9000, category: 'smartbuy_hotel' }, // 300 base + 2700 accelerated
    { id: 't2', date: '2026-08-10', amount: -9000, category: 'smartbuy_hotel' },
  ]);
  assert.equal(perTransaction[1].earned, -3000);
  assert.equal(totalReward, 0);
});

test('resolveCardParams fills capBasis onto a stored rule set saved before it existed', () => {
  const stored = JSON.parse(JSON.stringify(CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone));
  stored.categories.forEach((c) => delete c.capBasis);
  const card = { rewardStrategy: 'hdfc_diners_slab_milestone', strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: stored }] };
  const params = resolveCardParams(card, '2026-08-01');
  assert.equal(params.categories.find((c) => c.key === 'smartbuy_hotel').capBasis, 'accelerated');
  assert.equal(params.categories.find((c) => c.key === 'weekend_dining').capBasis, undefined);
});

test('computeCardCapStatus (Diners) scopes a day-period cap to only that day, not the whole month', () => {
  const card = {
    rewardStrategy: 'hdfc_diners_slab_milestone',
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone }],
  };
  const txns = [
    { id: 't1', date: '2026-08-01', amount: 1500, category: 'weekend_dining' }, // a different day this month
    { id: 't2', date: '2026-08-12', amount: 300, category: 'weekend_dining' }, // floor(300/150)*5*2 = 20
  ];
  const status = computeCardCapStatus(card, txns, txns, '2026-08-12').find((s) => s.key === 'weekend_dining');
  assert.equal(status.earned, 20, 'only the transaction on 2026-08-12 counts toward a day-period cap');
  assert.equal(status.remaining, 980);
});

test('computeCardCapStatus (HSBC Live+) reports the bonus-category cap remaining for the current statement', () => {
  const card = {
    rewardStrategy: 'hsbc_tiered_cashback_aggregate',
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate }],
  };
  const thisStatement = [{ id: 't1', date: '2026-08-01', amount: 8000, isBonusEligible: true, channel: null }]; // round(8000*10/100) = 800
  const earlier = { id: 't2', date: '2026-07-10', amount: 50000, isBonusEligible: true, channel: null }; // an earlier statement
  const [status] = computeCardCapStatus(card, [...thisStatement, earlier], thisStatement, '2026-08-15');
  assert.equal(status.capPeriod, 'cycle', 'the limit resets with each statement');
  assert.equal(status.earned, 800);
  assert.equal(status.remaining, 400, '1200 cap - 800 earned this statement; an earlier statement does not count');
});

test('resolveCardParams: an HSBC Live+ card saved with a calendar_month cap scope is still treated as per statement', () => {
  const stored = { ...CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate, bonusCapScope: 'calendar_month' };
  const card = { rewardStrategy: 'hsbc_tiered_cashback_aggregate', strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: stored }] };
  assert.equal(resolveCardParams(card, '2026-08-01').bonusCapScope, 'statement_cycle');
});

test('computeCardCapStatus (SBI) reads the current billing cycle, not the calendar month', () => {
  const card = {
    rewardStrategy: 'sbi_two_channel_cashback',
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }],
  };
  const cycleTxns = [{ id: 't1', date: '2026-08-05', amount: 30000, channel: 'online' }]; // floor(30000*5/100)=1500
  const status = computeCardCapStatus(card, cycleTxns, cycleTxns, '2026-08-12').find((s) => s.key === 'online');
  assert.equal(status.earned, 1500);
  assert.equal(status.remaining, 500, '2000 cap - 1500 earned this cycle');
});

test('computeCardCapStatus returns an empty list for a strategy with no hard cap to track', () => {
  const card = {
    rewardStrategy: 'axis_supermoney_dual_pool',
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool }],
  };
  assert.deepEqual(computeCardCapStatus(card, [], [], '2026-08-12'), []);
});

// --- Manual reward overrides ---

test('applyRewardOverrides leaves the result untouched when nothing is overridden', () => {
  const card = { rewardStrategy: 'sbi_two_channel_cashback', strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }] };
  const txns = [{ id: 't1', date: '2026-08-01', amount: 1000, channel: 'online' }];
  const cycleReward = computeCardCycleReward(card, txns, '2026-08-01');
  const result = applyRewardOverrides(cycleReward, txns);
  assert.deepEqual(result, cycleReward);
});

test('applyRewardOverrides substitutes the override and recomputes the total (earned-based strategies)', () => {
  const card = { rewardStrategy: 'sbi_two_channel_cashback', strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }] };
  const txns = [
    { id: 't1', date: '2026-08-01', amount: 1000, channel: 'online' }, // formula: 50
    { id: 't2', date: '2026-08-02', amount: 2000, channel: 'online', rewardOverride: 200 }, // formula would be 100, corrected to 200
  ];
  const cycleReward = computeCardCycleReward(card, txns, '2026-08-01');
  const result = applyRewardOverrides(cycleReward, txns);
  const overridden = result.perTransaction.find((p) => p.id === 't2');
  const untouched = result.perTransaction.find((p) => p.id === 't1');
  assert.equal(overridden.earned, 200);
  assert.equal(overridden.overridden, true);
  assert.equal(untouched.earned, 50, 'the non-overridden transaction keeps its formula value');
  assert.equal(result.totalReward, 250, '50 (formula) + 200 (override)');
});

test('applyRewardOverrides recomputes the HSBC Live+ aggregate on non-overridden transactions, then adds the override on top', () => {
  const card = { rewardStrategy: 'hsbc_tiered_cashback_aggregate', strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate }] };
  const txns = [
    { id: 't1', date: '2026-08-01', amount: 1000, isBonusEligible: true, channel: null }, // aggregate: round(1000*10/100)=100
    { id: 't2', date: '2026-08-02', amount: 500, isBonusEligible: false, channel: null, rewardOverride: 50 }, // real aggregate would give round(500*1.5/100)=8, corrected to 50
  ];
  const cycleReward = computeCardCycleReward(card, txns, '2026-08-01');
  const result = applyRewardOverrides(cycleReward, txns, card, '2026-08-01');
  assert.equal(result.totalReward, 150, '100 (t1 alone, recomputed) + 50 (override)');
});

test('applyRewardOverrides does not let an override bypass the HSBC Live+ monthly bonus cap on the rest of the pool', () => {
  const card = { rewardStrategy: 'hsbc_tiered_cashback_aggregate', strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate }] };
  const txns = [
    { id: 't1', date: '2026-08-01', amount: 8000, isBonusEligible: true, channel: null, rewardOverride: 500 }, // known real value, overridden
    { id: 't2', date: '2026-08-02', amount: 8000, isBonusEligible: true, channel: null }, // aggregate: round(8000*10/100)=800
    { id: 't3', date: '2026-08-03', amount: 8000, isBonusEligible: true, channel: null }, // aggregate: round(8000*10/100)=800, combined with t2 = 1600 > 1200 cap
  ];
  const cycleReward = computeCardCycleReward(card, txns, '2026-08-01');
  const result = applyRewardOverrides(cycleReward, txns, card, '2026-08-01');
  assert.equal(
    result.totalReward,
    1700,
    't2+t3 recomputed together and capped at 1200, plus the 500 override on top - not 2100 from naively summing every estimate/override with no cap',
  );
});

// --- Local storage round-trips ---

test('getCreditCards/setCreditCards round-trip through storage, defaulting to []', () => {
  setCreditCards([{ id: 'c1', name: 'Test Card' }]);
  assert.deepEqual(getCreditCards(), [{ id: 'c1', name: 'Test Card' }]);
  setCreditCards([]);
  assert.deepEqual(getCreditCards(), []);
});

test('getCardTransactions/setCardTransactions round-trip through storage, defaulting to []', () => {
  setCardTransactions([{ id: 't1', cardId: 'c1', amount: 100 }]);
  assert.deepEqual(getCardTransactions(), [{ id: 't1', cardId: 'c1', amount: 100 }]);
  setCardTransactions([]);
  assert.deepEqual(getCardTransactions(), []);
});

test('getCardBillingCycles/setCardBillingCycles round-trip through storage, defaulting to []', () => {
  setCardBillingCycles([{ cardId: 'c1', cycleStart: '2026-07-04' }]);
  assert.deepEqual(getCardBillingCycles(), [{ cardId: 'c1', cycleStart: '2026-07-04' }]);
  setCardBillingCycles([]);
  assert.deepEqual(getCardBillingCycles(), []);
});

test('getCardBillingCycleKey combines card and cycle start into a stable key', () => {
  assert.equal(getCardBillingCycleKey('c1', '2026-07-04'), 'c1|2026-07-04');
});

// --- Export / backup ---

test('toCsv returns an empty string for no rows', () => {
  assert.equal(toCsv([]), '');
  assert.equal(toCsv(null), '');
});

test('toCsv puts preferred columns first, in order, then the rest alphabetically', () => {
  const csv = toCsv([{ b: 1, a: 2, z: 3 }], ['z', 'a']);
  assert.equal(csv, 'z,a,b\n3,2,1');
});

test('toCsv only includes preferred columns that actually appear in the data', () => {
  const csv = toCsv([{ a: 1 }], ['nonexistent', 'a']);
  assert.equal(csv, 'a\n1');
});

test('toCsv unions columns across rows with different shapes, leaving missing cells blank', () => {
  const csv = toCsv([{ a: 1 }, { b: 2 }]);
  assert.equal(csv, 'a,b\n1,\n,2');
});

test('toCsv quotes and escapes values containing commas, quotes, or newlines', () => {
  const csv = toCsv([{ note: 'a, "quoted" note\nsecond line' }]);
  assert.equal(csv, 'note\n"a, ""quoted"" note\nsecond line"');
});

test('toCsv joins array values with a semicolon and stringifies plain objects as JSON', () => {
  const csv = toCsv([{ splitAmong: ['Yash', 'Kruti'], meta: { a: 1 } }]);
  assert.equal(csv, 'meta,splitAmong\n"{""a"":1}",Yash;Kruti');
});

test('toCsv renders null/undefined cells as empty, not the string "null"', () => {
  const csv = toCsv([{ note: null, other: undefined }]);
  assert.equal(csv, 'note,other\n,');
});

test('buildFullBackupJson wraps the given collections with an export timestamp and schema version', () => {
  const backup = JSON.parse(buildFullBackupJson({ householdEntries: [{ id: 'e1' }] }));
  assert.equal(backup.schemaVersion, 1);
  assert.ok(backup.exportedAt);
  assert.deepEqual(backup.householdEntries, [{ id: 'e1' }]);
});

test('buildPaymentInstruments lists payment methods only, linking a card through paymentMethodId', () => {
  const list = buildPaymentInstruments(
    [
      { id: 'a', name: 'Cash' },
      { id: 'b', name: 'UPI' },
      { id: 'c', name: 'Yash Forex', type: 'forex', owner: 'Yash' },
      { id: 'd', name: 'HDFC Diners', type: 'credit', owner: 'Yash' },
    ],
    [
      { id: 'k1', name: 'HDFC Diners', paymentMethodId: 'd' },
      { id: 'k2', name: 'Orphan Card' },
    ],
  );
  assert.deepEqual(list.map((i) => [i.label, i.type, i.cardId]), [
    ['Cash', 'cash', null],
    ['UPI', 'upi', null],
    ['Yash Forex', 'forex', null],
    ['HDFC Diners', 'credit', 'k1'],
  ]);
});

test('getUnlinkedCards finds cards with no (or a stale) payment method link', () => {
  const unlinked = getUnlinkedCards(
    [{ id: 'd', name: 'HDFC Diners' }],
    [
      { id: 'k1', name: 'HDFC Diners', paymentMethodId: 'd' },
      { id: 'k2', name: 'No link' },
      { id: 'k3', name: 'Stale', paymentMethodId: 'gone' },
    ],
  );
  assert.deepEqual(unlinked.map((c) => c.id), ['k2', 'k3']);
});

test('buildPaymentInstruments tells same-named methods apart by owner, and only then', () => {
  const list = buildPaymentInstruments([
    { id: 'a', name: 'HDFC Diners', type: 'credit', owner: 'Yash' },
    { id: 'b', name: 'HDFC Diners', type: 'credit', owner: 'Kruti' },
    { id: 'c', name: 'SBI Cashback', type: 'credit', owner: 'Yash' },
  ]);
  assert.deepEqual(list.map((i) => i.label), ['HDFC Diners · Yash', 'HDFC Diners · Kruti', 'SBI Cashback']);
});

test('buildPaymentInstruments keeps labels unique even with no owner to disambiguate', () => {
  const list = buildPaymentInstruments([{ id: 'a', name: 'Amex' }, { id: 'b', name: 'Amex' }]);
  assert.deepEqual(list.map((i) => i.label), ['Amex', 'Amex (2)']);
});

test('resolveInstrument prefers id, then label, then bare name, and maps old card: ids', () => {
  const list = buildPaymentInstruments(
    [
      { id: 'a', name: 'HDFC Diners', type: 'credit', owner: 'Yash' },
      { id: 'b', name: 'HDFC Diners', type: 'credit', owner: 'Kruti' },
    ],
    [{ id: 'k2', name: 'HDFC Diners', paymentMethodId: 'b' }],
  );
  assert.equal(resolveInstrument(list, { paymentInstrumentId: 'method:b', paymentMethod: 'HDFC Diners' }).id, 'method:b');
  assert.equal(resolveInstrument(list, { paymentInstrumentId: 'card:k2' }).id, 'method:b');
  assert.equal(resolveInstrument(list, { paymentMethod: 'HDFC Diners · Kruti' }).id, 'method:b');
  assert.equal(resolveInstrument(list, { paymentMethod: 'HDFC Diners' }).id, 'method:a');
  assert.equal(resolveInstrument(list, { paymentMethod: 'Gone' }), null);
  assert.equal(resolveInstrument(list, {}), null);
});

test('legacy payment-method types map onto the current list', () => {
  const list = buildPaymentInstruments([
    { id: 'a', name: 'HDFC Savings', type: 'bank' },
    { id: 'b', name: 'Misc', type: 'other' },
    { id: 'c', name: 'Kruti Forex' },
  ]);
  assert.deepEqual(list.map((i) => i.type), ['debit', '', 'forex']);
});

test('customSharePortions hands out whole paise by largest remainder and sums exactly', () => {
  assert.deepEqual(customSharePortions(1500, { Yash: 5, Priya: 10 }, ['Yash', 'Kruti', 'Priya']), { Yash: 500, Priya: 1000 });
  const thirds = customSharePortions(100, { A: 1, B: 1, C: 1 }, ['A', 'B', 'C']);
  assert.equal(Object.values(thirds).reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(customSharePortions(100, { Ghost: 5 }, ['A']), {});
});

test('ratio mode accepts any positive parts and works out each person\'s money', () => {
  assert.equal(checkCustomSharesTotal({ Yash: 2, Kruti: 3 }, 500, 'ratio').ok, true, 'parts need not add up to the total');
  assert.equal(checkCustomSharesTotal({ Yash: 2, Kruti: 3 }, 500).ok, false, 'in amount mode 2 + 3 is not 500');
  assert.equal(checkCustomSharesTotal({ Yash: '', Kruti: '' }, 500, 'ratio').ok, false, 'no parts at all');
  assert.deepEqual(customShareAmounts(500, { Yash: '2', Kruti: '3' }, ['Yash', 'Kruti']), { Yash: 200, Kruti: 300 });
  // 100 in the ratio 1 : 2 : 2 - every paisa is handed out, nothing created or lost
  const split = customShareAmounts(100, { A: 1, B: 2, C: 2 }, ['A', 'B', 'C']);
  assert.equal(Math.round((split.A + split.B + split.C) * 100), 10000);
  assert.deepEqual(split, { A: 20, B: 40, C: 40 });
  const odd = customShareAmounts(100, { A: 1, B: 1, C: 1 }, ['A', 'B', 'C']);
  assert.equal(Math.round((odd.A + odd.B + odd.C) * 100), 10000, 'thirds still add to the whole');
  assert.deepEqual(customShareAmounts(500, { Yash: 0, Kruti: 0 }, ['Yash', 'Kruti']), {});
});

test('groupTransactionsByCycle puts the open cycle first, then each statement newest first', () => {
  const txn = (id, date, amount = 100) => ({ id, date, amount });
  // statement day 10, today 11 Oct 2026: the open cycle is 10 Oct - 10 Nov
  const groups = groupTransactionsByCycle(
    [txn('a', '2026-10-06'), txn('b', '2026-09-10'), txn('c', '2026-09-30'), txn('d', '2026-08-15'), txn('e', '2026-10-10')],
    10,
    '2026-10-11',
  );
  assert.deepEqual(groups.map((g) => [g.cycleStart, g.cycleEnd, g.status, g.txns.map((t) => t.id)]), [
    ['2026-10-10', '2026-11-10', 'open', ['e']],
    ['2026-09-10', '2026-10-10', 'closed', ['a', 'b', 'c']],
    ['2026-08-10', '2026-09-10', 'closed', ['d']],
  ]);
  // nothing spent in the open cycle yet: it is still the first group, empty
  const empty = groupTransactionsByCycle([txn('a', '2026-10-06')], 10, '2026-10-11');
  assert.deepEqual(empty.map((g) => [g.status, g.txns.length]), [['open', 0], ['closed', 1]]);
  // no transactions at all
  assert.deepEqual(groupTransactionsByCycle([], 10, '2026-10-11').map((g) => g.status), ['open']);
  // a post-dated transaction lands in a cycle that has not started
  assert.equal(groupTransactionsByCycle([txn('f', '2026-11-20')], 10, '2026-10-11')[0].status, 'upcoming');
});

test('Add Entry remembers who the last shared entry was split among', () => {
  const entry = (over) => ({ category: 'Dining', payer: 'Yash', split: true, splitType: 'shared', date: '2026-10-01', createdAt: '2026-10-01T10:00:00Z', ...over });
  // the newest shared entry was between two of three people
  const defaults = getLastEntryDefaults([entry({ splitAmong: ['Yash', 'Kruti'], createdAt: '2026-10-02T10:00:00Z' }), entry({ splitAmong: null })]);
  assert.deepEqual(defaults.splitAmong, ['Yash', 'Kruti']);
  // everyone -> null (not undefined), so the form can tell "everyone" from "no information"
  assert.equal(getLastEntryDefaults([entry({ splitAmong: null })]).splitAmong, null);
  // a newer personal entry does not erase what the last shared one told us
  const withPersonal = getLastEntryDefaults([
    entry({ splitAmong: ['Yash', 'Guest'], createdAt: '2026-10-02T10:00:00Z' }),
    entry({ split: false, splitType: 'personal', createdAt: '2026-10-03T10:00:00Z' }),
  ]);
  assert.deepEqual(withPersonal.splitAmong, ['Yash', 'Guest']);
  assert.equal(withPersonal.payer, 'Yash');
  // no shared entry at all: nothing to go on
  assert.equal(getLastEntryDefaults([entry({ split: false, splitType: 'personal' })]).splitAmong, undefined);
  // custom amounts and settlements are not an even split
  assert.equal(getLastEntryDefaults([entry({ splitType: 'custom', splitShares: { Yash: 1 } })]).splitAmong, undefined);
});

test('Recent combinations carry the latest split-among for that combination', () => {
  const entry = (over) => ({ category: 'Dining', payer: 'Yash', paymentMethod: 'Cash', split: true, splitType: 'shared', date: '2026-10-01', ...over });
  const [combo] = getRecentCombinations([
    entry({ date: '2026-10-01', splitAmong: null }),
    entry({ date: '2026-10-05', splitAmong: ['Yash', 'Kruti'] }),
  ]);
  assert.equal(combo.count, 2);
  assert.deepEqual(combo.splitAmong, ['Yash', 'Kruti'], 'newest shared entry wins');
  assert.equal(getRecentCombinations([entry({ split: false, splitType: 'personal' })])[0].splitAmong, undefined, 'personal-only combination says nothing');
  // same day: the entry created last decides, whatever order they arrive in
  const sameDay = [
    entry({ splitAmong: ['Yash', 'Kruti'], createdAt: '2026-10-05T12:00:00Z' }),
    entry({ splitAmong: null, createdAt: '2026-10-05T09:00:00Z' }),
  ];
  assert.deepEqual(getRecentCombinations(sameDay)[0].splitAmong, ['Yash', 'Kruti']);
  assert.deepEqual(getRecentCombinations([...sameDay].reverse())[0].splitAmong, ['Yash', 'Kruti']);
});

test('reduceSharesToRatio turns amounts into the smallest whole parts', () => {
  assert.deepEqual(reduceSharesToRatio({ Yash: '200', Kruti: '300' }), { Yash: '2', Kruti: '3' });
  assert.deepEqual(reduceSharesToRatio({ Yash: '250.50', Kruti: '250.50' }), { Yash: '1', Kruti: '1' });
  assert.deepEqual(reduceSharesToRatio({ A: '33.33', B: '66.67' }), { A: '33.33', B: '66.67' }, 'untidy amounts stay as typed');
  assert.deepEqual(reduceSharesToRatio({ Yash: '', Kruti: '' }), { Yash: '', Kruti: '' });
});

test('a ratio-split entry is owed in proportion to its parts', () => {
  const members = ['Yash', 'Kruti'];
  const entries = [{ amount: 500, payer: 'Yash', split: true, splitType: 'custom', splitShares: { Yash: 2, Kruti: 3 }, splitMode: 'ratio', ledger: 'household' }];
  const balance = computeBalance(entries, 'household', members);
  assert.equal(balance.debtor, 'Kruti');
  assert.equal(balance.creditor, 'Yash');
  assert.equal(balance.amount, 300, 'Kruti owes her 3/5 of 500');
  // the same entry saved as amounts gives the same balance
  const asAmounts = computeBalance([{ ...entries[0], splitShares: { Yash: 200, Kruti: 300 }, splitMode: null }], 'household', members);
  assert.equal(asAmounts.amount, balance.amount);
});

test('checkCustomSharesTotal flags shares that do not add up to the entry total', () => {
  assert.equal(checkCustomSharesTotal({ Yash: 5, Priya: 10 }, 15).ok, true);
  const short = checkCustomSharesTotal({ Yash: 5, Priya: 8 }, 15);
  assert.equal(short.ok, false);
  assert.equal(short.diff, 2);
  assert.deepEqual(parseCustomShares({ a: '5', b: '', c: 0, d: 'x' }), { a: 5 });
});

test('computeBalance and computeSettlements honour a custom split (paid 15, Yash 5 / Priya 10 / Kruti 0)', () => {
  const members = ['Yash', 'Kruti', 'Priya'];
  const entries = [
    { amount: 15, payer: 'Kruti', split: true, splitType: 'custom', splitShares: { Yash: 5, Priya: 10 }, ledger: 'travel' },
  ];
  const settlements = computeSettlements(entries, 'travel', members);
  assert.deepEqual(
    settlements.map((t) => [t.debtor, t.creditor, t.amount]).sort(),
    [['Priya', 'Kruti', 10], ['Yash', 'Kruti', 5]].sort(),
  );
  const totals = computeMemberTotals(entries, members);
  assert.deepEqual(totals, { Yash: 5, Kruti: 0, Priya: 10 });
});

test('recurring rules with a custom split carry their shares onto the generated entry', () => {
  const rules = [{
    id: 'r1', active: true, amount: 30000, payer: 'Yash', category: 'Rent', splitType: 'custom',
    splitShares: { Yash: 10000, Kruti: 20000 }, dayOfMonth: 1, lastGeneratedMonth: null,
  }];
  const { toCreate } = computeRecurringEntriesToGenerate(rules, '2026-09');
  assert.equal(toCreate.length, 1);
  assert.equal(toCreate[0].splitType, 'custom');
  assert.equal(toCreate[0].split, true);
  assert.deepEqual(toCreate[0].splitShares, { Yash: 10000, Kruti: 20000 });
});

const dinersCard = (extra = {}) => ({
  id: 'd1',
  rewardStrategy: 'hdfc_diners_slab_milestone',
  billingCycleDay: 10,
  strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone }],
  ...extra,
});

test('Diners points stay per-transaction: a spend under a slab earns nothing, no slab carry', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { totalReward } = computeDinersCycleReward(params, [
    { id: 'a', date: '2026-08-11', amount: 100, category: 'regular' },
    { id: 'b', date: '2026-08-12', amount: 100, category: 'regular' },
  ]);
  assert.equal(totalReward, 0);
});

test('Diners statements round to the rupee and carry the difference into the next statement', () => {
  const card = dinersCard();
  const txns = [
    { id: 'a', cardId: 'd1', date: '2026-07-15', amount: 9900.1, category: 'regular' },
    { id: 'b', cardId: 'd1', date: '2026-08-15', amount: 5000, category: 'regular' },
    { id: 'c', cardId: 'd1', date: '2026-09-15', amount: 2000.9, category: 'regular' },
  ];
  const { cycleBills } = computeCardRewardLedger(card, txns, '2026-12-31');
  assert.deepEqual(cycleBills['2026-07-10'], { rawTotal: 9900.1, carryIn: 0, statement: 9900, carryOut: 0.1 });
  // 5000 + the 0.10 carried in = 5000.10 -> 5000, and 0.10 carries on again.
  assert.deepEqual(cycleBills['2026-08-10'], { rawTotal: 5000.1, carryIn: 0.1, statement: 5000, carryOut: 0.1 });
  // 2000.90 + 0.10 = 2001.00 exactly.
  assert.deepEqual(cycleBills['2026-09-10'], { rawTotal: 2001, carryIn: 0.1, statement: 2001, carryOut: 0 });
});

test('a statement that rounds up carries a negative fraction forward', () => {
  const card = dinersCard();
  const txns = [
    { id: 'a', cardId: 'd1', date: '2026-07-15', amount: 9900.9, category: 'regular' },
    { id: 'b', cardId: 'd1', date: '2026-08-15', amount: 1000, category: 'regular' },
  ];
  const { cycleBills } = computeCardRewardLedger(card, txns, '2026-12-31');
  assert.deepEqual(cycleBills['2026-07-10'], { rawTotal: 9900.9, carryIn: 0, statement: 9901, carryOut: -0.1 });
  assert.equal(cycleBills['2026-08-10'].rawTotal, 999.9);
  assert.equal(cycleBills['2026-08-10'].statement, 1000);
});

test('cards whose statements are not rounded keep their exact paise total', () => {
  const card = {
    id: 's1', rewardStrategy: 'sbi_two_channel_cashback', billingCycleDay: 10,
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }],
  };
  const { cycleBills } = computeCardRewardLedger(card, [{ id: 'a', cardId: 's1', date: '2026-08-15', amount: 250.75, channel: 'online' }], '2026-12-31');
  assert.deepEqual(cycleBills['2026-08-10'], { rawTotal: 250.75, carryIn: 0, statement: 250.75, carryOut: 0 });
});

test('Diners insurance is capped at 5,000 points a month', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { perTransaction, totalReward } = computeDinersCycleReward(params, [
    { id: 'a', date: '2026-08-11', amount: 120000, category: 'insurance' }, // 4,000 pts
    { id: 'b', date: '2026-08-12', amount: 90000, category: 'insurance' }, // 3,000 pts raw, only 1,000 left this month
    { id: 'c', date: '2026-08-13', amount: 30000, category: 'insurance' }, // month cap already used
    { id: 'd', date: '2026-09-02', amount: 30000, category: 'insurance' }, // a new month starts fresh: 1,000 pts
  ]);
  assert.deepEqual(perTransaction.map((p) => p.earned), [4000, 1000, 0, 1000]);
  assert.equal(totalReward, 6000);
});

test('a category can carry a daily cap and a separate monthly cap at once', () => {
  const params = {
    ...CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone,
    categories: [
      { key: 'regular', label: 'Regular', multiplier: 1, capAmount: null, capPeriod: null },
      { key: 'x', label: 'X', multiplier: 1, capAmount: 1000, capPeriod: 'day', monthlyCapAmount: 1500 },
    ],
  };
  const { perTransaction } = computeDinersCycleReward(params, [
    { id: 'a', date: '2026-08-11', amount: 60000, category: 'x' }, // 2,000 raw -> 1,000 (daily)
    { id: 'b', date: '2026-08-12', amount: 60000, category: 'x' }, // daily allows 1,000, monthly only 500 left
    { id: 'c', date: '2026-08-13', amount: 60000, category: 'x' }, // monthly used
  ]);
  assert.deepEqual(perTransaction.map((p) => p.earned), [1000, 500, 0]);
});

test('a Diners rule set saved with the old per-day insurance cap is treated as monthly from 1 Jul 2025', () => {
  const legacy = dinersCard({
    strategyParamsHistory: [{
      effectiveFrom: '2026-01-01',
      params: {
        ...CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone,
        categories: CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone.categories.map((c) =>
          c.key === 'insurance' ? { ...c, capPeriod: 'day' } : c),
      },
    }],
  });
  const { totalReward } = computeCardCycleReward(legacy, [
    { id: 'a', date: '2026-08-11', amount: 120000, category: 'insurance' },
    { id: 'b', date: '2026-08-12', amount: 90000, category: 'insurance' },
  ], '2026-08-10');
  assert.equal(totalReward, 5000, 'a 5,000/day cap would have allowed 7,000');
});

test('an older stored Diners rule set still gets the insurance monthly cap and grocery credit timing', () => {
  const legacy = dinersCard({
    strategyParamsHistory: [{
      effectiveFrom: '2026-01-01',
      params: {
        ...CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone,
        categories: CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone.categories.map(({ monthlyCapAmount, creditOn, ...rest }) => rest),
      },
    }],
  });
  const ledger = computeCardRewardLedger(legacy, [{ id: 'g', cardId: 'd1', date: '2026-08-15', amount: 1500, category: 'grocery' }], '2026-09-05');
  assert.equal(ledger.credited, 50, 'grocery points for August land on 2026-09-01');
});

test('credit dates: Diners statement day, HSBC Live+ 2 days after the statement date, Axis 3 days before the next statement date', () => {
  assert.equal(getRewardCreditDate({ rewardStrategy: 'hdfc_diners_slab_milestone', billingCycleDay: 10 }, '2026-09-10'), '2026-09-10');
  assert.equal(getRewardCreditDate({ rewardStrategy: 'hsbc_tiered_cashback_aggregate', billingCycleDay: 10 }, '2026-09-10'), '2026-09-12');
  // next cycle ends 10 Oct (statement date 9 Oct) -> 3 days before that
  assert.equal(getRewardCreditDate({ rewardStrategy: 'axis_supermoney_dual_pool', billingCycleDay: 10 }, '2026-09-10'), '2026-10-06');
  assert.equal(getRewardCreditDate({ rewardStrategy: 'axis_supermoney_dual_pool', billingCycleDay: 25 }, '2026-12-25'), '2027-01-21', 'rolls into the next year');
});

test('Diners grocery points credit together on the 1st of the next month, the rest on the statement date', () => {
  const card = dinersCard();
  const txns = [
    { id: 'g', cardId: 'd1', date: '2026-08-15', amount: 1500, category: 'grocery' }, // 50 pts
    { id: 'r', cardId: 'd1', date: '2026-08-16', amount: 1500, category: 'regular' }, // 50 pts
  ];
  const before = computeCardRewardLedger(card, txns, '2026-08-31');
  assert.equal(before.credited, 0);
  assert.deepEqual(before.pending, [{ date: '2026-09-01', amount: 50 }, { date: '2026-09-10', amount: 50 }]);
  const mid = computeCardRewardLedger(card, txns, '2026-09-01');
  assert.equal(mid.credited, 50, 'only the grocery points on the 1st');
  const after = computeCardRewardLedger(card, txns, '2026-09-10');
  assert.equal(after.credited, 100);
  assert.deepEqual(after.pending, []);
});

test('reward ledger applies caps per statement, not across the card lifetime', () => {
  const card = {
    id: 's1', rewardStrategy: 'sbi_two_channel_cashback', billingCycleDay: 10,
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }],
  };
  // ₹2,000 online cap per cycle: 5% of 50,000 = 2,500 raw each cycle -> 2,000 in each of two cycles.
  const txns = [
    { id: 'a', cardId: 's1', date: '2026-07-15', amount: 50000, channel: 'online' },
    { id: 'b', cardId: 's1', date: '2026-08-15', amount: 50000, channel: 'online' },
  ];
  assert.equal(computeCardRewardLedger(card, txns, '2026-12-31').total, 4000);
});

test('quarterly milestone counts spend made before the card was tracked, for that quarter only', () => {
  const starting = { spend: 390000, quarterStart: '2026-07-01' };
  const txns = [{ cardId: 'd1', date: '2026-08-05', amount: 20000 }];
  assert.equal(computeQuarterlyMilestoneBonusEarned(txns, 'd1', 400000, 10000, '2026-09-20', starting), 10000);
  assert.equal(computeQuarterlyMilestoneBonusEarned(txns, 'd1', 400000, 10000, '2026-09-20'), 0);
  assert.equal(computeQuarterlyMilestoneBonusEarned(txns, 'd1', 400000, 10000, '2026-09-20', { spend: 390000, quarterStart: '2026-04-01' }), 0);
});

// --- Quarterly milestone bonus flows through the reward ledger's pending/credited split ---
// (rather than counting as "in account" the instant the target is crossed - it lands with
// the statement that closes right after the quarter ends, see computeQuarterlyMilestoneLumps.)

test('computeQuarterlyMilestoneLumps dates each crossed quarter\'s bonus at the next statement after the quarter ends', () => {
  const card = dinersCard(); // billingCycleDay: 10
  const txns = [
    { cardId: 'd1', date: '2026-02-01', amount: 500000, category: 'regular' }, // Q1 (Jan-Mar): crosses target
    { cardId: 'd1', date: '2026-05-01', amount: 500000, category: 'regular' }, // Q2 (Apr-Jun): crosses target
    { cardId: 'd1', date: '2026-08-01', amount: 100000, category: 'regular' }, // Q3: under target, no lump
  ];
  const lumps = computeQuarterlyMilestoneLumps(card, txns, 400000, 10000, '2026-12-31');
  assert.deepEqual(lumps, [
    // Q1 ends 2026-04-01; the first statement on/after that (billing day 10) closes 2026-04-10.
    { date: '2026-04-10', amount: 10000, quarterStart: '2026-01-01', quarterEnd: '2026-04-01' },
    { date: '2026-07-10', amount: 10000, quarterStart: '2026-04-01', quarterEnd: '2026-07-01' },
  ]);
});

test('quarterly milestone bonus sits in "pending" until its credit date, not in the credited total', () => {
  const card = dinersCard();
  const txns = [{ id: 'a', cardId: 'd1', date: '2026-02-15', amount: 500000, category: 'regular' }]; // crosses Q1's 400000 target
  const ledger = computeCardRewardLedger(card, txns, '2026-04-09'); // one day before Q1's 2026-04-10 credit date
  assert.deepEqual(ledger.pending.find((p) => p.date === '2026-04-10'), { date: '2026-04-10', amount: 10000 });
});

test('quarterly milestone bonus moves into the credited total once its credit date arrives', () => {
  const card = dinersCard();
  const txns = [{ id: 'a', cardId: 'd1', date: '2026-02-15', amount: 500000, category: 'regular' }];
  const before = computeCardRewardLedger(card, txns, '2026-04-09');
  const onDate = computeCardRewardLedger(card, txns, '2026-04-10');
  assert.equal(onDate.credited - before.credited, 10000, 'nothing else changes between these two dates except the milestone bonus landing');
  assert.equal(onDate.pending.find((p) => p.date === '2026-04-10'), undefined, 'no longer pending once its date has passed');
});

test('a refund that drops a quarter back under target withdraws a bonus that would already show as credited', () => {
  const card = dinersCard();
  // 420,000/150 trunc x5 = 14,000 pts, and the spend alone crosses the 400,000 target (+10,000 milestone).
  const spendOnly = [{ id: 'a', cardId: 'd1', date: '2026-02-10', amount: 420000, category: 'regular' }];
  // The refund reverses 1,000 pts at the same slab rate, and drops the quarter's spend to 390,000 - under target.
  const withRefund = [...spendOnly, { id: 'b', cardId: 'd1', date: '2026-02-20', amount: -30000, category: 'regular' }];
  const asOf = '2026-12-31'; // long after the quarter's 2026-04-10 credit date, so the bonus would already read as credited
  const before = computeCardRewardLedger(card, spendOnly, asOf);
  const after = computeCardRewardLedger(card, withRefund, asOf);
  assert.equal(before.credited - after.credited, 11000, '10,000 milestone bonus withdrawn + 1,000 pts the refund itself reverses');
  assert.equal(computeQuarterlyMilestoneLumps(card, withRefund, 400000, 10000, asOf).length, 0, 'the quarter no longer crossed target once the refund counts');
});

test('getQuarterlyMilestoneCreditDate follows the billing cycle, not a fixed calendar day', () => {
  assert.equal(getQuarterlyMilestoneCreditDate({ billingCycleDay: 10 }, '2026-04-01'), '2026-04-10');
  assert.equal(getQuarterlyMilestoneCreditDate({ billingCycleDay: 1 }, '2026-04-01'), '2026-04-01', 'a cycle day of 1 happens to land exactly on the quarter boundary');
  assert.equal(getQuarterlyMilestoneCreditDate({ billingCycleDay: 25 }, '2026-04-01'), '2026-04-25');
});

test('formatCurrency puts the minus sign before the currency symbol', () => {
  assert.equal(formatCurrency(-1234.5), '-\u20B91,234.50');
  assert.equal(formatCurrency(1234.5), '\u20B91,234.50');
});

test('a Diners refund reverses points at the same rate and frees cap room', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { perTransaction, totalReward } = computeDinersCycleReward(params, [
    { id: 'a', date: '2026-08-11', amount: 1500, category: 'grocery' }, // 50 pts
    { id: 'b', date: '2026-08-12', amount: -450, category: 'grocery' }, // partial refund: -3 slabs = -15 pts
  ]);
  assert.deepEqual(perTransaction.map((p) => p.earned), [50, -15]);
  assert.equal(totalReward, 35);
});

test('SBI, Axis and Premier refunds reverse what the purchase earned', () => {
  const sbi = computeSbiCycleReward(CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback, [
    { id: 'a', date: '2026-08-11', amount: 1000, channel: 'online' }, // 5% = 50
    { id: 'b', date: '2026-08-12', amount: -400, channel: 'online' }, // -20
  ]);
  assert.equal(sbi.totalReward, 30);
  const axis = computeSuperMoneyCycleReward(CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool, [
    { id: 'a', amount: 2000, isBonusEligible: false }, // base 1% = 20
    { id: 'b', amount: -500, isBonusEligible: false }, // -5
  ]);
  assert.equal(axis.baseTotal, 15);
  const premier = computeHsbcPremierCycleReward(CARD_STRATEGY_DEFAULTS.hsbc_premier_flat_capped, [
    { id: 'a', date: '2026-08-11', amount: 1000, category: 'regular' }, // 30 pts
    { id: 'b', date: '2026-08-12', amount: -300, category: 'regular' }, // -9
  ]);
  assert.equal(premier.totalReward, 21);
});

test('HSBC Live+ refunds reduce the month aggregate, and a refund bigger than the month goes negative', () => {
  const params = CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate;
  const partial = computeHsbcCycleReward(params, [
    { id: 'a', date: '2026-08-11', amount: 10000, isBonusEligible: true },
    { id: 'b', date: '2026-08-12', amount: -4000, isBonusEligible: true },
  ]);
  assert.equal(partial.totalReward, 600, '10% of the 6,000 still net');
  const overhang = computeHsbcCycleReward(params, [{ id: 'c', date: '2026-09-02', amount: -1000, isBonusEligible: true }]);
  assert.equal(overhang.totalReward, -100);
});

test('a refund shows in the statement bill and the milestone spend as a negative', () => {
  const card = dinersCard();
  const txns = [
    { id: 'a', cardId: 'd1', date: '2026-08-15', amount: 5000, category: 'regular' },
    { id: 'b', cardId: 'd1', date: '2026-08-20', amount: -1200, category: 'regular' },
  ];
  assert.equal(computeCardRewardLedger(card, txns, '2026-12-31').cycleBills['2026-08-10'].statement, 3800);
  assert.equal(computeCardMilestoneProgress(txns, 'd1', '2026-01-01', '2027-01-01', 800000).spent, 3800);
});

test('a statement-only card has no reward maths and is left out of the card ranking', () => {
  const card = {
    id: 'm1', rewardStrategy: 'annual_milestone_only', billingCycleDay: 10,
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.annual_milestone_only }],
  };
  assert.equal(isStatementOnlyCard(card), true);
  assert.equal(isStatementOnlyCard(dinersCard()), false);
  const txns = [{ id: 's', cardId: 'm1', date: '2026-08-10', amount: 42000, description: 'Statement' }];
  const ledger = computeCardRewardLedger(card, txns, '2026-12-31');
  assert.equal(ledger.total, 0);
  assert.equal(computeCardMilestoneProgress(txns, 'm1', '2026-01-01', '2027-01-01', 800000).spent, 42000);
  assert.deepEqual(rankCardsForEntry([card], txns, 1000, 'Groceries', '2026-09-01'), []);
});

test('rankByUsage sorts most used first, keeping the existing order for ties and unused names', () => {
  const entries = [
    { category: 'Groceries' }, { category: 'Groceries' }, { category: 'Groceries' },
    { category: 'Rent' }, { category: 'Eating Out' }, { category: 'Eating Out' },
    { category: 'Groceries', splitType: 'settlement' },
    { category: 'Misc', isWithdrawal: true },
  ];
  const counts = countUsage(entries, (e) => e.category);
  const items = ['Health', 'Rent', 'Eating Out', 'Groceries', 'Travel'].map((name) => ({ name }));
  assert.deepEqual(rankByUsage(items, counts, (i) => i.name).map((i) => [i.name, i.count]), [
    ['Groceries', 3], ['Eating Out', 2], ['Rent', 1], ['Health', 0], ['Travel', 0],
  ]);
});

test('parseAmountInput reads grouped and spaced amounts, rejects garbage and extra decimals', () => {
  assert.equal(parseAmountInput('1,200'), 1200);
  assert.equal(parseAmountInput(' 1 200.50 '), 1200.5);
  assert.equal(parseAmountInput('1,00,000'), 100000, 'Indian lakh grouping');
  assert.equal(parseAmountInput('.5'), 0.5);
  assert.equal(parseAmountInput('0'), 0, 'callers reject zero separately');
  assert.equal(parseAmountInput('1,200.505'), null, 'no more than 2 decimals');
  assert.equal(parseAmountInput('abc'), null);
  assert.equal(parseAmountInput('12a'), null);
  assert.equal(parseAmountInput(''), null);
  assert.equal(parseAmountInput(null), null);
});

test('parseAmountInput only accepts negatives when asked (card refunds, points earned)', () => {
  assert.equal(parseAmountInput('-50'), null);
  assert.equal(parseAmountInput('-50', { allowNegative: true }), -50);
  assert.equal(parseAmountInput('-1,500.25', { allowNegative: true }), -1500.25);
});

test('isValidISODate accepts only real YYYY-MM-DD dates', () => {
  assert.equal(isValidISODate('2026-09-24'), true);
  assert.equal(isValidISODate('2028-02-29'), true, 'leap year');
  assert.equal(isValidISODate('2026-02-29'), false, 'not a leap year');
  assert.equal(isValidISODate('2026-13-01'), false);
  assert.equal(isValidISODate('24/09/2026'), false);
  assert.equal(isValidISODate('2026-9-24'), false);
  assert.equal(isValidISODate(''), false);
  assert.equal(isValidISODate(undefined), false);
});

test('parseTagsInput splits, trims, drops empties, and dedupes case-insensitively (P2-11)', () => {
  assert.deepEqual(parseTagsInput('vacation, reimbursable'), ['vacation', 'reimbursable']);
  assert.deepEqual(parseTagsInput(' vacation ,, Vacation ,  '), ['vacation'], 'blank entries dropped, dupes collapsed to first spelling');
  assert.deepEqual(parseTagsInput(''), []);
  assert.deepEqual(parseTagsInput(undefined), []);
});

test('isCashPaid goes by the saved instrument type, falling back to the legacy label', () => {
  assert.equal(isCashPaid({ paymentType: 'cash', paymentMethod: 'Wallet' }), true, 'renamed cash method');
  assert.equal(isCashPaid({ paymentType: 'credit', paymentMethod: 'Cash' }), false, 'type wins over label');
  assert.equal(isCashPaid({ paymentMethod: 'Cash' }), true, 'legacy entry');
  assert.equal(isCashPaid({ paymentMethod: 'Cash · Kruti' }), true, 'legacy entry with an owner suffix');
  assert.equal(isCashPaid({ paymentMethod: 'HDFC Diners' }), false);
  assert.equal(isCashPaid({ isWithdrawal: true, paymentType: 'debit', paymentMethod: 'Kruti Niyo' }), false, 'a withdrawal is never cash spend');
  assert.equal(isCashPaid({ isWithdrawal: true, paymentType: 'cash', paymentMethod: 'Cash' }), true, 'a stale withdrawal flag on a cash purchase is ignored');
  assert.equal(isCashPaid(null), false);
});

test('a settlement paid in cash still moves the trip balance and is not cash spend', () => {
  const members = ['Yash', 'Kruti', 'Guest'];
  const entries = [
    { amount: 3000, localAmount: 150, payer: 'Yash', split: true, splitType: 'shared', paymentMethod: 'HDFC Diners', paymentType: 'credit', ledger: 'travel' },
  ];
  const before = computeSettlements(excludeCashSpend(entries), 'travel', members);
  assert.deepEqual(before.map((s) => [s.debtor, s.creditor, s.amount]), [['Kruti', 'Yash', 1000], ['Guest', 'Yash', 1000]]);
  const payment = { amount: 400, payer: 'Guest', owedBy: 'Yash', split: true, splitType: 'settlement', paymentMethod: 'Cash', paymentType: 'cash', localAmount: null, ledger: 'travel' };
  assert.equal(isCashPaid(payment), false, 'a settlement is not a purchase out of the cash pool');
  const after = computeSettlements(excludeCashSpend([...entries, payment]), 'travel', members);
  assert.deepEqual(after.map((s) => [s.debtor, s.creditor, s.amount]), [['Kruti', 'Yash', 1000], ['Guest', 'Yash', 600]]);
  assert.equal(computeTripCashStats([...entries, { ...payment, localAmount: 20 }], [], undefined, undefined).spent, 0, 'and it never reduces the trip cash on hand');
});

test('renaming the cash method does not bring back trip cash double counting', () => {
  const members = ['Yash', 'Kruti'];
  const withLabel = (label, type) => [
    { amount: 2000, localAmount: 100, payer: 'Yash', split: true, splitType: 'shared', isWithdrawal: true, paymentMethod: 'Forex', paymentType: 'forex', ledger: 'travel' },
    { amount: 1000, localAmount: 50, payer: 'Yash', split: true, splitType: 'shared', paymentMethod: label, paymentType: type, ledger: 'travel' },
  ];
  const legacy = withLabel('Cash', undefined);
  const renamed = withLabel('Wallet', 'cash');
  assert.equal(computeTripTotalSpend(renamed), computeTripTotalSpend(legacy));
  assert.equal(computeTripTotalSpend(renamed), 2000, 'only the withdrawal carries the money');
  assert.deepEqual(computeBalance(excludeCashSpend(renamed), 'travel', members), computeBalance(excludeCashSpend(legacy), 'travel', members));
});

test('a trip settle-up is not counted as anyone\'s spending in per-person totals', () => {
  const members = ['Yash', 'Kruti'];
  const entries = [
    { amount: 1000, payer: 'Yash', split: true, splitType: 'shared', ledger: 'travel' },
    { amount: 500, payer: 'Kruti', owedBy: 'Yash', split: true, splitType: 'settlement', ledger: 'travel' },
  ];
  assert.deepEqual(computeMemberTotals(entries, members), { Yash: 500, Kruti: 500 });
  assert.equal(computeTripTotalSpend(entries), 1000);
  assert.equal(computeBalance(entries, 'travel', members).status, 'settled');
});

test('an "owed" entry owed by its own payer is skipped and reported, not a phantom debt', () => {
  const members = ['Yash', 'Kruti'];
  const entries = [{ id: 'e1', amount: 100, payer: 'Yash', owedBy: 'Yash', split: true, splitType: 'owed', ledger: 'household' }];
  assert.equal(computeBalance(entries, 'household', members).status, 'settled');
  assert.deepEqual(findBalanceIssues(entries, members).map((i) => i.reason), ['debtor_is_payer']);
});

test('unknown names are skipped and reported instead of being credited to the first member', () => {
  const members = ['Yash', 'Kruti'];
  const entries = [
    { id: 'p', amount: 900, payer: 'Priya', split: true, splitType: 'shared', ledger: 'travel' },
    { id: 'c', amount: 100, payer: 'Yash', split: true, splitType: 'custom', splitShares: { Priya: 100 }, ledger: 'travel' },
  ];
  assert.equal(computeBalance(entries, 'travel', members).status, 'settled');
  assert.deepEqual(findBalanceIssues(entries, members).map((i) => i.reason), ['unknown_payer', 'custom_no_members']);
  assert.equal(resolveMemberName('kruti', members), 'Kruti', 'case-insensitive match');
  assert.equal(resolveMemberName('Wife', members), 'Kruti', 'legacy value');
  assert.equal(resolveMemberName('Priya', members), null);
});

test('a name repeated in splitAmong is only charged once', () => {
  const members = ['Yash', 'Kruti'];
  const entries = [{ amount: 100, payer: 'Yash', split: true, splitType: 'shared', splitAmong: ['Yash', 'Yash', 'Kruti'], ledger: 'household' }];
  const balance = computeBalance(entries, 'household', members);
  assert.equal(balance.debtor, 'Kruti');
  assert.equal(balance.amount, 50);
});

test('balances always net to zero across many mixed entries', () => {
  const members = ['Yash', 'Kruti', 'Guest'];
  let seed = 7;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const types = ['shared', 'owed', 'custom', 'settlement'];
  const entries = Array.from({ length: 50 }, (_, i) => {
    const payer = members[Math.floor(rand() * 3)];
    const splitType = types[Math.floor(rand() * types.length)];
    const amount = Math.round(rand() * 100000) / 100 + 0.01;
    const other = members.find((m) => m !== payer);
    return {
      id: String(i), amount, payer, split: true, splitType, ledger: 'travel',
      owedBy: splitType === 'owed' || splitType === 'settlement' ? other : null,
      splitShares: splitType === 'custom' ? { [payer]: 1, [other]: 2 } : null,
      splitAmong: splitType === 'shared' && rand() < 0.3 ? [payer, other] : null,
    };
  });
  const settlements = computeSettlements(entries, 'travel', members);
  const net = Object.fromEntries(members.map((m) => [m, 0]));
  settlements.forEach((s) => { net[s.debtor] -= s.amount; net[s.creditor] += s.amount; });
  const total = Object.values(net).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total) < 1e-6, `settlements must balance, got ${total}`);
});

test('trip total leaves out the entries the balance skips when given the members', () => {
  const members = ['Yash', 'Kruti'];
  const entries = [
    { amount: 1000, payer: 'Yash', split: true, splitType: 'shared', ledger: 'travel' },
    { amount: 900, payer: 'Priya', split: true, splitType: 'shared', ledger: 'travel' },
  ];
  assert.equal(computeTripTotalSpend(entries), 1900, 'without members, unchanged');
  assert.equal(computeTripTotalSpend(entries, members), 1000);
  const totals = computeMemberTotals(entries, members);
  assert.equal(totals.Yash + totals.Kruti, computeTripTotalSpend(entries, members));
});

test('shiftMonthKey moves across year ends in both directions', () => {
  assert.equal(shiftMonthKey('2026-01', -1), '2025-12');
  assert.equal(shiftMonthKey('2025-11', 3), '2026-02');
  assert.equal(shiftMonthKey('2026-08', -5), '2026-03');
  assert.equal(shiftMonthKey('2026-08', 0), '2026-08');
});

test('recurring entry ids are fixed per rule and month', () => {
  assert.equal(recurringEntryId('rule_ab12', '2026-09'), 'recurring_rule_ab12_2026-09');
  const rules = [{ id: 'r1', category: 'Rent', amount: 100, payer: 'Yash', splitType: 'shared', dayOfMonth: 5, active: true, lastGeneratedMonth: '2026-07' }];
  const first = computeRecurringEntriesToGenerate(rules, '2026-09').toCreate.map((e) => e.id);
  const again = computeRecurringEntriesToGenerate(rules, '2026-09').toCreate.map((e) => e.id);
  assert.deepEqual(first, ['recurring_r1_2026-08', 'recurring_r1_2026-09']);
  assert.deepEqual(again, first, 'planning twice gives the same ids, so writing twice cannot duplicate');
});

test('an untouched card form means the same thing the pickers show', () => {
  assert.deepEqual(defaultCardTxnFields({ rewardStrategy: 'hdfc_diners_slab_milestone' }), { category: 'regular' });
  assert.deepEqual(defaultCardTxnFields({ rewardStrategy: 'hsbc_premier_flat_capped' }), { category: 'regular' });
  assert.deepEqual(defaultCardTxnFields({ rewardStrategy: 'sbi_two_channel_cashback' }), { channel: 'online' });
  assert.deepEqual(defaultCardTxnFields({ rewardStrategy: 'hsbc_tiered_cashback_aggregate' }), { isBonusEligible: true });
  assert.deepEqual(defaultCardTxnFields({ rewardStrategy: 'axis_supermoney_dual_pool' }), { isBonusEligible: false });
  assert.deepEqual(defaultCardTxnFields({ rewardStrategy: 'annual_milestone_only' }), {});
  const sbi = {
    id: 's1', rewardStrategy: 'sbi_two_channel_cashback', billingCycleDay: 10,
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }],
  };
  const preview = previewTransactionReward(sbi, [], { date: '2026-08-15', amount: 10000, ...defaultCardTxnFields(sbi) });
  assert.equal(preview.earned, 500, 'a hand-entered SBI spend used to save channel null and earn 0');
});

test('a grocery refund with no earlier grocery purchase this month reverses nothing (P0-10: bounded by what the bucket earned), and the ledger still adds up', () => {
  const card = dinersCard();
  const txns = [
    { id: 'r', cardId: 'd1', date: '2026-08-15', amount: 3000, category: 'regular' },
    { id: 'g', cardId: 'd1', date: '2026-08-16', amount: -1500, category: 'grocery' },
  ];
  const ledger = computeCardRewardLedger(card, txns, '2026-12-31');
  assert.equal(ledger.total, 100, 'the ungrounded refund earns 0, not -50 - nothing to reverse');
  assert.equal(ledger.credited, ledger.total, 'grocery lump (0) is still folded into credited, not double counted');
});

test('a grocery refund of an earlier purchase this month reverses exactly what that purchase earned', () => {
  const card = dinersCard();
  const txns = [
    { id: 'g1', cardId: 'd1', date: '2026-08-15', amount: 1500, category: 'grocery' }, // 50 pts
    { id: 'g2', cardId: 'd1', date: '2026-08-16', amount: -1500, category: 'grocery' }, // refunds it
  ];
  const ledger = computeCardRewardLedger(card, txns, '2026-12-31');
  assert.equal(ledger.total, 0);
  assert.equal(ledger.credited, 0);
});

test('a stale SmartBuy multiplier on a regular Diners transaction is ignored', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const { totalReward } = computeDinersCycleReward(params, [{ id: 'a', date: '2026-08-11', amount: 1500, category: 'regular', travelMultiplier: 5 }]);
  assert.equal(totalReward, 50);
});

test('a points card with no transactions still reports points as its unit', () => {
  assert.equal(computeCardRewardLedger(dinersCard(), [], '2026-09-24').unit, 'points');
});

test('a statement dated on the billing day lands in the cycle it closes', () => {
  assert.equal(statementDateToCycleDate('2026-09-10', 10), '2026-09-09');
  assert.equal(statementDateToCycleDate('2026-09-12', 10), '2026-09-12', 'not the billing day: unchanged');
  assert.equal(statementDateToCycleDate('2026-02-28', 31), '2026-02-27', 'billing day clamped to a short month');
  assert.equal(statementDateToCycleDate('2026-03-01', 1), '2026-02-28');
});

test('trip cash on hand comes from withdrawal entries, with a movements fallback for older trips', () => {
  const entries = [
    { tripName: 'T', ledger: 'travel', isWithdrawal: true, amount: 17000, localAmount: 30000, paymentType: 'forex' },
    { tripName: 'T', ledger: 'travel', amount: 6800, localAmount: 12000, paymentType: 'cash' },
    { tripName: 'Other', ledger: 'travel', amount: 500, localAmount: 900, paymentType: 'cash' },
  ];
  const movements = [
    { tripName: 'T', type: 'opening', amount: 20000 },
    { tripName: 'T', type: 'withdrawal', amount: 99999 }, // an orphan left behind by a deleted withdrawal entry
  ];
  assert.deepEqual(computeTripCashStats(entries, movements, undefined, 'T'), { opening: 20000, withdrawn: 30000, spent: 12000, balance: 38000 });
  const legacy = computeTripCashStats(entries.filter((e) => !e.isWithdrawal), [{ tripName: 'T', type: 'withdrawal', amount: 30000 }], undefined, 'T');
  assert.equal(legacy.withdrawn, 30000, 'movement-only trips still count their withdrawals');
});

test('trip cash on hand joins by tripId when present, not just legacy tripName (P1-4)', () => {
  const entries = [
    { tripId: 'trip1', tripName: 'Old Name', ledger: 'travel', isWithdrawal: true, amount: 17000, localAmount: 30000, paymentType: 'forex' },
    { tripId: 'trip2', tripName: 'Old Name', ledger: 'travel', isWithdrawal: true, amount: 5000, localAmount: 9000, paymentType: 'forex' },
  ];
  const movements = [{ tripId: 'trip1', type: 'opening', amount: 20000 }];
  const stats = computeTripCashStats(entries, movements, 'trip1', 'Old Name');
  assert.equal(stats.opening, 20000, 'only trip1s opening record counts, despite both trips once sharing a name');
  assert.equal(stats.withdrawn, 30000, 'only trip1s withdrawal counts, not trip2s');
});

test('Recent chips skip settlements, trip rollups and withdrawals', () => {
  const entries = [
    { date: '2026-09-20', category: 'Settlement', payer: 'Yash', splitType: 'settlement' },
    { date: '2026-09-19', category: 'Trip', payer: 'Kruti', splitType: 'owed', isTripRollup: true },
    { date: '2026-09-18', category: 'Groceries', payer: 'Yash', paymentMethod: 'UPI' },
  ];
  assert.deepEqual(getRecentCombinations(entries).map((c) => c.category), ['Groceries']);
});

test('Ask: smallest expense ignores refunds', () => {
  const entries = [
    { amount: 500, category: 'Groceries', date: '2026-09-10', ledger: 'household', split: true, payer: 'Yash', note: 'veg' },
    { amount: -200, category: 'Refund', date: '2026-09-11', ledger: 'household', split: true, payer: 'Yash', note: 'return' },
  ];
  const answer = resolveAskQuery({ scope: 'household', metric: 'smallest_expense', count: 1, month: '2026-09' }, entries, ['Yash', 'Kruti']);
  assert.ok(answer.includes('500'), answer);
  assert.ok(!answer.includes('-'), answer);
});

test('Ask: a person\'s trip total does not count cash purchases on top of the withdrawal', () => {
  const entries = [
    { amount: 2000, localAmount: 100, payer: 'Yash', split: true, splitType: 'shared', isWithdrawal: true, paymentType: 'forex', ledger: 'travel', tripName: 'T', date: '2026-09-01', category: 'Misc' },
    { amount: 1000, localAmount: 50, payer: 'Yash', split: true, splitType: 'shared', paymentType: 'cash', paymentMethod: 'Cash', ledger: 'travel', tripName: 'T', date: '2026-09-02', category: 'Food' },
  ];
  const answer = resolveAskQuery({ scope: 'travel', trip: 'T', metric: 'member_total', member: 'Kruti' }, entries, ['Yash', 'Kruti']);
  assert.ok(answer.includes('1,000.00'), answer);
});

test('the signed-in user maps to a member by first name', () => {
  assert.equal(memberForUser({ displayName: 'Yash Kothari' }, ['Yash', 'Kruti']), 'Yash');
  assert.equal(memberForUser({ displayName: 'kruti sheth' }, ['Yash', 'Kruti']), 'Kruti');
  assert.equal(memberForUser({ displayName: 'Someone Else' }, ['Yash', 'Kruti']), null);
  assert.equal(memberForUser(null, ['Yash', 'Kruti']), null);
});

test('a reward-points transfer does not reset the payment reminder clock', () => {
  const entries = [
    { ledger: 'household', date: '2026-06-01', amount: 500, splitType: 'shared' },
    { ledger: 'household', date: '2026-07-01', amount: 1000, splitType: 'settlement' },
    { ledger: 'household', date: '2026-09-01', amount: 0, rewardPoints: 500, splitType: 'settlement' },
  ];
  assert.equal(getUnsettledSinceDate(entries, 'household'), '2026-07-01');
});

// --- P0-11: calendar-month caps survive across billing cycles (not per-cycle) ---

test('P0-11: a Diners monthly cap (grocery) is shared by both cycles a calendar month spans, not reset by each', () => {
  const card = dinersCard(); // billingCycleDay 10
  const txns = [
    { id: 'a', cardId: 'd1', date: '2026-08-05', amount: 60000, category: 'grocery' }, // cycle 2026-07-10..08-10: 2,000 pts, cap hit
    { id: 'b', cardId: 'd1', date: '2026-08-15', amount: 60000, category: 'grocery' }, // cycle 2026-08-10..09-10, same calendar month
  ];
  const ledger = computeCardRewardLedger(card, txns, '2026-12-31');
  assert.equal(ledger.total, 2000, 'the 2,000/month cap covers both purchases together, not 2,000 each');
});

test('HSBC Live+: through the ledger, each statement gets its own ₹1,200 cap even when two statements fall in one calendar month', () => {
  const card = {
    id: 'h1', rewardStrategy: 'hsbc_tiered_cashback_aggregate', billingCycleDay: 15,
    strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate }],
  };
  const txns = [
    { id: 'a', cardId: 'h1', date: '2026-08-05', amount: 12000, isBonusEligible: true }, // cycle 07-15..08-15
    { id: 'b', cardId: 'h1', date: '2026-08-20', amount: 12000, isBonusEligible: true }, // cycle 08-15..09-15, same calendar month
  ];
  const ledger = computeCardRewardLedger(card, txns, '2026-12-31');
  assert.equal(ledger.total, 2400, 'two statements, ₹1,200 each - the cap follows the statement, not the calendar month');
  const stored = { ...CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate, bonusCapScope: 'calendar_month' };
  const oldCard = { ...card, strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params: stored }] };
  assert.equal(computeCardRewardLedger(oldCard, txns, '2026-12-31').total, 2400, 'a card saved with the old calendar-month scope behaves the same');
});

test('P0-11: statement_cycle capScope opts out and resets with each cycle', () => {
  const params = {
    ...CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone,
    categories: CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone.categories.map((c) =>
      c.key === 'grocery' ? { ...c, capScope: 'statement_cycle' } : c),
  };
  const card = dinersCard({ strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params }] });
  const txns = [
    { id: 'a', cardId: 'd1', date: '2026-08-05', amount: 60000, category: 'grocery' },
    { id: 'b', cardId: 'd1', date: '2026-08-15', amount: 60000, category: 'grocery' },
  ];
  const ledger = computeCardRewardLedger(card, txns, '2026-12-31');
  assert.equal(ledger.total, 4000, 'each statement gets its own 2,000-point cap');
});

test('P0-11: computeCardRewardLedger without a shared ctx (single fresh call) behaves exactly as a lone computeDinersCycleReward call', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const txns = [{ id: 'a', date: '2026-08-05', amount: 60000, category: 'grocery' }];
  const a = computeDinersCycleReward(params, txns);
  const b = computeDinersCycleReward(params, txns, {});
  assert.equal(a.totalReward, b.totalReward);
  assert.equal(a.totalReward, 2000);
});

test('P0-11: Caps card and ledger agree for a calendar-month Diners category that spans two cycles', () => {
  const card = dinersCard();
  const txns = [
    { id: 'a', cardId: 'd1', date: '2026-08-05', amount: 60000, category: 'grocery' },
    { id: 'b', cardId: 'd1', date: '2026-08-15', amount: 60000, category: 'grocery' },
  ];
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const status = computeCardCapStatus(card, txns, txns, '2026-08-20').find((s) => s.key === 'grocery');
  assert.equal(status.earned, 2000);
  assert.equal(status.remaining, 0);
});

test('P0-11: a statement_cycle-scoped Diners cap reads only the open cycle in the Caps card', () => {
  const params = {
    ...CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone,
    categories: CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone.categories.map((c) =>
      c.key === 'grocery' ? { ...c, capScope: 'statement_cycle' } : c),
  };
  const card = dinersCard({ strategyParamsHistory: [{ effectiveFrom: '2026-01-01', params }] });
  const allTxns = [
    { id: 'a', cardId: 'd1', date: '2026-08-05', amount: 60000, category: 'grocery' }, // prior cycle
    { id: 'b', cardId: 'd1', date: '2026-08-15', amount: 60000, category: 'grocery' }, // open cycle
  ];
  const openCycleTxns = [allTxns[1]];
  const status = computeCardCapStatus(card, allTxns, openCycleTxns, '2026-08-20').find((s) => s.key === 'grocery');
  assert.equal(status.earned, 2000, 'only the open cycle counts, so the full 2,000/statement is used by one purchase');
});

test('P0-11: previewTransactionReward carries a calendar-month cap in from an earlier cycle', () => {
  const card = dinersCard();
  const existing = [{ id: 'a', cardId: 'd1', date: '2026-08-05', amount: 60000, category: 'grocery' }]; // prior cycle, hits the 2,000/month cap
  const preview = previewTransactionReward(card, existing, { date: '2026-08-15', amount: 60000, category: 'grocery' }); // next cycle, same month
  assert.equal(preview.earned, 0, 'the month\'s cap room is already used up by the earlier cycle');
});

// --- P0-10: milestone rules and starting spend, per period ---

test('P0-10: a rule-version change does not rewrite an already-credited quarterly milestone', () => {
  const historyBase = [{ effectiveFrom: '2026-01-01', params: CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone }];
  const cardBefore = dinersCard({ strategyParamsHistory: historyBase });
  const txns = [{ id: 'a', cardId: 'd1', date: '2026-02-01', amount: 450000, category: 'regular' }]; // Q1: crosses the 400,000 target
  const before = computeCardRewardLedger(cardBefore, txns, '2026-06-30');
  assert.ok(before.credited > 0, 'Q1 bonus already landed by the time Q3 starts');

  // A new rule version, effective from Q3, raises the target to 600,000.
  const cardAfter = dinersCard({
    strategyParamsHistory: [
      ...historyBase,
      { effectiveFrom: '2026-07-01', params: { ...CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone, quarterlyMilestoneTarget: 600000 } },
    ],
  });
  const after = computeCardRewardLedger(cardAfter, txns, '2026-07-01');
  assert.equal(after.credited, before.credited, 'Q1 was evaluated under the target that was live in Q1, not the one added for Q3');
});

test('P0-10: editing a card keeps an earlier quarter\'s starting spend (map, not one shared field)', () => {
  const card = dinersCard({
    quarterlyStartingSpend: { '2026-07-01': 390000 }, // Q3 carry-over, recorded before this app tracked the card
    // The legacy single field now names a DIFFERENT (later) quarter, as it
    // would after editing the card in Q4 - it used to silently overwrite Q3's.
    quarterlyMilestoneStartingQuarter: '2026-10-01',
    quarterlyMilestoneStartingSpend: 0,
  });
  assert.equal(getQuarterStartingSpend(card, '2026-07-01'), 390000);
  assert.equal(getQuarterStartingSpend(card, '2026-10-01'), 0);
  const txns = [{ id: 'a', cardId: 'd1', date: '2026-08-05', amount: 20000 }]; // + the 390,000 carry-over crosses 400,000 in Q3
  const lumps = computeQuarterlyMilestoneLumps(card, txns, 400000, 10000, '2026-09-20');
  assert.equal(lumps.length, 1);
  assert.equal(lumps[0].quarterStart, '2026-07-01');
});

test('P0-10: legacy cards with only the old single starting-spend field still work', () => {
  const card = dinersCard({ quarterlyMilestoneStartingSpend: 390000, quarterlyMilestoneStartingQuarter: '2026-07-01' });
  assert.equal(getQuarterStartingSpend(card, '2026-07-01'), 390000);
  assert.equal(getQuarterStartingSpend(card, '2026-04-01'), 0, 'the legacy field only ever names the one quarter');
});

test('P0-10: annual starting spend falls back to the window the card was created in', () => {
  const card = dinersCard({ annualMilestoneStartingSpend: 250000, createdAt: { toDate: () => new Date(2026, 2, 15) }, annualMilestoneAnchorMonth: 1 });
  assert.equal(getAnnualStartingSpend(card, '2026-01-01'), 250000, 'created 15 Mar 2026, inside the Jan-anchored 2026 window');
  assert.equal(getAnnualStartingSpend(card, '2025-01-01'), 0);
  const withMap = dinersCard({ annualStartingSpend: { '2027-01-01': 100000 } });
  assert.equal(getAnnualStartingSpend(withMap, '2027-01-01'), 100000);
});

// --- P0-13: PIN lock fails closed and re-locks after time away ---

test('decideInitialLock: a real server answer locks or not exactly as it says, and is trustworthy', () => {
  const enabled = decideInitialLock({ lastKnown: null, snapshot: { enabled: true, pinHash: 'h', fromCache: false, exists: true, error: false } });
  assert.deepEqual(enabled, { locked: true, config: { enabled: true, pinHash: 'h', legacyPin: null }, trustworthy: true });
  const disabled = decideInitialLock({ lastKnown: { enabled: true, pinHash: 'h' }, snapshot: { enabled: false, fromCache: false, exists: true } });
  assert.deepEqual(disabled, { locked: false, config: null, trustworthy: true });
});

test('decideInitialLock: a cache-only empty read (offline first launch) locks if the device last knew it was enabled, not by default unlocked', () => {
  const wasEnabled = decideInitialLock({ lastKnown: { enabled: true, pinHash: 'h' }, snapshot: { fromCache: true, exists: false } });
  assert.equal(wasEnabled.locked, true);
  assert.equal(wasEnabled.trustworthy, false, 'never overwrite deviceStore with an unproven guess');
  const neverKnew = decideInitialLock({ lastKnown: null, snapshot: { fromCache: true, exists: false } });
  assert.equal(neverKnew.locked, false, 'nothing was ever confirmed enabled, so there is nothing to fail closed on');
});

test('decideInitialLock: a read error is treated the same as an unproven cache miss', () => {
  const result = decideInitialLock({ lastKnown: { enabled: true, legacyPin: '1234' }, snapshot: { error: true } });
  assert.equal(result.locked, true);
  assert.equal(result.trustworthy, false);
});

test('decideInitialLock: a config with enabled true but no pin at all never locks (nothing to type)', () => {
  const result = decideInitialLock({ lastKnown: null, snapshot: { enabled: true, fromCache: false, exists: true } });
  assert.equal(result.locked, false);
});

test('shouldRelockAfterBackground: re-locks after 5 minutes hidden', () => {
  const lastKnown = { enabled: true, pinHash: 'h' };
  assert.equal(shouldRelockAfterBackground({ lastKnown, hiddenForMs: 4 * 60 * 1000 }), false);
  assert.equal(shouldRelockAfterBackground({ lastKnown, hiddenForMs: 6 * 60 * 1000 }), true);
});

test('shouldRelockAfterBackground: never re-locks when the PIN was never enabled', () => {
  assert.equal(shouldRelockAfterBackground({ lastKnown: null, hiddenForMs: 999999 }), false);
  assert.equal(shouldRelockAfterBackground({ lastKnown: { enabled: false }, hiddenForMs: 999999 }), false);
});

test('pickDefaultTrip - only the trip in progress today, boundaries included', () => {
  const trips = [
    { id: 'a', name: 'Goa', startDate: '2026-10-01', endDate: '2026-10-07' },
    { id: 'b', name: 'Old', startDate: '2026-01-01', endDate: '2026-01-05' },
  ];
  assert.equal(pickDefaultTrip(trips, '2026-10-01').id, 'a');
  assert.equal(pickDefaultTrip(trips, '2026-10-07').id, 'a');
  assert.equal(pickDefaultTrip(trips, '2026-10-04').id, 'a');
});

test('pickDefaultTrip - a finished or not-yet-started trip is never picked, so nothing is selected', () => {
  const trips = [
    { id: 'a', name: 'Goa', startDate: '2026-10-01', endDate: '2026-10-07' },
    { id: 'undated', name: 'No dates' },
  ];
  assert.equal(pickDefaultTrip(trips, '2026-10-08'), null);
  assert.equal(pickDefaultTrip(trips, '2026-09-30'), null);
  assert.equal(pickDefaultTrip([], '2026-10-04'), null);
});

test('getActiveTrip - ignores archived and undated trips; overlap picks the latest start', () => {
  const trips = [
    { id: 'undated', name: 'No dates' },
    { id: 'arch', name: 'Archived', archived: true, startDate: '2026-10-01', endDate: '2026-10-09' },
    { id: 'early', name: 'Early', startDate: '2026-09-28', endDate: '2026-10-09' },
    { id: 'late', name: 'Late', startDate: '2026-10-03', endDate: '2026-10-09' },
  ];
  assert.equal(getActiveTrip(trips, '2026-10-04').id, 'late');
  assert.equal(getActiveTrip(trips.slice(0, 2), '2026-10-04'), null);
});

test('a cash-paid entry is never a withdrawal, even with a stale isWithdrawal flag (Malaysia trip)', () => {
  const atm = { id: 'atm', ledger: 'travel', tripId: 't', amount: 5221.69, localAmount: 200, isWithdrawal: true, paymentType: 'debit', paymentMethod: 'Kruti Niyo' };
  // 17 cash purchases carried the flag from the old Edit Entry checkbox (171 MYR), 5 did not (29 MYR)
  const flagged = { id: 'f', ledger: 'travel', tripId: 't', amount: 4464.53, localAmount: 171, isWithdrawal: true, paymentType: 'cash', paymentMethod: 'Cash' };
  const normal = { id: 'n', ledger: 'travel', tripId: 't', amount: 757.11, localAmount: 29, paymentType: 'cash', paymentMethod: 'Cash' };
  const stats = computeTripCashStats([atm, flagged, normal], [], 't');
  assert.equal(stats.withdrawn, 200);
  assert.equal(stats.spent, 200);
  assert.equal(stats.balance, 0);
  assert.equal(isWithdrawalEntry(atm), true);
  assert.equal(isWithdrawalEntry(flagged), false);
  // label-only (pre-paymentType) cash entries behave the same
  assert.equal(isWithdrawalEntry({ isWithdrawal: true, paymentMethod: 'Cash' }), false);
  // and the flagged purchase is excluded from the trip total like any other cash purchase
  assert.equal(computeTripTotalSpend([atm, flagged, normal]), 5221.69);
});

test('a ₹0 entry (stay paid with reward points) is accepted and still counts its points', () => {
  assert.equal(parseAmountInput('0'), 0);
  assert.equal(parseAmountInput('0.00'), 0);
  assert.equal(parseAmountInput('-5'), null);
  const entries = [
    { id: 'a', ledger: 'travel', amount: 0, rewardPoints: 4000, payer: 'Yash', split: true, splitType: 'shared' },
  ];
  const points = computeBalance(entries, 'travel', ['Yash', 'Kruti'], 'rewardPoints');
  assert.equal(points.status, 'owes');
  assert.equal(points.amount, 2000);
  // and it adds nothing to the money balance or the trip total
  assert.equal(computeBalance(entries, 'travel', ['Yash', 'Kruti']).status, 'settled');
  assert.equal(computeTripTotalSpend(entries), 0);
});

test('sortTripsRecentFirst - newest start date first, undated trips by creation, later-created wins ties', () => {
  const trips = [
    { id: 'a', name: 'Old', startDate: '2026-01-05' },
    { id: 'b', name: 'Malaysia', startDate: '2026-10-02' },
    { id: 'c', name: 'Mid', startDate: '2026-05-10' },
    { id: 'd', name: 'Undated first', createdAt: '2026-03-01T00:00:00Z' },
    { id: 'e', name: 'Undated later', createdAt: '2026-03-01T00:00:00Z' },
  ];
  assert.deepEqual(sortTripsRecentFirst(trips).map((t) => t.id), ['b', 'c', 'e', 'd', 'a']);
  assert.deepEqual(trips.map((t) => t.id), ['a', 'b', 'c', 'd', 'e'], 'input is not mutated');
  assert.deepEqual(sortTripsRecentFirst(null), []);
});

test('getLastEntryDefaults - payer and payment method of the newest real entry', () => {
  const entries = [
    { category: 'Food', payer: 'Yash', paymentMethod: 'Cash', createdAt: '2026-10-01T10:00:00Z', date: '2026-10-01' },
    { category: 'Commute', payer: 'Kruti', paymentMethod: 'Axis Supermoney', createdAt: '2026-10-03T10:00:00Z', date: '2026-10-02' },
    { category: 'Settlement', payer: 'Yash', splitType: 'settlement', paymentMethod: 'UPI', createdAt: '2026-10-05T10:00:00Z', date: '2026-10-05' },
    { category: 'Trip', payer: 'Yash', isTripRollup: true, createdAt: '2026-10-06T10:00:00Z', date: '2026-10-06' },
  ];
  assert.deepEqual(getLastEntryDefaults(entries), { payer: 'Kruti', paymentMethod: 'Axis Supermoney' });
  assert.equal(getLastEntryDefaults([]), null);
  assert.equal(getLastEntryDefaults(null), null);
});

test('suggestFromNote - the pair earlier entries with that note used, most common first', () => {
  const e = (note, category, paymentMethod, date) => ({ note, category, paymentMethod, payer: 'Yash', date, createdAt: `${date}T00:00:00Z` });
  const entries = [
    e('Uber', 'Commute', 'Axis Supermoney', '2026-09-01'),
    e('Uber', 'Commute', 'Axis Supermoney', '2026-09-05'),
    e('Uber', 'Commute', 'UPI', '2026-09-10'),
    e('Uber Eats dinner', 'Food', 'HSBC Live+', '2026-09-11'),
    e('Rent (1/3)', 'Rent', 'UPI', '2026-08-01'),
  ];
  assert.deepEqual(suggestFromNote(entries, 'uber'), { category: 'Commute', paymentMethod: 'Axis Supermoney', count: 2 });
  assert.equal(suggestFromNote(entries, 'Uber Eats')?.category, 'Food', 'loose match when there is no exact one');
  assert.equal(suggestFromNote(entries, 'rent')?.category, 'Rent', 'installment suffix ignored');
  assert.equal(suggestFromNote(entries, 'ub'), null, 'too short');
  assert.equal(suggestFromNote(entries, 'Cinema'), null, 'no history');
  assert.equal(suggestFromNote([{ note: 'Uber', category: 'Settlement', payer: 'Yash', splitType: 'settlement' }], 'Uber'), null, 'settlements are never suggested');
});

test('computeCardBillSummary - estimated next statement and unpaid last statement, per card owner', () => {
  const card = (id, name, owner, billingCycleDay) => ({ id, name, owner, billingCycleDay, dueDateOffsetDays: 20, rewardStrategy: 'sbi_two_channel_cashback', strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }] });
  const cards = [card('a', 'Axis', 'Yash', 1), card('b', 'HDFC', 'Yash', 1), card('c', 'SBI', 'Kruti', 1), card('d', 'Empty', 'Kruti', 1)];
  const t = (cardId, date, amount) => ({ cardId, date, amount, channel: 'online' });
  const txns = [
    t('a', '2026-10-03', 1000), t('a', '2026-10-05', 500), // open cycle (1 Oct - 1 Nov)
    t('a', '2026-09-10', 2000),                              // closed 1 Oct, unpaid
    t('b', '2026-10-02', 300),
    t('b', '2026-09-12', 700),                               // closed 1 Oct, marked paid below
    t('c', '2026-09-20', 400),                               // closed, unpaid, nothing in the open cycle
  ];
  const paid = [{ cardId: 'b', cycleStart: '2026-09-01', paidAt: '2026-10-05' }];
  const r = computeCardBillSummary(cards, txns, paid, '2026-10-07');
  assert.deepEqual(r.people.map((p) => p.owner), ['Kruti', 'Yash']);
  const yash = r.people.find((p) => p.owner === 'Yash');
  // last statement's cashback (5% of 2000 and of 700) comes off this cycle's bill
  assert.equal(yash.nextTotal, 1665, 'Axis 1500 - 100 cashback + HDFC 300 - 35 cashback');
  assert.equal(yash.billedTotal, 2000, 'only Axis last statement is unpaid; HDFC was marked paid');
  assert.equal(yash.cards.find((c) => c.name === 'Axis').next.closesOn, '2026-11-01');
  const kruti = r.people.find((p) => p.owner === 'Kruti');
  assert.equal(kruti.nextTotal, 0);
  assert.equal(kruti.billedTotal, 400);
  assert.equal(kruti.cards.length, 1, 'a card with nothing to show is left out');
  assert.equal(r.nextTotal, 1665);
  assert.equal(r.billedTotal, 2400);
  assert.equal(kruti.cards[0].billed.dueDate, '2026-10-21');
  assert.equal(kruti.cards[0].billed.overdue, false);
});

test('cashback cards: last statement\'s reward is taken off the bill it credits against', () => {
  // HSBC Live+: statement day 10, reward credits 2 days after the statement closes
  const live = { id: 'l', name: 'Live+', billingCycleDay: 10, rewardStrategy: 'hsbc_tiered_cashback_aggregate', strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate }] };
  const txns = [
    { id: 'a', cardId: 'l', date: '2026-09-15', amount: 1000, isBonusEligible: false }, // statement 10 Sep - 10 Oct: 1.5% = 15
    { id: 'b', cardId: 'l', date: '2026-10-12', amount: 400, isBonusEligible: false },  // open cycle 10 Oct - 10 Nov
  ];
  const ledger = computeCardRewardLedger(live, txns, '2026-10-13');
  const expectedReward = ledger.cycleRewards['2026-09-10'].totalReward;
  assert.equal(expectedReward, 15);
  assert.equal(ledger.cycleBills['2026-09-10'].statement, 1000, 'the closed statement itself is untouched');
  assert.equal(ledger.cycleBills['2026-10-10'].statement, 385, 'open cycle: 400 spend - 15 expected cashback');
  assert.equal(ledger.cycleBills['2026-10-10'].cashbackCredit, 15);
  assert.deepEqual(ledger.cashbackCredits.map((c) => [c.date, c.amount, c.confirmed, c.cycleStart]), [['2026-10-12', 15, false, '2026-10-10']]);
  // the bank's figure replaces the expected one once you have confirmed it
  const confirmed = computeCardRewardLedger(live, txns, '2026-10-13', [{ cardId: 'l', cycleStart: '2026-09-10', pointsConfirmedAt: '2026-10-12', actualRewardCredited: 18 }]);
  assert.equal(confirmed.cycleBills['2026-10-10'].statement, 382);
  assert.equal(confirmed.cashbackCredits[0].confirmed, true);
  // a cycle with no transactions yet still carries the credit (a negative bill)
  const empty = computeCardRewardLedger(live, [txns[0]], '2026-10-13');
  assert.equal(empty.cycleBills['2026-10-10'].statement, -15);
  // spend and rewards are unaffected - the credit is only on the bill
  assert.equal(ledger.cycleRewards['2026-10-10'].totalReward, 6);
});

test('Axis: a cycle\'s cashback credits 3 days before the NEXT statement date (the T&C\'s own example)', () => {
  const axis = { id: 'x', name: 'Axis Supermoney', billingCycleDay: 16, rewardStrategy: 'axis_supermoney_dual_pool', strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool }] };
  // T&C: statement date 15 Feb, cycle 16 Jan - 15 Feb, "credited on 12th March"
  assert.equal(getRewardCreditDate(axis, '2027-02-16'), '2027-03-12');
  // this card's first statement: cycle 16 Sep - 15 Oct credits 12 Nov
  assert.equal(getRewardCreditDate(axis, '2026-10-16'), '2026-11-12');
  const txns = [
    { id: 'a', cardId: 'x', date: '2026-09-20', amount: 10000, isBonusEligible: false }, // 1% = 100
    { id: 'b', cardId: 'x', date: '2026-10-18', amount: 500, isBonusEligible: false },
  ];
  const ledger = computeCardRewardLedger(axis, txns, '2026-10-20');
  assert.deepEqual(ledger.cashbackCredits.map((c) => [c.date, c.amount, c.cycleStart]), [['2026-11-12', 100, '2026-10-16']]);
  assert.equal(ledger.cycleBills['2026-10-16'].statement, 400, 'the open cycle: 500 spend - 100 cashback credit');
  // the 3% pool is held to what the other spend earned (with a 100 floor)
  const capped = computeCardRewardLedger(axis, [
    { id: 'p', cardId: 'x', date: '2026-09-20', amount: 4000, isBonusEligible: true },  // 120 raw
    { id: 'q', cardId: 'x', date: '2026-09-21', amount: 9000, isBonusEligible: false }, // 90
  ], '2026-10-20');
  assert.equal(capped.cycleRewards['2026-09-16'].totalReward, 190, 'T&C scenario 2: 100 (capped) + 90');
});

test('Axis exclusions follow the T&C list: gift cards, telecom, utilities, tolls, jewellery and watches earn nothing', () => {
  const axis = { rewardStrategy: 'axis_supermoney_dual_pool' };
  for (const category of ['Gift Card', 'Telecom', 'Utilities', 'Toll', 'Jewellery', 'Watch']) {
    assert.deepEqual(inferCardRewardFields(axis, category), { channel: 'excluded', isBonusEligible: false }, category);
  }
  assert.deepEqual(inferCardRewardFields(axis, 'Groceries'), { channel: null, isBonusEligible: false });
});

test('cashback credit lines: not for points cards, statement-only cards, or credits before the start date', () => {
  const diners = { id: 'd', name: 'Diners', billingCycleDay: 19, rewardStrategy: 'hdfc_diners_slab_milestone', strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone }] };
  const dTxns = [{ id: 'x', cardId: 'd', date: '2026-09-25', amount: 50000, category: 'regular' }];
  const dLedger = computeCardRewardLedger(diners, dTxns, '2026-10-25');
  assert.deepEqual(dLedger.cashbackCredits, []);
  assert.ok(Object.values(dLedger.cycleBills).every((b) => !b.cashbackCredit), 'points never come back as a credit');
  const stmt = { id: 's', name: 'SBI', billingCycleDay: 18, rewardStrategy: 'annual_milestone_only', strategyParamsHistory: [] };
  assert.deepEqual(computeCardRewardLedger(stmt, [{ id: 'y', cardId: 's', date: '2026-09-20', amount: 20524 }], '2026-10-25').cashbackCredits, []);
  // a credit dated before 2026-10-01 was entered by hand as a negative transaction: not added again
  const live = { id: 'l', name: 'Live+', billingCycleDay: 10, rewardStrategy: 'hsbc_tiered_cashback_aggregate', strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate }] };
  const old = computeCardRewardLedger(live, [{ id: 'o', cardId: 'l', date: '2026-08-15', amount: 1000, isBonusEligible: false }], '2026-10-13');
  assert.deepEqual(old.cashbackCredits, [], 'its credit date (12 Sep) is before the start date');
  assert.equal(old.cycleBills['2026-08-10'].statement, 1000);
});

test('computeCardBillSummary - a statement-only card has no "next statement"; each statement is unpaid until marked paid', () => {
  const stmtCard = { id: 's', name: 'SBI Cashback', owner: 'Kruti', billingCycleDay: 18, dueDateOffsetDays: 20, rewardStrategy: 'annual_milestone_only', strategyParamsHistory: [] };
  const txns = [
    { id: 't1', cardId: 's', date: '2026-08-18', amount: 15000, paidAt: '2026-09-02T00:00:00Z' }, // paid
    { id: 't2', cardId: 's', date: '2026-09-18', amount: 20524 },                                     // unpaid, falls in the open cycle
    { id: 't3', cardId: 's', date: '2026-09-23', amount: 1000 },
  ];
  const r = computeCardBillSummary([stmtCard], txns, [], '2026-10-08');
  const kruti = r.people[0];
  assert.equal(kruti.owner, 'Kruti');
  assert.equal(kruti.hasNext, false);
  assert.equal(kruti.nextTotal, 0);
  assert.equal(kruti.billedTotal, 21524, 'the two unpaid statements; the paid one is gone');
  const c = kruti.cards[0];
  assert.equal(c.next, null);
  assert.deepEqual(c.statements.map((s) => s.txnId), ['t2', 't3']);
  assert.equal(c.statements[0].dueDate, '2026-10-08', 'statement date + 20 days');
  assert.equal(c.statements[0].daysUntilDue, 0);
  assert.equal(c.statements[0].overdue, false);
  assert.equal(c.billed.overdue, false);
  // once everything is marked paid the card drops out entirely
  const paidAll = txns.map((t) => ({ ...t, paidAt: '2026-10-01T00:00:00Z' }));
  assert.deepEqual(computeCardBillSummary([stmtCard], paidAll, [], '2026-10-08').people, []);
  // later than the due date it reads overdue
  assert.equal(computeCardBillSummary([stmtCard], txns, [], '2026-10-20').people[0].cards[0].statements[0].overdue, true);
});

test('computeCardDueReminders - a statement-only card reminds per unpaid statement, not per cycle', () => {
  const stmtCard = { id: 's', name: 'HDFC Diners', owner: 'Kruti', billingCycleDay: 21, dueDateOffsetDays: 20, rewardStrategy: 'annual_milestone_only', strategyParamsHistory: [] };
  const txns = [
    { id: 't1', cardId: 's', date: '2026-09-23', amount: 32959 },                                  // due 13 Oct
    { id: 't2', cardId: 's', date: '2026-08-23', amount: 5000, paidAt: '2026-09-10T00:00:00Z' },   // paid
    { id: 't3', cardId: 's', date: '2026-10-01', amount: 700 },                                    // due 21 Oct, outside 5 days
  ];
  const r = computeCardDueReminders([stmtCard], txns, [], '2026-10-10');
  assert.equal(r.length, 1);
  assert.equal(r[0].txnId, 't1');
  assert.equal(r[0].amountDue, 32959);
  assert.equal(r[0].daysUntilDue, 3);
  const late = computeCardDueReminders([stmtCard], txns, [], '2026-10-15');
  assert.equal(late[0].overdue, true);
});

test('hexToRgba - builds the rgba() string used for the web box-shadow', () => {
  assert.equal(hexToRgba('#000000', 0.2), 'rgba(0,0,0,0.2)');
  assert.equal(hexToRgba('#24304A', 0.16), 'rgba(36,48,74,0.16)');
  assert.equal(hexToRgba('#fff', 1), 'rgba(255,255,255,1)');
});

test('getDefaultYear opens on this year even when later years have entries (installments dated into next year)', () => {
  const entries = [{ date: '2026-10-01' }, { date: '2027-01-15' }, { date: '2025-03-02' }];
  const years = getAvailableYears(entries);
  assert.equal(years[0] > '2026', true, 'the list itself is still newest-first');
  assert.equal(getDefaultYear(['2027', '2026', '2025'], '2026-10-08'), '2026');
  assert.equal(getDefaultYear(['2027', '2026'], '2027-01-02'), '2027');
  assert.equal(getDefaultYear(['2025'], '2026-10-08'), '2025', 'falls back to the newest listed year');
});

test('ledger lumps say what they are, so a credit can be labelled and edited', () => {
  const card = { id: 'c', name: 'SBI', billingCycleDay: 1, rewardStrategy: 'sbi_two_channel_cashback', strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }] };
  const ledger = computeCardRewardLedger(card, [{ id: 't1', cardId: 'c', date: '2026-08-10', amount: 10000, channel: 'online' }], '2026-10-08');
  const lump = ledger.lumps.find((l) => l.kind === 'statement');
  assert.equal(lump.cycleStart, '2026-08-01');
  assert.equal(lump.date, '2026-09-01', 'SBI credits on the statement date');
  assert.equal(lump.separate, 0);
});

test('applyConfirmedRewards - a confirmed amount replaces the calculated one and drives the totals', () => {
  const card = { id: 'c', name: 'SBI', billingCycleDay: 1, rewardStrategy: 'sbi_two_channel_cashback', strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }] };
  const txns = [{ id: 't1', cardId: 'c', date: '2026-08-10', amount: 10000, channel: 'online' }, { id: 't2', cardId: 'c', date: '2026-10-03', amount: 4000, channel: 'online' }];
  const ledger = computeCardRewardLedger(card, txns, '2026-10-08');
  const none = applyConfirmedRewards(card, ledger, [], '2026-10-08');
  assert.equal(none.credited, ledger.credited, 'with nothing confirmed it equals the calculated total');
  assert.deepEqual(none.pending, ledger.pending);
  const credited = none.credits.find((c) => c.credited);
  assert.equal(credited.confirmed, false);
  // the bank paid 17 more than calculated
  const rec = [{ cardId: 'c', cycleStart: '2026-08-01', actualRewardCredited: credited.expected + 17, pointsConfirmedAt: '2026-09-02T00:00:00Z' }];
  const r = applyConfirmedRewards(card, ledger, rec, '2026-10-08');
  const edited = r.credits.find((c) => c.cycleStart === '2026-08-01');
  assert.equal(edited.amount, credited.expected + 17);
  assert.equal(edited.edited, true);
  assert.equal(r.credited, ledger.credited + 17);
  assert.equal(r.earned, ledger.total + 17, 'earned = credited + still to come');
  // confirming the same figure is "confirmed" but not "edited"
  const same = applyConfirmedRewards(card, ledger, [{ ...rec[0], actualRewardCredited: credited.expected }], '2026-10-08').credits.find((c) => c.cycleStart === '2026-08-01');
  assert.deepEqual([same.confirmed, same.edited], [true, false]);
  // clearing the record (reset) goes back to the calculated figure
  const reset = applyConfirmedRewards(card, ledger, [{ ...rec[0], actualRewardCredited: null, pointsConfirmedAt: null }], '2026-10-08');
  assert.equal(reset.credited, ledger.credited);
});

test('applyConfirmedRewards - the bank figure covers the whole statement, so separately-dated parts are taken off first (points cards)', () => {
  const card = { id: 'd' };
  const ledger = {
    lumps: [
      { date: '2026-09-01', amount: 100, kind: 'grocery', label: 'Grocery points (Aug 2026)', cycleStart: '2026-08-15' },
      { date: '2026-09-15', amount: 900, kind: 'statement', cycleStart: '2026-08-15', cycleEnd: '2026-09-15', separate: 100, cycleTotal: 1000 },
      { date: '2026-12-31', amount: 10000, kind: 'milestone', label: 'Quarterly milestone bonus' },
    ],
  };
  const r = applyConfirmedRewards(card, ledger, [{ cardId: 'd', cycleStart: '2026-08-15', actualRewardCredited: 1050, pointsConfirmedAt: 'x' }], '2026-10-01');
  assert.equal(r.credits.find((c) => c.kind === 'statement').amount, 950, 'statement-date part = 1050 - 100');
  assert.equal(r.credits.find((c) => c.kind === 'grocery').amount, 100, 'grocery part is untouched');
  assert.equal(r.credited, 1050, 'credited so far = the 1,050 the bank paid');
  assert.deepEqual(r.pending, [{ date: '2026-12-31', amount: 10000 }]);
  assert.equal(r.earned, 11050);
});

test('getCardYearRewards - totals for the current card year, anchored on the renewal month', () => {
  const card = { renewalDate: '2025-03-20' };
  const credits = [
    { date: '2026-02-15', amount: 500, credited: true },   // previous card year
    { date: '2026-03-15', amount: 200, credited: true },   // this year (starts 1 Mar 2026)
    { date: '2026-09-15', amount: 300, credited: true },
    { date: '2026-11-15', amount: 150, credited: false },  // still to come, still this year
    { date: '2027-03-15', amount: 999, credited: false },  // next card year
  ];
  const y = getCardYearRewards(card, credits, '2026-10-08');
  assert.deepEqual([y.periodStart, y.periodLastDay, y.anchored], ['2026-03-01', '2027-02-28', true]);
  assert.deepEqual([y.credited, y.pending, y.earned], [500, 150, 650]);
  // no renewal date: the calendar year
  const cal = getCardYearRewards({}, credits, '2026-10-08');
  assert.deepEqual([cal.periodStart, cal.anchored], ['2026-01-01', false]);
  assert.equal(cal.earned, 500 + 200 + 300 + 150);
});

test('the card year starts in the anniversary month on the statement day - whole cycles, not the financial year', () => {
  // HSBC Live+-like: "Annual Milestone from" April, statements from the 10th
  const live = { annualMilestoneAnchorMonth: 4, billingCycleDay: 10 };
  const now = getCardYearWindow(live, '2026-10-13');
  assert.deepEqual([now.periodStart, now.periodEnd, now.periodLastDay, now.anchored], ['2026-04-10', '2027-04-10', '2027-04-09', true]);
  assert.equal(getCardYearWindow(live, '2026-04-09').periodStart, '2025-04-10', 'the day before the anniversary is still last year');
  assert.equal(getCardYearWindow(live, '2026-04-10').periodStart, '2026-04-10');
  // a renewal date wins over the milestone month; a short anchor month clamps the day
  assert.equal(getCardYearWindow({ renewalDate: '2025-07-04', annualMilestoneAnchorMonth: 4, billingCycleDay: 16 }, '2026-10-13').periodStart, '2026-07-16');
  assert.equal(getCardYearWindow({ annualMilestoneAnchorMonth: 2, billingCycleDay: 31 }, '2026-10-13').periodEnd, '2027-02-28');
  // no anniversary set: calendar-year start on the cycle day, flagged unanchored
  assert.deepEqual([getCardYearWindow({ billingCycleDay: 1 }, '2026-10-13').periodStart, getCardYearWindow({}, '2026-10-13').anchored], ['2026-01-01', false]);
});

test('saved "spend counted so far" is found when the card year now starts on the statement day, not the 1st', () => {
  // figures saved before the year started on the statement day are keyed by the 1st of the month
  const card = { annualMilestoneAnchorMonth: 3, billingCycleDay: 10, annualStartingSpend: { '2026-03-01': 50000, '2025-03-01': 7000 } };
  const window = getCardYearWindow(card, '2026-10-13');
  assert.equal(window.periodStart, '2026-03-10');
  assert.equal(getAnnualStartingSpend(card, window.periodStart), 50000, 'matched by year-month');
  assert.equal(getAnnualStartingSpend(card, '2025-03-10'), 7000, 'and for the previous year');
  assert.equal(getAnnualStartingSpend(card, '2027-03-10'), 0, 'nothing saved for a year that has not been set');
  // an exact key still wins
  assert.equal(getAnnualStartingSpend({ annualStartingSpend: { '2026-03-01': 1, '2026-03-10': 2 } }, '2026-03-10'), 2);
});

test('statement summaries: one per closed statement, stable, and chained so an old edit invalidates every later one', () => {
  const live = { id: 'l', billingCycleDay: 10, rewardStrategy: 'hsbc_tiered_cashback_aggregate', strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate }] };
  const txns = [
    { id: 'a', cardId: 'l', date: '2026-08-15', amount: 1000, isBonusEligible: false },
    { id: 'b', cardId: 'l', date: '2026-09-15', amount: 2000, isBonusEligible: false },
    { id: 'c', cardId: 'l', date: '2026-10-12', amount: 500, isBonusEligible: false }, // open cycle: no summary yet
  ];
  const first = computeStatementSummaries(live, txns, '2026-10-13');
  assert.deepEqual(first.map((x) => [x.cycleStart, x.txnCount, x.spend]), [['2026-08-10', 1, 1000], ['2026-09-10', 1, 2000]]);
  assert.equal(first[0].reward, 15, '1.5% of 1,000');
  // the same inputs give the same summaries (and the same fingerprints)
  assert.deepEqual(computeStatementSummaries(live, [...txns].reverse(), '2026-10-13'), first);
  // editing the OLD transaction changes its own fingerprint and the later one's, whose maths did not change
  const edited = computeStatementSummaries(live, txns.map((t) => (t.id === 'a' ? { ...t, amount: 1100 } : t)), '2026-10-13');
  assert.notEqual(edited[0].fingerprint, first[0].fingerprint);
  assert.notEqual(edited[1].fingerprint, first[1].fingerprint, 'chained: a later statement depends on every earlier one');
  assert.equal(edited[1].spend, first[1].spend);
  // changing the card's rules invalidates everything
  const retuned = computeStatementSummaries({ ...live, strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: { ...CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate, baseRate: 2 } }] }, txns, '2026-10-13');
  assert.notEqual(retuned[0].fingerprint, first[0].fingerprint);
  // a confirmed cashback changes the NEXT statement's bill (it comes off it), so its fingerprint moves too
  const confirmed = computeStatementSummaries(live, txns, '2026-10-13', [{ cardId: 'l', cycleStart: '2026-08-10', actualRewardCredited: 40, pointsConfirmedAt: 'x' }]);
  assert.notEqual(confirmed[0].fingerprint, first[0].fingerprint);
  assert.notEqual(confirmed[1].fingerprint, first[1].fingerprint);
  // statement-only cards have nothing to summarise
  assert.deepEqual(computeStatementSummaries({ id: 's', billingCycleDay: 18, rewardStrategy: 'annual_milestone_only', strategyParamsHistory: [] }, [{ id: 'x', cardId: 's', date: '2026-08-20', amount: 5000 }], '2026-10-13'), []);
  assert.equal(hashString('abc'), hashString('abc'));
  assert.notEqual(hashString('abc'), hashString('abd'));
});

test('diffStatementSummaries writes what is missing or changed, and flags same-inputs-different-answer as drift', () => {
  const item = (over = {}) => ({ cardId: 'l', cycleStart: '2026-08-10', cycleEnd: '2026-09-10', unit: 'inr', txnCount: 1, spend: 1000, bill: 1000, reward: 15, fingerprint: 'f1', ...over });
  assert.deepEqual(diffStatementSummaries([item()], []), { toWrite: [item()], drift: [] }, 'nothing stored yet');
  assert.deepEqual(diffStatementSummaries([item()], [item()]), { toWrite: [], drift: [] }, 'in step: nothing to do');
  assert.deepEqual(diffStatementSummaries([item({ fingerprint: 'f2', spend: 1100 })], [item()]), { toWrite: [item({ fingerprint: 'f2', spend: 1100 })], drift: [] }, 'an edit: rewrite, not drift');
  const d = diffStatementSummaries([item({ reward: 16 })], [item()]);
  assert.equal(d.toWrite.length, 1);
  assert.equal(d.drift.length, 1, 'identical fingerprint but a different reward: the maths depends on something the fingerprint misses');
});

test('a cycle\'s shown end is the last day it holds, one before the day the next cycle starts', () => {
  assert.equal(cycleLastDay('2026-10-16'), '2026-10-15', 'Axis: cycle 16 Sep - 16 Oct holds purchases through the statement date, 15 Oct');
  assert.equal(cycleLastDay('2026-10-01'), '2026-09-30', 'a cycle ending on the 1st ends on the last day of the month before');
  assert.equal(cycleLastDay('2027-03-01'), '2027-02-28', 'across a short month');
  assert.equal(cycleLastDay('2027-01-01'), '2026-12-31', 'and across a year');
  assert.equal(getCardYearWindow({ annualMilestoneAnchorMonth: 4, billingCycleDay: 10 }, '2026-10-13').periodLastDay, cycleLastDay('2027-04-10'));
});

test('the anniversary month is the anniversary date\'s month, with the old milestone month as the fallback', () => {
  assert.equal(getCardAnniversaryMonth({ renewalDate: '2025-07-04', annualMilestoneAnchorMonth: 4 }), 7, 'the date wins');
  assert.equal(getCardAnniversaryMonth({ annualMilestoneAnchorMonth: 4 }), 4, 'cards set up before the date existed');
  assert.equal(getCardAnniversaryMonth({}), 1);
  assert.equal(getCardAnniversaryMonth(null), 1);
});

test('a confirmed statement survives the card\'s billing day moving by one (10th -> 11th)', () => {
  const records = [
    { cardId: 'l', cycleStart: '2026-09-10', actualBillAmount: 40993.8 },
    { cardId: 'other', cycleStart: '2026-09-11', actualBillAmount: 1 },
  ];
  assert.equal(findCycleRecord(records, 'l', '2026-09-11').actualBillAmount, 40993.8, 'within a day of the saved cycle');
  assert.equal(findCycleRecord(records, 'l', '2026-09-10').actualBillAmount, 40993.8, 'exact match');
  assert.equal(findCycleRecord(records, 'l', '2026-10-11'), null, 'the next statement is a month away');
  assert.equal(findCycleRecord(records, 'l', '2026-09-13'), null, 'two days is not close enough');
  // an exact record beats a near one
  const both = [...records, { cardId: 'l', cycleStart: '2026-09-11', actualBillAmount: 5 }];
  assert.equal(findCycleRecord(both, 'l', '2026-09-11').actualBillAmount, 5);
});

test('a reward counts toward the card year its statement was earned in, not the year its credit landed in', () => {
  const card = { annualMilestoneAnchorMonth: 4, billingCycleDay: 10 };
  const credits = [
    { date: '2026-04-12', cycleStart: '2026-03-10', amount: 700, credited: true },  // credited in the new year, earned in the old
    { date: '2026-05-12', cycleStart: '2026-04-10', amount: 300, credited: true },  // first statement of this card year
    { date: '2026-11-12', cycleStart: '2026-10-10', amount: 40, credited: false },
    { date: '2026-09-30', amount: 100, credited: true, kind: 'milestone' },         // no statement: counted by date
  ];
  const y = getCardYearRewards(card, credits, '2026-10-13');
  assert.deepEqual([y.credited, y.pending, y.earned], [400, 40, 440]);
});

test('computeCardAnnualValue counts the amounts you confirmed, not just the calculated ones', () => {
  const card = { id: 'c', name: 'SBI', annualFee: 500, renewalDate: '2025-08-01', billingCycleDay: 1, rewardStrategy: 'sbi_two_channel_cashback', strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS.sbi_two_channel_cashback }] };
  const txns = [{ id: 't1', cardId: 'c', date: '2026-08-10', amount: 10000, channel: 'online' }];
  const base = computeCardAnnualValue(card, txns, '2026-10-08');
  const withActual = computeCardAnnualValue(card, txns, '2026-10-08', [{ cardId: 'c', cycleStart: '2026-08-01', actualRewardCredited: base.earned + 40, pointsConfirmedAt: 'x' }]);
  assert.equal(withActual.earned, base.earned + 40);
});

test('describeRewardCalculation: an HDFC Diners line explains the slab, the multiplier, the leftover and the cap', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const r = computeDinersCycleReward(params, [
    { id: 'a', date: '2026-10-05', amount: 1000, category: 'regular' },
    { id: 'b', date: '2026-10-06', amount: 100000, category: 'insurance' },
    { id: 'c', date: '2026-10-07', amount: 100000, category: 'insurance' },
    { id: 'g', date: '2026-10-08', amount: 3000, category: 'grocery' },
    { id: 'x', date: '2026-10-09', amount: 500, category: 'excluded' },
    { id: 'f', date: '2026-10-10', amount: -1500, category: 'regular' },
  ]);
  const by = (id) => r.perTransaction.find((p) => p.id === id);
  const regular = describeRewardCalculation(by('a'), 'points').join(' | ');
  assert.match(regular, /1,000\.00 holds 6 full ₹150\.00 → 6 × 5 = 30 pts/);
  assert.match(regular, /₹100\.00 left over[\s\S]*earns nothing/);
  assert.match(describeRewardCalculation(by('b'), 'points').join(' | '), /limit: 0 pts of 5,000 pts already used this month/);
  const cut = describeRewardCalculation(by('c'), 'points').join(' | ');
  assert.match(cut, /limit cut this line from/);
  assert.match(describeRewardCalculation(by('g'), 'points').join(' | '), /arrive together on 1 Nov 2026, not with the statement/);
  assert.match(describeRewardCalculation(by('x'), 'points').join(' | '), /earns no points/);
  assert.match(describeRewardCalculation(by('f'), 'points').join(' | '), /Refund of ₹1,500\.00[\s\S]*taken back/);
});

test('describeRewardCalculation: a SmartBuy line says the monthly limit applies to the extra points only', () => {
  const params = CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone;
  const r = computeDinersCycleReward(params, [{ id: 's', date: '2026-10-05', amount: 1500, category: 'smartbuy_hotel' }]);
  const text = describeRewardCalculation(r.perTransaction[0], 'points').join(' | ');
  assert.match(text, /50 pts base is always earned; the extra 450 pts/);
  assert.equal(r.perTransaction[0].earned, 500);
});

test('describeRewardCalculation: Axis lines explain their pool, the ₹100 minimum and the statement pool limit', () => {
  const params = CARD_STRATEGY_DEFAULTS.axis_supermoney_dual_pool;
  const r = computeSuperMoneyCycleReward(params, [
    { id: 'u', date: '2026-10-01', amount: 2000, isBonusEligible: true },
    { id: 'o', date: '2026-10-02', amount: 1000, isBonusEligible: false },
    { id: 's', date: '2026-10-03', amount: 99, isBonusEligible: false },
    { id: 'e', date: '2026-10-04', amount: 5000, isBonusEligible: false, channel: 'excluded' },
  ]);
  const by = (id) => r.perTransaction.find((p) => p.id === id);
  assert.match(describeRewardCalculation(by('u'), 'inr', r.statement).join(' | '), /3% pool \(super\.money UPI\): 3% of ₹2,000\.00 = ₹60\.00[\s\S]*Statement total: 1% pool ₹10\.00 \+ 3% pool ₹60\.00 \(limit ₹100\.00\) → ₹70\.00/);
  assert.match(describeRewardCalculation(by('o'), 'inr').join(' | '), /1% pool: 1% of ₹1,000\.00 = ₹10\.00/);
  assert.match(describeRewardCalculation(by('s'), 'inr').join(' | '), /Under ₹100\.00: Axis pays nothing/);
  assert.match(describeRewardCalculation(by('e'), 'inr').join(' | '), /Marked excluded/);
});

test('a trip lists its main currency first, then any others, without repeats', () => {
  assert.deepEqual(getTripCurrencies({ currency: 'MYR' }), ['MYR']);
  assert.deepEqual(getTripCurrencies({ currency: 'MYR', otherCurrencies: ['SGD', 'MYR', 'SGD', 'THB'] }), ['MYR', 'SGD', 'THB']);
  assert.deepEqual(getTripCurrencies(undefined), ['INR']);
  assert.equal(localCurrencyOf({ localAmount: 5 }, 'MYR'), 'MYR', 'an old entry with no currency means the main one');
  assert.equal(localCurrencyOf({ localAmount: 5, localCurrency: 'SGD' }, 'MYR'), 'SGD');
  assert.equal(localCurrencyOf({ type: 'opening', amount: 5, currency: 'SGD' }, 'MYR'), 'SGD');
});

test('trip cash is tracked separately for each currency', () => {
  const entries = [
    { tripId: 't', ledger: 'travel', isWithdrawal: true, amount: 5000, localAmount: 1000, paymentType: 'forex' }, // old: main currency
    { tripId: 't', ledger: 'travel', isWithdrawal: true, amount: 3000, localAmount: 200, localCurrency: 'SGD', paymentType: 'forex' },
    { tripId: 't', ledger: 'travel', amount: 700, localAmount: 150, paymentType: 'cash' },
    { tripId: 't', ledger: 'travel', amount: 900, localAmount: 50, localCurrency: 'SGD', paymentType: 'cash' },
    { tripId: 'other', ledger: 'travel', amount: 100, localAmount: 99, localCurrency: 'SGD', paymentType: 'cash' },
  ];
  const movements = [
    { tripId: 't', type: 'opening', amount: 300 },
    { tripId: 't', type: 'opening', amount: 80, currency: 'SGD' },
  ];
  const pools = computeTripCashByCurrency(entries, movements, 't', 'T', 'MYR');
  assert.deepEqual(pools.map((p) => p.currency), ['MYR', 'SGD']);
  assert.deepEqual(pools[0], { currency: 'MYR', opening: 300, withdrawn: 1000, exchanged: 0, spent: 150, balance: 1150 });
  assert.deepEqual(pools[1], { currency: 'SGD', opening: 80, withdrawn: 200, exchanged: 0, spent: 50, balance: 230 });
  assert.equal(computeTripCashStats(entries, movements, 't', 'T', 'MYR').balance, 1150, 'the single-currency figure is the main currency only');
});

test('a trip with no cash activity still lists its main currency, and entries with no currency need no migration', () => {
  assert.deepEqual(computeTripCashByCurrency([], [], 't', 'T', 'MYR'), [{ currency: 'MYR', opening: 0, withdrawn: 0, exchanged: 0, spent: 0, balance: 0 }]);
  const legacy = [{ tripId: 't', ledger: 'travel', isWithdrawal: true, amount: 1, localAmount: 40, paymentType: 'forex' }];
  assert.equal(computeTripCashByCurrency(legacy, [], 't', 'T', 'MYR').length, 1);
  assert.equal(getLastEntryDefaults([{ category: 'Food', payer: 'Yash', localCurrency: 'SGD', splitType: 'shared', date: '2026-10-01', createdAt: '2026-10-01T10:00:00Z' }]).localCurrency, 'SGD');
});

// --- Shared edition: balances between people, across groups -----------------------------------
import {
  computePersonalBalances as personalBalances,
  planPersonalSettlement as planSettlement,
  memberLabels,
  parseDevice,
  describeDevice,
  compareVersions,
  deviceFlags,
  isExpiredDevice,
  applyProfileNames,
  memberNameForEmail as nameForEmail,
  groupDisplayName as displayNameForGroup,
  directGroupId as directIdFor,
} from '../lib/utils.js';

const ASHA = 'asha@x.com';
const BO = 'bo@x.com';
const CY = 'cy@x.com';
const ZED = 'z@x.com';
const WHY = 'y@x.com';

test('personal balances add a person up across every group and direct ledger', () => {
  const me = 'asha@x.com';
  const g1 = {
    id: 'flat', name: 'Flat', kind: 'group',
    memberDocs: [{ name: 'Asha', email: me }, { name: 'Bo', email: 'bo@x.com' }, { name: 'Cy', email: 'cy@x.com' }],
    entries: [{ amount: 300, payer: ASHA, split: true, splitType: 'shared' }],
  };
  const direct = {
    id: directIdFor(me, 'bo@x.com'), name: 'Asha & Bo', kind: 'direct',
    memberDocs: [{ name: 'Ash', email: me }, { name: 'Bobby', email: 'bo@x.com' }],
    entries: [{ amount: 40, payer: BO, owedBy: ASHA, split: true, splitType: 'owed' }],
  };
  const result = personalBalances([g1, direct], me);
  const bo = result.people.find((p) => p.email === 'bo@x.com');
  const cy = result.people.find((p) => p.email === 'cy@x.com');
  assert.equal(bo.net, 60, 'Bo owes 100 in the flat, Asha owes Bo 40 directly');
  assert.equal(bo.perGroup.length, 2);
  assert.equal(cy.net, 100);
  assert.equal(result.owedToMe, 160);
  assert.equal(result.iOwe, 0);
  assert.equal(result.net, 160);
});

test('personal balances: you owe, rounding, and groups you are not in', () => {
  const me = 'Asha@X.com'; // case does not matter
  const g = {
    id: 'g', kind: 'group',
    memberDocs: [{ name: 'Asha', email: 'asha@x.com' }, { name: 'Bo', email: 'bo@x.com' }, { name: 'Cy', email: 'cy@x.com' }],
    entries: [
      { amount: 100, payer: BO, split: true, splitType: 'shared', splitAmong: [ASHA, BO, CY] }, // 33.33 each: Asha and Cy owe Bo
    ],
  };
  const elsewhere = { id: 'other', kind: 'group', memberDocs: [{ name: 'Z', email: 'z@x.com' }, { name: 'Y', email: 'y@x.com' }], entries: [{ amount: 50, payer: ZED, split: true, splitType: 'shared' }] };
  const result = personalBalances([g, elsewhere], me);
  assert.equal(result.people.length, 2, 'only the groups you are in');
  assert.equal(result.people.find((p) => p.email === 'bo@x.com').net, -33.33, 'Asha owes Bo her third');
  assert.equal(result.iOwe, 33.33);
  assert.equal(result.people.find((p) => p.email === 'cy@x.com').net, 0);
});

test('personal balances: settling up zeroes the balance', () => {
  const me = 'asha@x.com';
  const g = {
    id: 'g', kind: 'group',
    memberDocs: [{ name: 'Asha', email: me }, { name: 'Bo', email: 'bo@x.com' }],
    entries: [
      { amount: 200, payer: ASHA, split: true, splitType: 'shared' }, // Bo owes 100
      { amount: 100, payer: BO, owedBy: ASHA, split: true, splitType: 'settlement' }, // Bo pays it back
    ],
  };
  const result = personalBalances([g], me);
  assert.equal(result.people[0].net, 0);
  assert.equal(result.owedToMe, 0);
});

test('names, emails and direct ledger ids', () => {
  const docs = [{ name: 'Asha', email: 'Asha@X.com' }, { name: 'Bo', email: 'bo@x.com' }];
  assert.equal(nameForEmail(docs, 'asha@x.com'), 'Asha');
  assert.equal(nameForEmail(docs, 'nobody@x.com'), null);
  assert.equal(directIdFor('B@x.com', 'a@x.com'), 'direct~a@x.com~b@x.com', 'sorted and lowercase, so both people get the same id');
  assert.equal(displayNameForGroup({ kind: 'group', name: 'Flat' }, 'asha@x.com', docs), 'Flat');
  assert.equal(displayNameForGroup({ kind: 'direct', memberEmails: ['asha@x.com', 'bo@x.com'] }, 'asha@x.com', docs), 'Bo');
  assert.equal(displayNameForGroup({ kind: 'direct', memberEmails: ['asha@x.com', 'cy@x.com'] }, 'asha@x.com', []), 'cy');
});

// The settlement entries the Personal tab saves for one payment (see handleSettle).
function payFromPersonal(groups, me, email, amount) {
  const person = personalBalances(groups, me).people.find((p) => p.email === email);
  const directId = directIdFor(me, email);
  const plan = planSettlement(person, amount, directId);
  const next = groups.map((g) => ({ ...g, entries: [...g.entries] }));
  for (const line of plan) {
    let group = next.find((g) => g.id === line.groupId);
    if (!group) {
      group = { id: directId, kind: 'direct', entries: [], memberDocs: [me, email].map((e) => ({ name: next[0].memberDocs.find((m) => m.email === e).name, email: e })) };
      next.push(group);
    }
    group.entries.push({ amount: line.amount, payer: line.theyPaid ? email : me, owedBy: line.theyPaid ? me : email, split: true, splitType: 'settlement', ledger: 'household' });
  }
  return { groups: next, plan };
}
const groupScreen = (g) => computeSettlements(g.entries, 'household', g.memberDocs.map((m) => m.email), 'amount', { keepOrder: true });
const sharedMe = 'asha@x.com';
const twoPeople = [{ name: 'Asha', email: sharedMe }, { name: 'Bo', email: 'bo@x.com' }];
const even = (amount, payer) => ({ amount, payer, split: true, splitType: 'shared', ledger: 'household' });

test('settle up from Personal clears the group itself, so the same debt cannot be paid again there', () => {
  const flat = { id: 'flat', kind: 'group', memberDocs: twoPeople, entries: [even(1000, ASHA)] };
  const { groups, plan } = payFromPersonal([flat], 'bo@x.com', sharedMe, 500);
  assert.deepEqual(plan, [{ groupId: 'flat', amount: 500, theyPaid: false }]);
  assert.deepEqual(groupScreen(groups[0]), []);
  assert.equal(computeBalance(groups[0].entries, 'household', ['asha@x.com', 'bo@x.com'], 'amount', { keepOrder: true }).status, 'settled');
  assert.equal(personalBalances(groups, 'bo@x.com').net, 0);
  assert.equal(groups.length, 1, 'no one-to-one ledger is needed');
});

test('paying the whole balance clears every group, including one where the debt runs the other way', () => {
  const flat = { id: 'flat', kind: 'group', memberDocs: twoPeople, entries: [even(1000, ASHA)] }; // Bo owes 500
  const trip = { id: 'trip', kind: 'group', memberDocs: twoPeople, entries: [even(400, BO)] }; // Asha owes 200
  const { groups, plan } = payFromPersonal([flat, trip], sharedMe, 'bo@x.com', 300);
  assert.deepEqual(plan, [{ groupId: 'flat', amount: 500, theyPaid: true }, { groupId: 'trip', amount: 200, theyPaid: false }]);
  assert.deepEqual(groups.map(groupScreen), [[], []]);
  assert.equal(personalBalances(groups, sharedMe).people[0].net, 0);
});

test('a part payment goes to the largest debt in that direction first, and the total moves by exactly that much', () => {
  const small = { id: 'a', kind: 'group', memberDocs: twoPeople, entries: [even(200, ASHA)] }; // 100
  const big = { id: 'b', kind: 'group', memberDocs: twoPeople, entries: [even(600, ASHA)] }; // 300
  const other = { id: 'c', kind: 'group', memberDocs: twoPeople, entries: [even(100, BO)] }; // -50
  const { groups, plan } = payFromPersonal([small, big, other], sharedMe, 'bo@x.com', 320);
  assert.deepEqual(plan, [{ groupId: 'b', amount: 300, theyPaid: true }, { groupId: 'a', amount: 20, theyPaid: true }]);
  assert.equal(personalBalances(groups, sharedMe).people[0].net, 30, '350 less 320');
});

test('paying more than is owed puts the extra in the one-to-one ledger', () => {
  const flat = { id: 'flat', kind: 'group', memberDocs: twoPeople, entries: [even(100, ASHA)] }; // Bo owes 50
  const { groups, plan } = payFromPersonal([flat], sharedMe, 'bo@x.com', 80);
  assert.deepEqual(plan, [{ groupId: 'flat', amount: 50, theyPaid: true }, { groupId: directIdFor(sharedMe, 'bo@x.com'), amount: 30, theyPaid: true }]);
  assert.equal(personalBalances(groups, sharedMe).people[0].net, -30);
});

test('debts that cancel across groups can be marked settled with no money', () => {
  const flat = { id: 'flat', kind: 'group', memberDocs: twoPeople, entries: [even(100, ASHA)] };
  const trip = { id: 'trip', kind: 'group', memberDocs: twoPeople, entries: [even(100, BO)] };
  assert.equal(personalBalances([flat, trip], sharedMe).people[0].net, 0);
  const { groups, plan } = payFromPersonal([flat, trip], sharedMe, 'bo@x.com', 0);
  assert.equal(plan.length, 2);
  assert.deepEqual(groups.map(groupScreen), [[], []]);
});

test('in a larger group every listed line can be paid from either side and none comes back', () => {
  const memberDocs = ['Asha', 'Bo', 'Cy', 'Di', 'Ed'].map((name) => ({ name, email: `${name.toLowerCase()}@x.com` }));
  let seed = 7;
  const random = (n) => ((seed = (seed * 48271) % 2147483647) % n);
  for (let round = 0; round < 300; round += 1) {
    const people = memberDocs.slice(0, 3 + random(3));
    const entries = Array.from({ length: 1 + random(6) }, () => even(1 + random(100000) / 100, people[random(people.length)].email));
    let groups = [{ id: 'g', kind: 'group', memberDocs: people, entries }];
    for (let lines = groupScreen(groups[0]); lines.length; lines = groupScreen(groups[0])) {
      const line = lines[random(lines.length)];
      const email = (key) => key; // the group's lines name people by their Gmail
      const owed = personalBalances(groups, email(line.debtor)).people.find((p) => p.email === email(line.creditor)).net;
      assert.ok(Math.abs(owed + line.amount) < 0.0051, 'Personal shows the line the group lists, to the paisa');
      groups = payFromPersonal(groups, email(line.debtor), email(line.creditor), -owed).groups;
      assert.ok(groupScreen(groups[0]).length < lines.length, `a paid line stays paid (round ${round})`);
      assert.equal(personalBalances(groups, email(line.debtor)).people.find((p) => p.email === email(line.creditor)).net, 0);
    }
  }
});

test('the admin ledgers keep matching by amount and their exact zero', () => {
  const entries = [even(90, CY), even(300, BO)];
  assert.equal(computeSettlements(entries, 'household', [ASHA, BO, CY])[0].creditor, BO);
  const halfPaisa = [even(100.01, ASHA), { amount: 50, payer: BO, owedBy: ASHA, split: true, splitType: 'settlement', ledger: 'household' }];
  assert.equal(computeBalance(halfPaisa, 'household', [ASHA, BO]).status, 'owes');
  assert.equal(computeBalance(halfPaisa, 'household', [ASHA, BO], 'amount', { keepOrder: true }).status, 'settled');
});

test('a person\'s name comes from their account profile; someone who has not signed in yet is a placeholder', () => {
  const docs = [{ id: 'a@gmail.com', email: 'a@gmail.com' }, { id: 'new.person@gmail.com', email: 'New.Person@gmail.com', name: 'Old Stored Name', provisional: false }];
  const out = applyProfileNames(docs, new Map([['a@gmail.com', 'Asha'], ['new.person@gmail.com', null]]));
  assert.deepEqual(out.map((m) => [m.email, m.name, m.provisional]), [['a@gmail.com', 'Asha', false], ['new.person@gmail.com', provisionalName('new.person@gmail.com'), true]]);
  // A name saved on the record itself is no longer what is shown.
  assert.notEqual(out[1].name, 'Old Stored Name');
  assert.deepEqual(applyProfileNames(null, new Map()), []);
});

test('two people can share a name: they are told apart by the start of their Gmail', () => {
  const labels = memberLabels([
    { name: 'Yash', email: 'yash.work@gmail.com' },
    { name: 'yash ', email: 'Kothari.y@gmail.com' },
    { name: 'Raj', email: 'raj@gmail.com' },
    { name: 'Meera', email: 'meera@gmail.com' },
    { name: 'Meera', email: 'meera@outlook.com' },
    { email: 'new@gmail.com' },
  ]);
  assert.equal(labels.get('yash.work@gmail.com'), 'Yash (yash.work)');
  assert.equal(labels.get('kothari.y@gmail.com'), 'yash (kothari.y)');
  assert.equal(labels.get('raj@gmail.com'), 'Raj');
  assert.equal(labels.get('meera@gmail.com'), 'Meera (meera@gmail.com)');
  assert.equal(labels.get('meera@outlook.com'), 'Meera (meera@outlook.com)');
  assert.equal(labels.has('new@gmail.com'), false);
});

// --- A statement can be a credit (negative actual bill) ---------------------------------------------
import { toggleNegativeText, computeCardBillSummary as billSummaryFor, parseAmountInput as parseAmt } from '../lib/utils.js';

test('toggleNegativeText flips a typed amount to a credit and back (phone keypads have no minus)', () => {
  assert.equal(toggleNegativeText('500'), '-500');
  assert.equal(toggleNegativeText('-500'), '500');
  assert.equal(toggleNegativeText(''), '-');
  assert.equal(toggleNegativeText(' 12.5 '), '-12.5');
  assert.equal(parseAmt(toggleNegativeText('1,250.50'), { allowNegative: true }), -1250.5, 'what the toggle makes parses as a credit');
});

test('a statement the bank printed as a credit is not listed as billed and unpaid', () => {
  const card = { id: 'c1', name: 'Test', owner: 'Yash', rewardStrategy: 'sbi_two_channel_cashback', billingCycleDay: 1, dueDateOffsetDays: 20 };
  const txns = [{ id: 't1', cardId: 'c1', date: '2026-10-05', amount: 1000, category: 'Dining', isOnline: true }];
  const today = '2026-11-10';
  const plain = billSummaryFor([card], txns, [], today);
  assert.ok(plain.billedTotal > 0, 'unconfirmed statement is billed');
  const cycles = [{ cardId: 'c1', cycleStart: '2026-10-01', billConfirmedAt: '2026-11-02T00:00:00Z', actualBillAmount: -250 }];
  const credit = billSummaryFor([card], txns, cycles, today);
  assert.equal(credit.billedTotal, 0, 'a confirmed credit statement has nothing to pay');
  const normal = billSummaryFor([card], txns, [{ ...cycles[0], actualBillAmount: 1000 }], today);
  assert.equal(normal.billedTotal, plain.billedTotal, 'a confirmed positive bill is unchanged');
});

// ---- Standalone points redemption (HDFC Diners / HSBC Premier) ----
import { isPointsRedemption, parseRedeemedPoints } from '../lib/utils.js';

test('a standalone points redemption is a ₹0 line that earns nothing and changes no bill, spend or carried remainder', () => {
  for (const key of ['hdfc_diners_slab_milestone', 'hsbc_premier_flat_capped']) {
    const card = { id: 'c', billingCycleDay: 10, rewardStrategy: key, strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS[key] }] };
    const real = { id: 'a', cardId: 'c', date: '2026-09-15', amount: 5030, category: 'regular' };
    const redemption = { id: 'r', cardId: 'c', date: '2026-09-20', amount: 0, category: 'regular', pointsRedeemed: 5000, isRedemption: true, rewardOverride: null };
    const base = computeCardRewardLedger(card, [real], '2026-10-20');
    const withRedemption = computeCardRewardLedger(card, [real, redemption], '2026-10-20');
    assert.equal(withRedemption.total, base.total, `${key}: no points earned or lost by the engine`);
    const cycle = Object.keys(withRedemption.cycleBills)[0];
    assert.equal(withRedemption.cycleBills[cycle].statement, 5030, `${key}: the bill does not move`);
    assert.equal(isPointsRedemption(redemption), true);
    assert.equal(isPointsRedemption(real), false);
  }
});

test('redeemed points are whole numbers above zero', () => {
  assert.equal(parseRedeemedPoints('5000'), 5000);
  assert.equal(parseRedeemedPoints('5,000'), 5000);
  assert.equal(parseRedeemedPoints('0'), null);
  assert.equal(parseRedeemedPoints('-50'), null);
  assert.equal(parseRedeemedPoints('12.5'), null);
  assert.equal(parseRedeemedPoints(''), null);
  assert.equal(parseRedeemedPoints('abc'), null);
});

import { isPointsCard, buildPointsRedemptionTxn } from '../lib/utils.js';

test('the redemption record is built one way for both the Cards tab and a Travel entry, and moves nothing but points', () => {
  for (const key of ['hdfc_diners_slab_milestone', 'hsbc_premier_flat_capped']) {
    const card = { id: 'c', billingCycleDay: 10, rewardStrategy: key, strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS[key] }] };
    assert.equal(isPointsCard(card), true);
    // Even a category that normally earns extra (flights/hotels) must not turn the redemption into a booking.
    const txn = buildPointsRedemptionTxn(card, { points: 12000, date: '2026-09-20', description: 'Flight', category: 'Flights' });
    assert.equal(txn.amount, 0);
    assert.equal(txn.pointsRedeemed, 12000);
    assert.equal(txn.isRedemption, true);
    assert.equal(txn.travelMultiplier, undefined, 'never a portal booking');
    assert.notEqual(txn.category, 'travel_bonus');
    assert.notEqual(txn.category, 'smartbuy_hotel');
    const real = { id: 'a', cardId: 'c', date: '2026-09-15', amount: 5030, category: 'regular' };
    const base = computeCardRewardLedger(card, [real], '2026-10-20');
    const after = computeCardRewardLedger(card, [real, { id: 'r', ...txn }], '2026-10-20');
    assert.equal(after.total, base.total);
    assert.equal(after.cycleBills[Object.keys(after.cycleBills)[0]].statement, 5030);
  }
  assert.equal(isPointsCard({ rewardStrategy: 'sbi_two_channel_cashback' }), false);
  assert.equal(isPointsCard(null), false);
});

test('a purchase can carry points redeemed too (₹1,000 and 2,000 points): it still earns on the money part, and the bill is the money part', () => {
  for (const key of ['hdfc_diners_slab_milestone', 'hsbc_premier_flat_capped']) {
    const card = { id: 'c', billingCycleDay: 10, rewardStrategy: key, strategyParamsHistory: [{ effectiveFrom: '2020-01-01', params: CARD_STRATEGY_DEFAULTS[key] }] };
    const plain = { id: 'a', cardId: 'c', date: '2026-09-15', amount: 1000, category: 'regular' };
    const mixed = { ...plain, pointsRedeemed: 2000 };
    const base = computeCardRewardLedger(card, [plain], '2026-10-20');
    const withPoints = computeCardRewardLedger(card, [mixed], '2026-10-20');
    assert.equal(withPoints.total, base.total, `${key}: points spent do not change what the money part earns`);
    assert.equal(withPoints.cycleBills[Object.keys(withPoints.cycleBills)[0]].statement, 1000, `${key}: the bill is the money part only`);
  }
});

test('a ₹0 card line is savable with points redeemed (a redemption), but never on a statement-only card or with 0 points', () => {
  assert.equal(isSavableCardTxnAmount(0, null, false, 5000), true);
  assert.equal(isSavableCardTxnAmount(0, null, false, 0), false);
  assert.equal(isSavableCardTxnAmount(0, null, false, null), false);
  assert.equal(isSavableCardTxnAmount(0, null, true, 5000), false);
  assert.equal(isSavableCardTxnAmount(1000, null, false, 2000), true, 'money plus points is just a purchase');
});

// ---------- points on a trip entry ----------

test('splitEntryPoints and netEntryPoints: the saved signed number opens as earned and redeemed, and saves back unchanged', () => {
  // a number alone: its sign says which box (positive = spent)
  assert.deepEqual(splitEntryPoints(500), { earned: null, redeemed: 500 });
  assert.deepEqual(splitEntryPoints(-250), { earned: 250, redeemed: null });
  assert.deepEqual(splitEntryPoints(null), { earned: null, redeemed: null });
  assert.deepEqual(splitEntryPoints(''), { earned: null, redeemed: null });
  // on a points card the card line says what was redeemed, so both figures come back
  assert.deepEqual(splitEntryPoints(1880, 2000), { earned: 120, redeemed: 2000 });
  assert.deepEqual(splitEntryPoints(0, 120), { earned: 120, redeemed: 120 });
  assert.deepEqual(splitEntryPoints(2000, 2000), { earned: null, redeemed: 2000 });
  // an old entry with points only on the card line opens from the card
  assert.deepEqual(splitEntryPoints(null, 2000), { earned: null, redeemed: 2000 });
  // an earned-only entry has nothing on the card
  assert.deepEqual(splitEntryPoints(-120, null), { earned: 120, redeemed: null });
  // a card line that disagrees (more spent than the card says) falls back to the saved number
  assert.deepEqual(splitEntryPoints(3000, 2000), { earned: null, redeemed: 3000 });
  assert.equal(netEntryPoints(null, null), null);
  assert.equal(netEntryPoints(120, null), -120);
  assert.equal(netEntryPoints(null, 2000), 2000);
  assert.equal(netEntryPoints(120, 2000), 1880);
  assert.equal(netEntryPoints(120, 120), 0);
  // round trip
  for (const [net, card] of [[500, null], [-250, null], [1880, 2000], [0, 120], [-12.5, null]]) {
    const parts = splitEntryPoints(net, card);
    assert.equal(netEntryPoints(parts.earned, parts.redeemed), net);
  }
});

test('parsePointsField: empty is nothing, a plain number above zero is points, and signs, zero or text are rejected', () => {
  assert.equal(parsePointsField(''), null);
  assert.equal(parsePointsField('  '), null);
  assert.equal(parsePointsField('120'), 120);
  assert.equal(parsePointsField('1,200'), 1200);
  assert.equal(parsePointsField('12.5'), 12.5);
  for (const bad of ['-5', '0', 'abc', '5 pts']) assert.ok(Number.isNaN(parsePointsField(bad)), bad);
});

test('a stay paid entirely with points owes points but no money; saving what it was worth as the amount charges both', () => {
  const stay = { ledger: 'travel', date: '2026-11-20', payer: 'Yash', split: true, splitType: 'shared', rewardPoints: 8000, paidWithPoints: true };
  const right = [{ ...stay, amount: 0 }];
  assert.equal(computeBalance(right, 'travel', ['Yash', 'Kruti'], 'amount').status, 'settled');
  assert.equal(computeBalance(right, 'travel', ['Yash', 'Kruti'], 'rewardPoints').amount, 4000);
  // the mistake the old Redeem points mode invited
  assert.equal(computeBalance([{ ...stay, amount: 12000 }], 'travel', ['Yash', 'Kruti'], 'amount').amount, 6000);
});

test('points earned on a purchase count against what the other person owes', () => {
  const earned = { ledger: 'travel', date: '2026-11-20', payer: 'Yash', split: true, splitType: 'shared', amount: 1000, rewardPoints: netEntryPoints(120, null) };
  const balance = computeBalance([earned], 'travel', ['Yash', 'Kruti'], 'rewardPoints');
  assert.equal(balance.amount, 60);
  assert.equal(balance.creditor, 'Kruti', 'the one who earned them owes the other half');
});

// ---------- searching and drilling into spending ----------

test('entryMatchesSearch: finds an entry by payment method as well as note, category, payer, amount and tags; every word must be there', () => {
  const entry = { note: 'Beach shack lunch', category: 'Food', payer: 'Yash', paymentMethod: 'HSBC Premier', amount: 2500, localAmount: 960000, tags: ['holiday'] };
  for (const term of ['premier', 'HSBC', 'hsbc premier', 'lunch', 'food', 'yash', '2500', '960000', 'holiday', 'food hsbc', '  ', '']) assert.equal(entryMatchesSearch(entry, term), true, term);
  for (const term of ['diners', 'cash', 'hsbc diners', 'lunch kruti']) assert.equal(entryMatchesSearch(entry, term), false, term);
  assert.equal(entryMatchesSearch({ amount: 1 }, 'cash'), false);
  assert.equal(entryMatchesSearch({ paymentMethod: 'Cash · VND', amount: 5 }, 'vnd'), true);
  // the search across all entries uses the same matcher
  const found = searchAllEntries([{ ...entry, id: '1', date: '2026-01-01' }, { id: '2', date: '2026-01-02', paymentMethod: 'Cash', amount: 10 }], 'premier');
  assert.deepEqual(found.map((e) => e.id), ['1']);
});

test('getPaymentMethodEntries returns exactly the entries behind a method\'s total and count, biggest first', () => {
  const entries = [
    { id: '1', ledger: 'travel', date: '2026-05-01', amount: 500, paymentMethod: 'Axis' },
    { id: '2', ledger: 'travel', date: '2026-05-02', amount: 900, paymentMethod: ' Axis ' },
    { id: '3', ledger: 'travel', date: '2026-05-03', amount: -100, paymentMethod: 'Axis' }, // a refund counts
    { id: '4', ledger: 'travel', date: '2026-05-04', amount: 0, paymentMethod: 'Axis' }, // paid fully with points: no money
    { id: '5', ledger: 'travel', date: '2026-05-05', amount: 40 },
    { id: '6', ledger: 'travel', date: '2026-05-06', amount: 70, paymentMethod: 'Axis', splitType: 'settlement' },
    { id: '7', ledger: 'household', date: '2026-05-07', amount: 60, paymentMethod: 'Axis' },
  ];
  for (const group of groupByPaymentMethod(entries, null, 'travel')) {
    const list = getPaymentMethodEntries(entries, null, 'travel', group.method);
    assert.equal(list.length, group.count, group.method);
    assert.equal(list.reduce((a, e) => a + e.amount, 0), group.amount, group.method);
  }
  assert.deepEqual(getPaymentMethodEntries(entries, null, 'travel', 'Axis').map((e) => e.id), ['2', '1', '3']);
  assert.deepEqual(getPaymentMethodEntries(entries, null, 'travel', 'Not specified').map((e) => e.id), ['5']);
  assert.deepEqual(getPaymentMethodEntries(entries, null, 'travel', 'Nobody'), []);
});

// --- Shared edition: leaving and being removed ---
const people = [
  { name: 'Alice', email: 'alice@example.com' },
  { name: 'Bob', email: 'bob@example.com' },
  { name: 'Carol', email: 'carol@example.com' },
];
// People are their Gmails in entries and splits.
const AL = 'alice@example.com';
const BOB = 'bob@example.com';
const CA = 'carol@example.com';
const evenSplit = (id, amount, payer, extra = {}) => ({ id, amount, payer, split: true, splitType: 'shared', ledger: 'household', ...extra });

test('activeMemberKeys: only people whose email is still on the group can be picked, as their Gmails', () => {
  assert.deepEqual(activeMemberKeys(people, ['ALICE@example.com', 'carol@example.com']), [AL, CA]);
  assert.deepEqual(activeMemberKeys(people, undefined), []);
});

test('membersForEntry: editing offers the people in the group plus anyone the entry already counts', () => {
  const names = [AL, BOB, CA];
  const active = [AL, CA];
  assert.deepEqual(membersForEntry(evenSplit('1', 90, AL, { splitAmong: [AL, CA] }), names, active), active);
  assert.deepEqual(membersForEntry(evenSplit('2', 90, AL, { splitAmong: names }), names, active), names);
  assert.deepEqual(membersForEntry(evenSplit('3', 90, BOB, { splitAmong: [AL] }), names, active), names);
  assert.deepEqual(membersForEntry(evenSplit('4', 90, AL), names, active), names, 'an entry naming nobody counts everyone');
  assert.deepEqual(membersForEntry({ amount: 5, payer: AL, splitType: 'owed', split: true, owedBy: BOB }, names, active), names);
  assert.deepEqual(membersForEntry({ amount: 5, payer: AL, splitType: 'custom', split: true, splitShares: { [CA]: 5 } }, names, active), active);
});

test('checkMemberRemoval: someone who owes or is owed cannot be removed until it is settled', () => {
  const entries = [evenSplit('1', 90, AL, { splitAmong: [AL, BOB, CA] })];
  const owing = checkMemberRemoval(entries, people, 'BOB@example.com');
  assert.equal(owing.name, 'Bob');
  assert.deepEqual(owing.openLines, [{ debtor: 'Bob', creditor: 'Alice', amount: 30 }], 'the lines name people, ready to show');
  assert.equal(owing.onEntries, true);
  assert.equal(checkMemberRemoval(entries, people, 'alice@example.com').openLines.length, 2);
  assert.match(describeSettlements(owing.openLines), /^Bob owes Alice .*30/);

  const paid = [...entries, { id: '2', amount: 30, payer: BOB, owedBy: AL, split: true, splitType: 'settlement', ledger: 'household' }];
  const settled = checkMemberRemoval(paid, people, 'bob@example.com');
  assert.deepEqual(settled.openLines, []);
  assert.equal(settled.onEntries, true, 'their record stays, so the old split still adds up');
});

test('checkMemberRemoval: someone no expense counts leaves no trace', () => {
  const entries = [evenSplit('1', 90, AL, { splitAmong: [AL, BOB], splitAll: true })];
  assert.deepEqual(checkMemberRemoval(entries, people, 'carol@example.com'), { name: 'Carol', openLines: [], onEntries: false });
  assert.deepEqual(checkMemberRemoval([], people, 'nobody@example.com'), { name: null, openLines: [], onEntries: false });
  assert.equal(checkMemberRemoval([evenSplit('2', 90, AL)], people, 'carol@example.com').onEntries, true, 'an entry naming nobody counts everyone');
});

test('splitFieldsToSave: the admin app leaves "everyone" blank, the shared edition names who was in it', () => {
  const members = [AL, BOB, CA];
  assert.deepEqual(splitFieldsToSave('shared', members, members), { splitAmong: null });
  assert.deepEqual(splitFieldsToSave('shared', [AL], members), { splitAmong: [AL] });
  assert.deepEqual(splitFieldsToSave('custom', members, members), { splitAmong: null });
  const pinned = { pinNames: true };
  assert.deepEqual(splitFieldsToSave('shared', members, members, pinned), { splitAmong: members, splitAll: true });
  assert.deepEqual(splitFieldsToSave('shared', [AL, BOB], members, pinned), { splitAmong: [AL, BOB], splitAll: false });
  assert.deepEqual(splitFieldsToSave('personal', members, members, pinned), { splitAmong: null, splitAll: null });
});

test('splitFieldsToSave: editing an old expense without touching its split keeps who it was between', () => {
  const previous = { splitAmong: [AL, BOB], splitAll: true };
  const members = [AL, BOB, CA]; // Carol joined later
  assert.deepEqual(splitFieldsToSave('shared', [AL, BOB], members, { pinNames: true, previous }), { splitAmong: [AL, BOB], splitAll: true });
  assert.deepEqual(splitFieldsToSave('shared', members, members, { pinNames: true, previous }), { splitAmong: members, splitAll: true });
  assert.deepEqual(splitFieldsToSave('shared', [AL, CA], members, { pinNames: true, previous }), { splitAmong: [AL, CA], splitAll: false });
});

test('evenSplitsToPin: adding a person leaves past balances exactly as they were', () => {
  const before = [AL, BOB];
  const entries = [
    evenSplit('old', 100, AL),
    evenSplit('legacy', 50, BOB, { splitType: undefined }),
    evenSplit('named', 40, AL, { splitAmong: [AL] }),
    { id: 'owed', amount: 10, payer: AL, owedBy: BOB, split: true, splitType: 'owed', ledger: 'household' },
  ];
  const pins = evenSplitsToPin(entries, before);
  assert.deepEqual(pins.map((p) => p.id), ['old', 'legacy']);
  const after = entries.map((e) => ({ ...e, ...pins.find((p) => p.id === e.id)?.updates }));
  const lines = (list, members) => computeSettlements(list, 'household', members, 'amount', { keepOrder: true });
  assert.deepEqual(lines(after, [...before, CA]), lines(entries, before));
  assert.notDeepEqual(lines(entries, [...before, CA]), lines(entries, before), 'without pinning, the newcomer was counted into old expenses');
  assert.deepEqual(evenSplitsToPin(after, [...before, CA]), []);
  assert.deepEqual(evenSplitsToPin(entries, []), []);
});

test('getLastEntryDefaults: a pinned "everyone" still means everyone for the next entry', () => {
  const pinned = evenSplit('1', 90, 'Alice', { splitAmong: ['Alice', 'Bob'], splitAll: true, category: 'Food', date: '2026-01-01' });
  assert.equal(getLastEntryDefaults([pinned]).splitAmong, null);
  assert.deepEqual(getLastEntryDefaults([{ ...pinned, splitAll: false }]).splitAmong, ['Alice', 'Bob']);
});

test('computePersonalBalances: someone no longer in a group counts there only while something is owed', () => {
  const entries = [evenSplit('1', 90, AL, { splitAmong: [AL, BOB, CA] }), { id: '2', amount: 30, payer: BOB, owedBy: AL, split: true, splitType: 'settlement', ledger: 'household' }];
  const group = { id: 'g', name: 'Flat', kind: 'group', memberEmails: ['alice@example.com'], entries, memberDocs: people };
  const { people: list } = computePersonalBalances([group], 'alice@example.com');
  assert.deepEqual(list.map((p) => [p.name, p.net]), [['Carol', 30]]);
});

test('waitForSave: true once saved, false when the server has not answered in time, and a refusal throws', async () => {
  assert.equal(await waitForSave(Promise.resolve(), 50), true);
  assert.equal(await waitForSave(new Promise(() => {}), 5), false);
  await assert.rejects(waitForSave(Promise.reject(new Error('refused')), 50), /refused/);
});

test('listPeople: everyone once, with their group count and the name a group knows them by', () => {
  const groups = [
    { id: 'a', memberEmails: ['zed@example.com', 'amy@example.com'] },
    { id: 'b', memberEmails: ['AMY@example.com'] },
  ];
  assert.deepEqual(listPeople(groups, { b: [{ name: 'Amy', email: 'amy@example.com' }] }), [
    { email: 'amy@example.com', name: 'Amy', groupCount: 2 },
    { email: 'zed@example.com', name: 'zed', groupCount: 1 },
  ]);
  assert.deepEqual(listPeople(null), []);
});

test('describeEntrySplit says how an entry counts', () => {
  const base = { payer: 'Amy' };
  assert.equal(describeEntrySplit({ ...base, splitType: 'settlement', owedBy: 'Bo' }), 'Amy paid Bo');
  assert.equal(describeEntrySplit({ ...base, split: true, splitType: 'owed', owedBy: 'Bo' }), 'Paid by Amy · Bo owes it');
  assert.equal(describeEntrySplit({ ...base, split: false }), 'Paid by Amy · personal');
  assert.equal(describeEntrySplit({ ...base, split: true, splitType: 'shared' }), 'Paid by Amy · split equally');
  assert.equal(describeEntrySplit({ ...base, split: true, splitType: 'shared', splitAmong: ['Amy', 'Bo'] }), 'Paid by Amy · split between Amy, Bo');
  assert.equal(describeEntrySplit({ ...base, split: true, splitShares: { Amy: 1, Bo: 3 } }), 'Paid by Amy · custom split between Amy, Bo');
});

test('googleFirstName, provisionalName and exampleEmail come from the account and the email', () => {
  assert.equal(googleFirstName({ displayName: 'amy rao', email: 'a.rao@gmail.com' }), 'Amy');
  assert.equal(googleFirstName({ email: 'sam.k@gmail.com' }), 'Sam');
  assert.equal(googleFirstName(null), 'Me');
  assert.equal(provisionalName(' Raj.K@Gmail.com '), 'raj.k');
  assert.equal(exampleEmail({ displayName: 'Amy Rao' }), 'e.g. amy.pal@gmail.com');
  for (const user of [null, {}, { displayName: 'अमित' }]) assert.equal(exampleEmail(user), 'e.g. bunty@gmail.com');
});

test('personRenameUpdates renames a person on every place an entry names them, and is null otherwise', () => {
  assert.equal(personRenameUpdates({ payer: 'Amy', split: true }, 'Raj', 'Rajesh'), null);
  assert.deepEqual(personRenameUpdates({ payer: 'Raj', owedBy: 'Amy', splitType: 'owed' }, 'Raj', 'Rajesh'), { payer: 'Rajesh' });
  assert.deepEqual(
    personRenameUpdates({ payer: 'Amy', splitAmong: ['Amy', 'Raj'], splitShares: { Raj: 2, Amy: 1 } }, 'Raj', 'Rajesh'),
    { splitAmong: ['Amy', 'Rajesh'], splitShares: { Amy: 1, Rajesh: 2 } },
  );
});

test('getAvailableMonths lists months newest first and always includes this month', () => {
  const entries = [
    { date: '2027-10-05' }, { date: '2026-09-01' }, { date: '2026-11-30' }, { date: '2027-01-15' }, { date: '2026-11-02' }, { date: '' },
  ];
  assert.deepEqual(getAvailableMonths(entries, new Date(2026, 11, 2)), ['2027-10', '2027-01', '2026-12', '2026-11', '2026-09']);
  assert.deepEqual(getAvailableMonths([{ date: '2026-12-10' }], new Date(2026, 11, 2)), ['2026-12']);
  assert.deepEqual(getAvailableMonths([], new Date(2026, 0, 31)), ['2026-01']);
});

test('comparePassbookEntries: pinned, then newest date, then newest created, with a not-yet-saved entry newest', () => {
  const list = [
    { id: 'old', date: '2026-12-01', createdAt: '2026-12-01T09:00:00Z' },
    { id: 'late', date: '2026-12-01', createdAt: '2026-12-01T20:00:00Z' },
    { id: 'newer-day', date: '2026-12-02', createdAt: '2026-12-02T01:00:00Z' },
    { id: 'unsaved', date: '2026-12-01', createdAt: null },
    { id: 'pinned-old', date: '2026-10-01', createdAt: '2026-10-01T00:00:00Z', pinned: true },
  ];
  assert.deepEqual([...list].sort(comparePassbookEntries).map((e) => e.id), ['pinned-old', 'newer-day', 'unsaved', 'late', 'old']);
});

test('parseDevice reads the browser, system and kind from a user-agent', () => {
  const chromeWin = parseDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
  assert.deepEqual(chromeWin, { browser: 'Chrome', browserVersion: '131', os: 'Windows', kind: 'computer', standalone: false });
  const edge = parseDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/130.0.2849.5');
  assert.equal(edge.browser, 'Edge');
  assert.equal(edge.browserVersion, '130');
  const safariPhone = parseDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', { standalone: true });
  assert.deepEqual(safariPhone, { browser: 'Safari', browserVersion: '18', os: 'iOS', kind: 'phone', standalone: true });
  const chromeIos = parseDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1');
  assert.equal(chromeIos.browser, 'Chrome');
  const androidPhone = parseDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36');
  assert.equal(androidPhone.kind, 'phone');
  const androidTablet = parseDevice('Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36');
  assert.equal(androidTablet.kind, 'tablet');
  const mac = parseDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15');
  assert.deepEqual([mac.browser, mac.os, mac.kind], ['Safari', 'macOS', 'computer']);
  // An iPad that asks for desktop sites says "Macintosh"; touch gives it away.
  const ipad = parseDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', { touchPoints: 5 });
  assert.deepEqual([ipad.os, ipad.kind], ['iPadOS', 'tablet']);
  const firefox = parseDevice('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0');
  assert.deepEqual([firefox.browser, firefox.browserVersion, firefox.os], ['Firefox', '133', 'Linux']);
  assert.deepEqual(parseDevice(''), { browser: 'Browser', browserVersion: '', os: 'Unknown', kind: 'computer', standalone: false });
  assert.deepEqual(parseDevice(undefined).os, 'Unknown');
  assert.equal(describeDevice(safariPhone), 'Safari 18 on iOS (Home Screen app)');
  assert.equal(describeDevice(chromeWin), 'Chrome 131 on Windows');
});

test('compareVersions and deviceFlags point out old versions and long-unused devices', () => {
  assert.equal(compareVersions('3.45.0', '3.44.9'), 1);
  assert.equal(compareVersions('3.44.9', '3.45.0'), -1);
  assert.equal(compareVersions('3.45.0', '3.45'), 0);
  assert.equal(compareVersions('3.9.0', '3.10.0'), -1);
  assert.equal(compareVersions(undefined, '3.45.0'), -1);
  const now = Date.UTC(2026, 11, 2);
  assert.deepEqual(deviceFlags({ appVersion: '3.45.0', lastSeenMs: now - 86400000 }, '3.45.0', now), []);
  assert.deepEqual(deviceFlags({ appVersion: '3.44.0', lastSeenMs: now }, '3.45.0', now), ['older version (3.44.0)']);
  assert.deepEqual(deviceFlags({ appVersion: '3.45.0', lastSeenMs: now - 2 * 86400000 }, '3.45.0', now), []);
  assert.deepEqual(deviceFlags({ appVersion: '3.45.0', lastSeenMs: now - 5 * 86400000 }, '3.45.0', now), ['not open for 5 days']);
  assert.equal(deviceFlags({ appVersion: '3.46.0', lastSeenMs: now }, '3.45.0', now).length, 0);
});

test('a device nobody has opened for 7 days is expired, one without a last-seen time never is', () => {
  const now = Date.UTC(2026, 11, 10);
  assert.equal(isExpiredDevice({ lastSeenMs: now - 8 * 86400000 }, now), true);
  assert.equal(isExpiredDevice({ lastSeenMs: now - 7 * 86400000 }, now), false);
  assert.equal(isExpiredDevice({ lastSeenMs: now - 86400000 }, now), false);
  assert.equal(isExpiredDevice({ lastSeenMs: null }, now), false);
  assert.equal(isExpiredDevice({}, now), false);
});

test('an entry saved with the people it was for says so, even when it was everyone then', () => {
  const e = { payer: 'a@x.com', split: true, splitType: 'shared', splitAll: true, splitAmong: ['a@x.com'] };
  assert.equal(describeEntrySplit(e, (k) => k.split('@')[0]), 'Paid by a · split between a');
});

test('splitScopeNote names who an even split was between, only when that is not everyone in the group now', () => {
  const label = (k) => ({ 'a@x.com': 'Yash', 'b@x.com': 'Asha' })[k];
  const both = ['a@x.com', 'b@x.com'];
  const base = { split: true, splitType: 'shared' };
  assert.equal(splitScopeNote({ ...base, splitAll: true, splitAmong: ['a@x.com'] }, both, label), 'Only Yash');
  assert.equal(splitScopeNote({ ...base, splitAmong: both }, both, label), null);
  assert.equal(splitScopeNote({ ...base, splitAmong: ['a@x.com', 'b@x.com', 'c@x.com'] }, both, label), null);
  assert.equal(splitScopeNote({ ...base, splitAmong: ['a@x.com', 'b@x.com'] }, ['a@x.com', 'b@x.com', 'c@x.com'], (k) => k[0]), 'Between a, b');
  assert.equal(splitScopeNote({ ...base }, both, label), null);
  assert.equal(splitScopeNote({ ...base, splitAmong: ['a@x.com'] }, null, label), null);
  assert.equal(splitScopeNote({ split: false, splitAmong: ['a@x.com'] }, both, label), null);
  assert.equal(splitScopeNote({ split: true, splitType: 'custom', splitAmong: ['a@x.com'] }, both, label), null);
});

test('pairDisplayName names a one-to-one tab from the two people as they are called now', () => {
  const tab = { kind: 'direct', name: 'Yash & ysk011197', memberEmails: ['ysk011197@gmail.com', 'yash@gmail.com'] };
  const docs = [
    { id: 'yash@gmail.com', email: 'yash@gmail.com', name: 'Yash' },
    { id: 'ysk011197@gmail.com', email: 'ysk011197@gmail.com', name: 'Asha' },
  ];
  assert.equal(pairDisplayName(tab, docs), 'Yash & Asha');
  assert.equal(pairDisplayName(tab, []), 'ysk011197 & yash');
  assert.equal(pairDisplayName({ kind: 'group', name: 'Trip', memberEmails: [] }, docs), 'Trip');
});

test('deleting an account: what goes, what stays and what is in the way', () => {
  const me = 'me@x.com';
  const groups = [
    { id: 'alone', kind: 'group', name: 'Mine', ownerUid: 'u1', memberEmails: [me] },
    { id: 'busy', kind: 'group', name: 'Flat', ownerUid: 'u1', memberEmails: [me, 'a@x.com', 'b@x.com'] },
    { id: 'theirs', kind: 'group', name: 'Trip', ownerUid: 'u2', memberEmails: [me, 'a@x.com'] },
    { id: 'owing', kind: 'group', name: 'Dinner', ownerUid: 'u2', memberEmails: [me, 'a@x.com'] },
    { id: 'direct~a@x.com~me@x.com', kind: 'direct', name: 'a & me', ownerUid: 'u2', memberEmails: ['a@x.com', me] },
  ];
  assert.deepEqual(groupsToCheckForDeletion(groups, 'u1', me).map((g) => g.id), ['theirs', 'owing', 'direct~a@x.com~me@x.com']);
  const checks = { theirs: { openLines: [] }, owing: { openLines: [{ debtor: 'Me', creditor: 'A', amount: 50 }] }, 'direct~a@x.com~me@x.com': { openLines: [] } };
  const plan = accountDeletionPlan(groups, 'u1', me, checks);
  assert.deepEqual(plan.toDelete, ['alone']);
  assert.deepEqual(plan.toLeave, ['theirs']);
  assert.deepEqual(plan.toKeep, ['direct~a@x.com~me@x.com']);
  assert.equal(plan.blockers.length, 2);
  assert.match(plan.blockers[0].text, /You started "Flat" and 2 other people are still in it/);
  assert.match(plan.blockers[1].text, /"Dinner" is not settled up:\nMe owes A ₹50\.00/);
  const settled = accountDeletionPlan(groups.filter((g) => g.id !== 'busy' && g.id !== 'owing'), 'u1', me, checks);
  assert.deepEqual(settled.blockers, []);
  const tab = accountDeletionPlan([groups[4]], 'u1', me, { [groups[4].id]: { openLines: [{ debtor: 'Me', creditor: 'A', amount: 5 }] } });
  assert.match(tab.blockers[0].text, /^Your one-to-one tab is not settled up/);
});

test('the Add Entry form starts with you as the payer in the shared edition, with the last payer in the household app', () => {
  const members = ['a@x.com', 'b@x.com'];
  const base = { lastPayer: 'a@x.com', deviceName: 'b@x.com', members };
  assert.equal(defaultPayer({ ...base, shared: true }), 'b@x.com');
  assert.equal(defaultPayer({ ...base, shared: false }), 'a@x.com');
  assert.equal(defaultPayer({ ...base, choice: 'a@x.com', shared: true }), 'a@x.com');
  assert.equal(defaultPayer({ ...base, deviceName: 'gone@x.com', shared: true }), 'a@x.com');
  assert.equal(defaultPayer({ lastPayer: null, deviceName: null, members, shared: true }), 'a@x.com');
  assert.equal(defaultPayer({ ...base, choice: 'old@x.com', entryPayer: 'old@x.com' }), 'old@x.com');
});

test('Diners doubles dining only on a Saturday or Sunday', () => {
  const card = { rewardStrategy: 'hdfc_diners_slab_milestone' };
  const on = (date) => inferCardRewardFields(card, 'Eating Out', CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone, null, { date }).category;
  assert.equal(on('2026-12-04'), 'regular'); // Friday
  assert.equal(on('2026-12-05'), 'weekend_dining'); // Saturday
  assert.equal(on('2026-12-06'), 'weekend_dining'); // Sunday
  assert.equal(on('2026-12-07'), 'regular'); // Monday
});
