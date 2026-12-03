import test from 'node:test';
import assert from 'node:assert/strict';
import {
  spendByMonth,
  loansOf,
  incomeOf,
  savingsRate,
  wholeMix,
  independence,
  monthlyAdditions,
  coverCheck,
  nextDays,
  prepayOrInvest,
  scorecard,
  healthRecord,
  checkHealth,
  settingsOf,
  DEFAULTS,
} from '../lib/health.js';

const near = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
const today = '2026-11-30';
const members = ['Yash', 'Kruti'];
const home = (date, amount, extra = {}) => ({ ledger: 'household', date, amount, payer: 'Yash', split: true, splitType: 'shared', paymentType: 'upi', ...extra });

test('spendByMonth takes full months only, by share, and adds trips shared with guests', () => {
  const household = [home('2026-10-05', 1000), home('2026-10-06', 300, { split: false }), home('2026-11-02', 999), home('2026-10-07', 500, { splitType: 'settlement', owedBy: 'Kruti' })];
  const travel = [{ ledger: 'travel', tripId: 't', date: '2026-10-10', amount: 900, payer: 'Yash', split: true, splitType: 'shared', paymentType: 'credit' }];
  const trips = [{ id: 't', name: 'Goa', guests: ['Sam'] }];
  const mine = spendByMonth({ household, travel, trips, members, owner: 'Yash', today });
  assert.deepEqual(mine.map((m) => m.month), ['2026-10']);
  near(mine[0].home, 800);
  near(mine[0].trips, 300);
  const all = spendByMonth({ household, travel, trips, members, today });
  near(all[0].home, 1300);
  near(all[0].trips, 600);
  near(spendByMonth({ household, travel, trips, members, today, includeTrips: false })[0].total, 1300);
});

test('the savings rate needs everyone’s pay and takes off installments unless they are in spending', () => {
  const doc = { income: { Yash: 100000 } };
  assert.equal(incomeOf(doc, members).complete, false);
  assert.deepEqual(incomeOf(doc, members).missing, ['Kruti']);
  const months = [{ month: '2026-10', total: 40000 }];
  const income = incomeOf(doc, ['Yash']);
  near(savingsRate({ months, income, emi: 20000 }).average, 40, 0.01);
  near(savingsRate({ months, income, emi: 20000, addEmi: false }).average, 60, 0.01);
  assert.equal(savingsRate({ months, income: incomeOf(doc, members) }).average, null);
});

test('wholeMix sorts everything by class and by how soon it can be used', () => {
  const rows = [
    { name: 'X Liquid Fund', category: 'Liquid', value: 100 },
    { name: 'X Flexi Cap', value: 200 },
    { name: 'X ELSS Tax Saver', value: 50 },
  ];
  const items = [
    { kind: 'epf', amount: 300, asOf: today },
    { kind: 'savings', amount: 40, asOf: today },
    { kind: 'nps', asOf: today, holdings: [{ scheme: 'a', name: 'HDFC · Scheme E - Tier I', units: 1, nav: 60 }, { scheme: 'b', name: 'HDFC · Scheme G - Tier I', units: 1, nav: 40 }] },
    { kind: 'loan', amount: 1000, asOf: today },
  ];
  const m = wholeMix({ rows, crypto: [{ value: 10 }], items, today });
  near(m.total, 800, 0.01);
  const by = Object.fromEntries(m.classes.map((c) => [c.key, c.value]));
  near(by.equity, 310, 0.01);
  near(by.debt, 480, 0.01);
  near(by.crypto, 10, 0.01);
  const how = Object.fromEntries(m.access.map((c) => [c.key, c.value]));
  assert.deepEqual([how.ready, how.sellable, how.locked].map(Math.round), [140, 210, 450]);
});

test('independence: already there, getting there, and never', () => {
  const base = { yearlySpend: 100, multiple: 25, returnPct: 10, inflationPct: 6 };
  assert.equal(independence({ ...base, assets: 3000 }).months, 0);
  const some = independence({ ...base, assets: 1000, monthlyAdd: 10 });
  assert.ok(some.months > 0 && some.months < 720);
  near(some.pct, 40, 0.01);
  assert.equal(independence({ ...base, assets: 0, monthlyAdd: 0 }).months, null);
  const owing = independence({ ...base, assets: 1000, monthlyAdd: 10, loans: [{ owed: 500, ratePct: 8, emi: 5 }] });
  assert.ok(owing.months > some.months);
  assert.equal(independence({ ...base, assets: 1, yearlySpend: 0 }), null);
  near(monthlyAdditions({ sipPerDay: 100, items: [{ kind: 'epf', monthly: 500 }, { kind: 'loan', monthly: 900 }] }).total, (100 * 365) / 12 + 500, 0.01);
});

test('coverCheck compares life cover with loans and years of spending', () => {
  const policies = [{ type: 'life', cover: 600, owner: 'Yash' }, { type: 'health', cover: 50, owner: 'Kruti' }];
  const c = coverCheck({ policies, loans: [{ owed: 400 }], yearlySpend: 100, coverYears: 10, usable: 500, owner: 'Yash', today });
  assert.deepEqual([c.need, c.life, c.gap, c.gapAfterSavings, c.pct], [1400, 600, 800, 300, (600 / 1400) * 100]);
  assert.equal(c.hasTerm, false);
  assert.equal(c.hasHealth, false);
});

test('nextDays lists premiums, installments, bills and every day’s SIPs against the bank balance', () => {
  const n = nextDays({
    policies: [{ id: 'a', name: 'Life', owner: 'Yash', premium: 100, frequency: 'quarterly', due: '2026-12-30' }, { id: 'b', name: 'Later', owner: 'Yash', premium: 5, frequency: 'yearly', due: '2027-03-01' }],
    loans: [{ id: 'l', name: 'Home', monthly: 50 }],
    bills: [{ id: 'c', name: 'Card', amount: 20, dueDate: '2026-11-25' }, { id: 'd', name: 'Far', amount: 9, dueDate: '2027-02-01' }],
    sipPerDay: 1,
    items: [{ kind: 'savings', amount: 500, asOf: today }],
    today,
  });
  assert.deepEqual(n.items.map((i) => i.kind), ['Card Bill, Overdue', 'Premium', 'Loan Installment', 'SIPs']);
  near(n.total, 100 + 50 + 20 + 30, 0.01);
  near(n.left, 500 - n.total, 0.01);
  assert.equal(nextDays({ today }).bank, null);
});

test('prepayOrInvest: equal at about the loan rate untaxed, and tax raises the break-even', () => {
  const loan = { balance: 4000000, ratePct: 8, emi: 50000, lump: 500000 };
  const low = prepayOrInvest({ ...loan, returnPct: 5 });
  assert.ok(low.difference < 0 && low.monthsSaved > 0 && low.interestSaved > 0);
  const high = prepayOrInvest({ ...loan, returnPct: 12 });
  assert.ok(high.difference > 0);
  near(low.breakEvenPct, 8.3, 0.2);
  assert.ok(prepayOrInvest({ ...loan, returnPct: 12, taxPct: 20 }).breakEvenPct > low.breakEvenPct);
  assert.equal(prepayOrInvest({ ...loan, lump: 0, returnPct: 10 }), null);
  assert.equal(prepayOrInvest({ ...loan, lump: 5000000, returnPct: 10 }), null);
});

test('loansOf lists what is still owed', () => {
  const loans = loansOf({ items: [{ id: 'a', kind: 'loan', amount: 1000, emi: 100, interest: 12, asOf: today }, { id: 'b', kind: 'loan', amount: 0, asOf: today }], today });
  assert.deepEqual(loans.map((l) => [l.id, l.owed, l.monthly]), [['a', 1000, 100]]);
});

test('scorecard marks each measure, and healthRecord saves a month only when it changes', () => {
  const scores = scorecard({ rate: 25, emergencyMonths: 4, emi: 50, income: { complete: true, total: 100 }, owed: 40, assets: 100, cover: { pct: 60, hasHealth: false, health: 0 } });
  assert.deepEqual(scores.map((s) => s.ok), [true, false, false, true, false, false]);
  assert.equal(scorecard({ rate: null, emergencyMonths: null, emi: 0, income: { complete: false }, owed: 0, assets: 0, cover: null })[0].missing, 'Add monthly pay');
  const rec = healthRecord({ who: 'Yash', scores, today });
  assert.equal(rec.month, '2026-11');
  assert.equal(healthRecord({ months: { '2026-11': { Yash: rec.record } }, who: 'Yash', scores, today }), null);
});

test('checkHealth reads pay and keeps assumptions in range', () => {
  const draft = { ...DEFAULTS, income: { Yash: '1,50,000', Kruti: '' } };
  const r = checkHealth(draft, members);
  assert.deepEqual(r.income, { Yash: 150000 });
  assert.equal(r.settings.multiple, 25);
  assert.equal(checkHealth({ ...draft, multiple: '5' }, members).ok, false);
  assert.equal(checkHealth({ ...draft, income: { Yash: 'x' } }, members).ok, false);
  assert.equal(settingsOf({ settings: { multiple: 30 } }).multiple, 30);
});
