import test from 'node:test';
import assert from 'node:assert/strict';
import { moneyFlow, fyDate } from '../lib/moneyFlow.js';
import { riskOf } from '../lib/risk.js';
import { gainLines, gainsCsv, periodReturn, yearInReview, nextAdvanceDate } from '../lib/gainsReport.js';
import { indexFor, indexesNeeded, INDEXES } from '../lib/fairBenchmark.js';
import { moneyCalendar } from '../lib/moneyCalendar.js';
import { healthOwner, wholeMix } from '../lib/health.js';
import { attentionItems } from '../lib/attention.js';
import { partsByOwner, monthRecord, worthByType, checkItem } from '../lib/netWorth.js';
import { addDaysISO, computeBenchmarkTable } from '../lib/portfolio.js';

const today = '2026-12-03';
const near = (a, b, tol = 0.1) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);

test('money flow splits the pay, and needs it', () => {
  const [row] = moneyFlow({ spend: [{ month: '2026-11', total: 40 }], income: { complete: true, total: 100 }, flows: { '2026-11': { sip: 20, other: 5, out: 10 } }, emi: 30 });
  assert.deepEqual([row.loan, row.invested, row.left, row.rate], [30, 15, 15, 30]);
  assert.deepEqual(moneyFlow({ spend: [], income: { complete: false } }), []);
  assert.equal(fyDate('last', today), '2026-03-31');
  assert.equal(fyDate('last', '2027-02-01'), '2026-03-31');
});

test('risk is worked from daily gains, so new money is not a rise', () => {
  const dates = Array.from({ length: 80 }, (_, i) => addDaysISO('2026-01-01', i));
  const day = dates.map((_, i) => (i === 40 ? -20 : 0));
  // A large purchase on day 10 changes the value but is no gain.
  const value = dates.map((_, i) => (i < 10 ? 100 : 200) - (i >= 40 ? 20 : 0));
  const r = riskOf({ dates, value, day });
  near(r.drawdown.pct, -10);
  assert.equal(r.worstMonth.month, '2026-02');
  assert.ok(r.volatility > 0);
  assert.equal(riskOf({ dates: dates.slice(0, 20), value, day }), null);
});

const fund = { key: 'f', name: '=Fund, "A"', short: 'A', isin: 'IN1' };
const ledgers = {
  f: {
    flows: [{ date: '2025-01-01', amount: -1000 }, { date: '2026-06-01', amount: 600 }],
    sales: [{ date: '2026-06-01', units: 10, amount: 600, lots: [{ date: '2025-01-01', units: 10, cost: 500 }] }],
    lots: [],
  },
};
const tax = () => 'equity';

test('gains lines for the year, and a file a spreadsheet cannot run', () => {
  const lines = gainLines({ funds: [fund], ledgers, taxClassOf: tax, owners: ['Yash'], on: today });
  assert.deepEqual([lines.length, lines[0].gain, lines[0].term], [1, 100, 'Long']);
  assert.ok(gainsCsv(lines).split('\n')[1].startsWith(`Yash,"'=Fund, ""A""",IN1,equity,2025-01-01,2026-06-01,10,500,600,100,Long,`));
  assert.deepEqual(gainLines({ funds: [fund], ledgers, taxClassOf: tax, owners: ['Yash'], on: '2026-03-31' }), []);
});

test('a year’s return and review', () => {
  const r = periodReturn({ history: { dates: ['2025-03-31', '2026-03-31'], value: [1000, 1100], unpriced: [] }, funds: [fund], ledgers: { f: { flows: [] } }, to: '2026-03-31' });
  assert.equal(r.gain, 100);
  near(r.rate, 10);
  const y = yearInReview({ funds: [fund], ledgers, taxClassOf: tax, owners: ['Yash'], flows: { '2026-05': { sip: 10, other: 5, out: 600 }, '2026-02': { sip: 99 } }, slabPct: 30, on: today });
  assert.deepEqual([y.sip, y.other, y.out, y.gain, y.tax], [10, 5, 600, 100, 0]);
});

test('advance tax dates, and the reminder from ₹10,000', () => {
  assert.equal(nextAdvanceDate(today), '2026-12-15');
  assert.equal(nextAdvanceDate('2026-12-16'), '2027-03-15');
  assert.equal(nextAdvanceDate('2027-03-20'), null);
  const say = (amount) => attentionItems({ today, money: (n) => `₹${n}`, gainsTax: [{ owner: 'Yash', tax: amount }] });
  assert.deepEqual(say(9999), []);
  assert.equal(say(20000)[0].text, 'About ₹20000 of tax on gains booked this year. The next advance tax date is 15 Dec 2026, in 12 days.');
});

test('each Indian equity fund gets its own kind of index', () => {
  const of = (category, name = 'X') => indexFor({ category, name }, {});
  assert.equal(of('Small cap'), INDEXES.small);
  assert.equal(of('Mid cap'), INDEXES.mid);
  assert.equal(of('Thematic', 'Quant Healthcare Fund'), INDEXES.pharma);
  assert.equal(of('Thematic', 'Groww Defence'), INDEXES.broad);
  assert.equal(of('Large cap'), null);
  assert.equal(of('Debt', 'Liquid Fund'), false);
  assert.equal(of('Thematic', 'China Fund'), false);
  assert.deepEqual(indexesNeeded([{ category: 'Small cap', name: 'a' }, { category: 'Small cap', name: 'b' }], {}), [INDEXES.small]);
});

test('the benchmark table sets a fund against its index when its prices are in', () => {
  const series = (end) => [['2025-01-01', 100], ['2025-12-01', 100], ['2026-12-01', end]];
  const rows = [{ key: 'a', schemeCode: '1', short: 'A' }];
  const t = computeBenchmarkTable({ rows, navByCode: { 1: series(120), 2: series(110), 3: series(130) }, benchmarkCode: '2', indexOf: () => ({ schemeCode: '3', name: 'Small' }) });
  assert.equal(t.table[0].index, 'Small');
  near(t.table[0].vs['1Y'], -10);
});

test('the money calendar puts every dated matter in order', () => {
  const events = moneyCalendar({
    today,
    policies: [{ id: 'p', name: 'Life', premium: 100, frequency: 'yearly', due: '2026-12-30' }],
    items: [{ id: 'd', kind: 'fd', name: 'Deposit', amount: 500, maturity: '2027-01-10' }],
    bills: [{ id: 'b', name: 'Card', amount: 50, dueDate: '2026-12-01' }],
  });
  assert.deepEqual(events.map((e) => e.kind), ['Card Bill', 'Tax', 'Premium', 'Matures']);
  assert.equal(events[0].days, -2);
});

test('a month keeps what net worth is made of, and shows only months that did', () => {
  const parts = partsByOwner({ rows: [{ value: 10 }, { value: 5, debt: true }], crypto: [{ value: 2 }], entries: [{ kind: 'epf', value: 7 }, { kind: 'loan', value: -3 }], assetOfRow: (r) => (r.debt ? 'debt' : 'equity') });
  assert.deepEqual(parts.Yash, { equity: 10, debt: 5, crypto: 2, retirement: 7, loan: -3 });
  const old = { '2026-12': { Yash: { d: today, v: 21 } } };
  const saved = monthRecord({ months: old, totals: { Yash: 21 }, parts, today });
  assert.deepEqual(saved.values.Yash.p, parts.Yash);
  assert.equal(monthRecord({ months: { '2026-12': saved.values }, totals: { Yash: 21 }, parts, today }), null);
  assert.deepEqual(worthByType({ months: { '2026-11': { Yash: { v: 1 } }, '2026-12': saved.values }, owners: ['Yash'] }).map((m) => m.month), ['2026-12']);
});

test('a deposit can carry its maturity date', () => {
  const draft = { kind: 'fd', amount: '500', asOf: today, maturity: '2027-01-10' };
  assert.equal(checkItem(draft, { today }).item.maturity, '2027-01-10');
  assert.equal(checkItem({ ...draft, maturity: 'soon' }, { today }).ok, false);
});

test('unit changes are one line a month for each kind, with the funds counted', () => {
  const unit = (key, first, value) => ({ id: key + first, key, short: key.toUpperCase(), first, value });
  const dates = { longTerm: [unit('a', '2026-12-05', 10), unit('b', '2026-12-03', 5), unit('a', '2027-01-09', 7)], exitLoad: [], unlock: [] };
  const lines = moneyCalendar({ today, dates }).filter((e) => e.kind === 'Units Turn Long Term');
  assert.deepEqual(lines.map((e) => [e.date, e.name, e.amount]), [['2026-12-03', 'Units in 2 Funds', 15], ['2027-01-09', 'A', 7]]);
});

test('Needs Attention takes the same person as Health, and names them', () => {
  assert.equal(healthOwner('Kruti', ['Yash', 'Kruti']), 'Kruti');
  assert.equal(healthOwner('Both', ['Yash', 'Kruti']), null);
  assert.equal(healthOwner('Gone', ['Yash', 'Kruti']), 'Yash');
  const [line] = attentionItems({ today, money: (n) => `₹${n}`, cover: { gap: 5, pct: 43, hasHealth: true, owner: 'Yash' } });
  assert.equal(line.text, 'Yash’s life cover recorded is 43% of the need, ₹5 short.');
});

test('an NPS equity fund with no scheme letter counts as equity', () => {
  const holding = (name) => ({ scheme: name, name, units: 1, nav: 100 });
  const items = [{ id: 'n', kind: 'nps', owner: 'Yash', asOf: today, holdings: [holding('KOTAK PF NPS KUBER EQUITY FUND - TIER I'), holding('KOTAK · Scheme G - Tier I POP'), holding('SOME NEW FUND - TIER I')] }];
  const by = Object.fromEntries(wholeMix({ items, today }).classes.map((c) => [c.key, c.value]));
  assert.deepEqual(by, { equity: 100, debt: 100, other: 100 });
});
