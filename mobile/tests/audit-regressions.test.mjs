import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHsbcPremierCycleReward,
  getCardDueCycle,
  computeCardDueReminders,
  computeCardRewardLedger,
  computeStatementSummaries,
  computeMonthForecast,
  computePersonalBalances,
  customSharePortions,
  getCategoryMoMComparison,
  parseAmountInput,
  computeMemberTotalsForPeriod,
  groupByCategory,
  groupByPaymentMethod,
  householdShareEntries,
  toCsv,
  CARD_STRATEGY_DEFAULTS,
} from '../lib/utils.js';
import { withMarkupRate } from '../lib/forex.js';
import { limitResetText } from '../lib/errorReporting.js';
import { computeTax, parseTransactions, computeReturns } from '../lib/portfolioLedger.js';
import { buildNavByCode, computePortfolio, computeSyncStatus, portfolioForBackup, computeBenchmarkTable, holdingsToCsv } from '../lib/portfolio.js';
import { assetOf, computeFees, isRegularPlan, parseFundInfo, checkTargets, slabPctForOwner } from '../lib/portfolioInsights.js';
import { changeSince, monthRecord } from '../lib/netWorth.js';
import { spendByMonth } from '../lib/health.js';
import { parseCrypto } from '../lib/crypto.js';
import { goalProgress } from '../lib/goals.js';
import { checkPolicy } from '../lib/insurance.js';
import { periodReturn } from '../lib/gainsReport.js';
import { finishHomeScreenSignIn, PENDING_KEY } from '../lib/googleRedirect.js';

test('HSBC Premier carry uses exact integer paise so ₹100.10×3 + ₹99.70 earns 4 units', () => {
  const params = { ...CARD_STRATEGY_DEFAULTS.hsbc_premier };
  const txns = [
    { id: '1', date: '2026-10-02', amount: 100.1 },
    { id: '2', date: '2026-10-03', amount: 100.1 },
    { id: '3', date: '2026-10-04', amount: 100.1 },
    { id: '4', date: '2026-10-05', amount: 99.7 },
  ];
  const res = computeHsbcPremierCycleReward(params, txns, {});
  assert.equal(res.totalReward, 4 * params.baseRate);
  assert.equal(res.carryOut, 0);
});

test('dueDateOffsetDays null or empty falls back to 20 days instead of 0', () => {
  const base = getCardDueCycle({ billingCycleDay: 1, dueDateOffsetDays: 20 }, '2026-10-15');
  assert.equal(getCardDueCycle({ billingCycleDay: 1, dueDateOffsetDays: null }, '2026-10-15').dueDate, base.dueDate);
  assert.equal(getCardDueCycle({ billingCycleDay: 1, dueDateOffsetDays: '' }, '2026-10-15').dueDate, base.dueDate);
  assert.equal(getCardDueCycle({ billingCycleDay: 1, dueDateOffsetDays: 0 }, '2026-10-15').dueDate, base.cycleEnd);
});

test('computeCardDueReminders suppresses cycles confirmed at ₹0 or credit', () => {
  const card = { id: 'c1', name: 'Test Card', billingCycleDay: 1, dueDateOffsetDays: 10, rewardStrategy: 'sbi_two_channel_cashback' };
  const txns = [{ id: 't1', cardId: 'c1', date: '2026-09-10', amount: 5000 }];
  const cycles = [{ cardId: 'c1', cycleStart: '2026-09-01', billConfirmedAt: '2026-10-02', actualBillAmount: 0 }];
  assert.deepEqual(computeCardDueReminders([card], txns, cycles, '2026-10-08', 5), []);
});

test('computeStatementSummaries fingerprint changes when zero-fee forex flag toggles', () => {
  const card = { id: 'live', rewardStrategy: 'hsbc_tiered_cashback_aggregate', billingCycleDay: 1, strategyParamsHistory: [{ effectiveFrom: '2000-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate }] };
  const domestic = [{ id: 't1', cardId: 'live', date: '2026-09-10', amount: 10000 }];
  const zeroFeeForex = [{ id: 't1', cardId: 'live', date: '2026-09-10', amount: 10000, forex: { pct: 0, markup: 0, gst: 0 } }];
  const s1 = computeStatementSummaries(card, domestic, '2026-10-15')[0];
  const s2 = computeStatementSummaries(card, zeroFeeForex, '2026-10-15')[0];
  assert.notEqual(s1.fingerprint, s2.fingerprint);
  assert.notEqual(s1.reward, s2.reward);
});

test('computeCardRewardLedger keeps historical quarterly milestone bonuses when later rule removes target', () => {
  const card = {
    id: 'd1',
    rewardStrategy: 'hdfc_diners_slab_milestone',
    billingCycleDay: 1,
    strategyParamsHistory: [
      { effectiveFrom: '2026-01-01', params: { ...CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone, quarterlyMilestoneTarget: 400000, quarterlyMilestoneBonus: 10000 } },
      { effectiveFrom: '2026-07-01', params: { ...CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone, quarterlyMilestoneTarget: null, quarterlyMilestoneBonus: null } },
    ],
  };
  const txns = [{ id: 't1', cardId: 'd1', date: '2026-02-10', amount: 450000 }];
  const ledger = computeCardRewardLedger(card, txns, '2026-08-15');
  assert.ok(ledger.lumps.some((l) => l.kind === 'milestone' && l.amount === 10000));
});

test('computeMonthForecast skips off-cadence yearly and expired recurring rules', () => {
  const rules = [
    { id: 'monthly', active: true, frequency: 'monthly', amount: 1000, createdAt: '2026-01-01' },
    { id: 'yearly-off', active: true, frequency: 'yearly', amount: 12000, createdAt: '2026-01-01' },
    { id: 'expired', active: true, frequency: 'monthly', amount: 5000, createdAt: '2026-01-01', endDate: '2026-05-01' },
  ];
  const forecast = computeMonthForecast([], rules, {}, '2026-08-15');
  assert.equal(forecast.remainingCommitted, 1000);
});

test('customSharePortions matches member keys case-insensitively', () => {
  assert.deepEqual(customSharePortions(1000, { asha: 1, BELA: 3 }, ['Asha', 'Bela']), { Asha: 250, Bela: 750 });
});

test('computePersonalBalances matches memberEmails case-insensitively for zero-balance active members', () => {
  const res = computePersonalBalances(
    [{ id: 'g1', name: 'Flat', kind: 'group', memberEmails: ['Bob@Example.com', 'alice@example.com'], entries: [], memberDocs: [{ email: 'alice@example.com', name: 'Alice' }, { email: 'bob@example.com', name: 'Bob' }] }],
    'alice@example.com',
  );
  assert.equal(res.people.length, 1);
  assert.equal(res.people[0].email, 'bob@example.com');
});

test('getCategoryMoMComparison includes categories dropped to zero this month', () => {
  const entries = [{ ledger: 'household', date: '2026-09-10', category: 'Travel', amount: 2000 }];
  const mom = getCategoryMoMComparison(entries, '2026-10', 'household');
  const travel = mom.find((c) => c.category === 'Travel');
  assert.ok(travel);
  assert.equal(travel.amount, 0);
  assert.equal(travel.prevAmount, 2000);
  assert.equal(travel.diff, -2000);
});

test('parseAmountInput never returns -0', () => {
  assert.ok(Object.is(parseAmountInput('-0', { allowNegative: true }), 0));
});

test('computeMemberTotalsForPeriod excludes cash spend on travel ledger', () => {
  const entries = [
    { ledger: 'travel', date: '2026-10-01', amount: 1000, payer: 'A', split: true, splitType: 'shared', paymentMethod: 'Card', isWithdrawal: true },
    { ledger: 'travel', date: '2026-10-02', amount: 600, payer: 'A', split: true, splitType: 'shared', paymentMethod: 'Cash' },
  ];
  const totals = computeMemberTotalsForPeriod(entries, ['A', 'B'], { ledger: 'travel', monthKey: '2026-10' });
  assert.deepEqual(totals, { A: 0, B: 0 });
});

test('toCsv quotes cells containing carriage returns', () => {
  assert.equal(toCsv([{ note: 'a\rb' }]), 'note\n"a\rb"');
});

test('withMarkupRate normalizes null/undefined from to empty string', () => {
  assert.deepEqual(withMarkupRate([{ from: '', pct: 2 }], null, 3.5), [{ from: '', pct: 3.5 }]);
});

test('limitResetText stays exact across US Pacific DST transitions', () => {
  const local = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const said = (iso) => limitResetText(new Date(iso)).replace(' tomorrow', '');
  // Spring forward: 2026-03-08 switches from PST (-8) to PDT (-7).
  assert.equal(said('2026-03-08T08:30:00Z'), local('2026-03-09T07:00:00Z'));
  // Fall back: 2026-11-01 switches from PDT (-7) to PST (-8).
  assert.equal(said('2026-11-01T08:30:00Z'), local('2026-11-02T08:00:00Z'));
});

test('finishHomeScreenSignIn rejects future pending timestamps', () => {
  const win = {
    __googleReturn: 'state=s&id_token=h.e30.s',
    localStorage: {
      getItem: (k) => (k === PENDING_KEY ? JSON.stringify({ state: 's', nonce: 'n', at: 5000 }) : null),
      removeItem: () => {},
    },
  };
  assert.match(finishHomeScreenSignIn(win, 1000).error, /too long/);
});

test('computeTax offsets short-term losses against 15% slab before 12.5% long-term gains', () => {
  // 100 ST loss, 100 slab gain (15%), 100 otherLT gain (12.5%) -> best offset wipes slab first (12.5 + 4% cess = 13.0)
  const tax = computeTax({ equityST: -100, slab: 100, otherLT: 100, equityLT: 0 }, 15);
  assert.equal(Number(tax.toFixed(2)), 13);
});

test('parseTransactions rejects blank or null amount instead of turning it into ₹0', () => {
  const res = parseTransactions(
    { source: 'transactions', asOf: '2026-10-01', transactions: [{ key: 'f1', date: '2026-09-01', units: 10, amount: '' }] },
    { funds: [{ key: 'f1', short: 'Fund 1' }], today: '2026-10-10' },
  );
  assert.equal(res.ok, false);
});

test('buildNavByCode preserves STK_ scheme key when schemeCode field is missing', () => {
  const navs = buildNavByCode({ nav_STK_MY_STOCK_2026: { series: { '2026-10-01': 100 } } });
  assert.deepEqual(navs.STK_MY_STOCK, [['2026-10-01', 100]]);
});

test('portfolioForBackup keeps custom-coded stock price docs', () => {
  const backup = portfolioForBackup({
    catalog: { funds: [{ key: 's1', kind: 'stock', schemeCode: 'EQ_INFY' }] },
    nav_EQ_INFY_2026: { schemeCode: 'EQ_INFY', series: { '2026-10-01': 1500 } },
    nav_123456_2026: { schemeCode: '123456', series: { '2026-10-01': 50 } },
  });
  assert.ok('nav_EQ_INFY_2026' in backup);
  assert.ok(!('nav_123456_2026' in backup));
});

test('computePortfolio dayPct uses previous close value, not today value minus day', () => {
  const p = computePortfolio({
    funds: [{ key: 'f1', schemeCode: '1', name: 'F1', group: 'zerodha' }],
    snapshots: [{ date: '2026-10-01', positions: { f1: { units: 10, avgCost: 100 } } }],
    navByCode: { 1: [['2026-10-01', 100], ['2026-10-02', 90]] },
    trades: [{ fundKey: 'f1', kind: 'sell', date: '2026-10-02', units: 10, amount: 900 }],
  });
  // Held 10 units at prior close (₹1,000), fell ₹10/unit (-₹100) -> -10%, not -100%.
  assert.equal(Number(p.total.dayPct.toFixed(2)), -10);
});

test('computeBenchmarkTable respects custom benchmarkName', () => {
  const res = computeBenchmarkTable({
    rows: [{ key: 'f1', schemeCode: '10', name: 'F1', category: 'Equity' }],
    navByCode: { 10: [['2026-10-01', 100], ['2026-10-15', 105]], 99: [['2026-10-01', 100], ['2026-10-15', 102]] },
    benchmarkCode: '99',
    benchmarkName: 'Nifty 500',
  });
  assert.equal(res.table[0].index, 'Nifty 500');
});

test('holdingsToCsv protects against leading-whitespace formula injection', () => {
  const csv = holdingsToCsv([
    { name: ' =cmd()', owner: 'Yash', group: 'zerodha', amc: 'A', category: 'C', units: 1, avgCost: 1, cost: 1, nav: 1, navDate: '2026-10-01', value: 1, pnl: 0, pnlPct: 0, day: 0 },
  ]);
  assert.ok(csv.includes("' =cmd()"));
});

test('assetOf does not misclassify Indian Emerging Opportunities fund as international', () => {
  assert.equal(assetOf({ name: 'Mirae Asset Large & Midcap Emerging Opportunities', category: 'Equity' }, {}), 'equity');
  assert.equal(assetOf({ name: 'Edelweiss Emerging Markets Fund', category: 'Equity' }, {}), 'international');
});

test('parseFundInfo handles null fund entry without throwing', () => {
  const res = parseFundInfo({ asOf: '2026-10-01', funds: { f1: null } }, { funds: [{ key: 'f1', name: 'F1' }] });
  assert.equal(res.ok, false);
});

test('monthRecord updates when same-day breakdown parts change', () => {
  const rec = monthRecord({
    months: { '2026-10': { Yash: { d: '2026-10-15', v: 1000, p: { funds: 1000 } } } },
    totals: { Yash: 1000 },
    parts: { Yash: { funds: 600, debt: 400 } },
    today: '2026-10-15',
  });
  assert.ok(rec);
});

test('spendByMonth retains months with trip spending even without household entries', () => {
  const months = spendByMonth({
    household: [],
    travel: [{ id: 'e1', ledger: 'travel', tripId: 't1', date: '2026-09-10', amount: 1000, payer: 'A', split: true, splitType: 'shared' }],
    trips: [{ id: 't1', name: 'Trip', guests: [] }],
    members: ['A', 'B'],
    today: '2026-10-15',
    count: 2,
  });
  assert.equal(months.length, 1);
  assert.equal(months[0].month, '2026-09');
  assert.equal(months[0].trips, 1000);
});

test('parseCrypto accepts positive exponents and trims owner', () => {
  const res = parseCrypto(
    { source: 'crypto', owner: ' Yash ', asOf: '2026-10-01', usdtInr: 85, holdings: [{ asset: 'BTC', qty: '1e-2', priceUsdt: '1e5' }] },
    { people: ['Yash'], today: '2026-10-10' },
  );
  assert.equal(res.ok, true);
  assert.equal(res.owner, 'Yash');
});

test('goalProgress returns 0 pct instead of NaN when target is 0', () => {
  const res = goalProgress({ target: 0, date: '2030-01-01', saved: 1000, monthly: 100, returnPct: 10 }, { today: '2026-10-01' });
  assert.equal(res.pct, 0);
});

test('checkPolicy trims whitespace on until date', () => {
  const res = checkPolicy({ id: 'p1', type: 'term', name: 'Term', owner: 'Yash', premium: '1000', due: '2026-10-01', until: ' 2030-10-01 ' });
  assert.equal(res.ok, true);
  assert.equal(res.item.until, '2030-10-01');
});

test('periodReturn matches unpriced funds by key as well as display name', () => {
  const res = periodReturn({
    history: { dates: ['2026-09-01', '2026-09-30'], value: [1000, 1100], unpriced: ['f1'] },
    funds: [{ key: 'f1', short: 'Shared Name' }, { key: 'f2', short: 'Shared Name' }],
    ledgers: { f1: { flows: [{ date: '2026-09-10', amount: -500 }] }, f2: { flows: [{ date: '2026-09-10', amount: -100 }] } },
    to: '2026-09-30',
  });
  assert.ok(res);
});

test('groupByCategory and groupByPaymentMethod do not accumulate per-entry rounding on fractional guest shares', () => {
  // 30 entries of ₹100 split 3 ways (Yash + Kruti + 1 guest) = exact ₹2,000.00 (not ₹2,000.10).
  const entries = Array.from({ length: 30 }, (_, i) => ({
    id: `e${i}`,
    ledger: 'travel',
    date: '2026-12-10',
    amount: 100,
    payer: 'Yash',
    category: 'Commute',
    paymentMethod: 'HSBC Live+',
    split: true,
    splitType: 'shared',
  }));
  const ours = householdShareEntries(entries, ['Yash', 'Kruti'], ['Guest']);
  assert.equal(groupByCategory(ours, null, 'travel')[0].amount, 2000);
  assert.equal(groupByPaymentMethod(ours, null, 'travel')[0].amount, 2000);
});

test('changeSince reports owners newly added since baseline log date', () => {
  const res = changeSince({
    log: { '2026-12-04': { Yash: 100000, Kruti: 0 } },
    owners: ['Yash', 'Kruti'],
    total: 150000,
    byOwner: { Yash: 105000, Kruti: 45000 },
    today: '2026-12-10',
  });
  assert.deepEqual(res.addedOwners, ['Kruti']);
});

test('computeFees returns coverage values and detects Regular-plan funds', () => {
  assert.equal(isRegularPlan({ name: 'AB Flexi Cap (Regular)', short: 'AB Flexi' }), true);
  assert.equal(isRegularPlan({ name: 'Parag Parikh Flexi Cap Direct', short: 'PPFAS' }), false);
  const fees = computeFees({
    rows: [
      { key: 'a', name: 'AB Flexi Cap (Regular)', short: 'AB Flexi', value: 1000 },
      { key: 'b', name: 'Direct Fund', short: 'Direct', value: 3000 },
    ],
    info: { b: { ter: 0.5, asOf: '2026-12-01' } },
  });
  assert.equal(fees.covered, 3000);
  assert.equal(fees.totalValue, 4000);
  assert.equal(fees.regular.count, 1);
  assert.equal(fees.regular.value, 1000);
});

test('computeReturns reports covered and total mutual fund values', () => {
  const res = computeReturns({
    rows: [
      { key: 'f1', short: 'F1', value: 2000, navDate: '2026-12-01' },
      { key: 'f2', short: 'F2', value: 3000, navDate: '2026-12-01' },
    ],
    funds: [
      { key: 'f1', group: 'zerodha' },
      { key: 'f2', group: 'other' },
    ],
    ledgers: { f1: { flows: [{ date: '2025-01-01', amount: -1500 }], estimated: false } },
    today: '2026-12-01',
  });
  assert.equal(res.total.value, 2000);
  assert.equal(res.total.totalValue, 5000);
});

test('checkTargets and slabPctForOwner support per-owner tax slab rates', () => {
  const checked = checkTargets({ equity: 100 }, 30, { Yash: '30', Kruti: '20' });
  assert.equal(checked.ok, true);
  assert.deepEqual(checked.slabPctByOwner, { Yash: 30, Kruti: 20 });
  assert.equal(slabPctForOwner('Kruti', checked), 20);
  assert.equal(slabPctForOwner('Other', checked), 30);
});

test('computeSyncStatus only counts owners who actually hold funds at a place', () => {
  const status = computeSyncStatus({
    funds: [
      { key: 'y1', owner: 'Yash', group: 'zerodha' },
      { key: 'k1', owner: 'Kruti', group: 'other' },
    ],
    snapshots: [{ source: 'kite', owner: 'Yash', date: '2026-12-04' }],
    state: {},
    view: null,
    today: '2026-12-05',
  });
  assert.equal(status.kite.level, 'fresh');
  assert.deepEqual(status.kiteByOwner.map((x) => x.owner), ['Yash']);
});

test('per-person slab rates are saved, not just checked', () => {
  const source = readFileSync(new URL('../lib/firebase.js', import.meta.url), 'utf8');
  const save = source.slice(source.indexOf('function savePortfolioTargets'), source.indexOf('function savePortfolioNetWorth'));
  assert.match(save, /slabPctByOwner \? \{ slabPctByOwner \}/);
});
