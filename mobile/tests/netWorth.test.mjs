import test from 'node:test';
import assert from 'node:assert/strict';
import { monthsBetween, itemValue, computeNetWorth, changeSince, checkItem, parsePairs, shortScheme, findSchemes, monthRecord, monthlyNetWorth, monthlyOn, latestMonthly } from '../lib/netWorth.js';

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
const today = '2026-11-29';

test('monthsBetween counts whole months only', () => {
  assert.equal(monthsBetween('2026-09-29', today), 2);
  assert.equal(monthsBetween('2026-09-30', today), 1);
  assert.equal(monthsBetween(today, today), 0);
});

test('EPF adds monthly contributions as an estimate; a loan is owed and comes down', () => {
  const epf = itemValue({ kind: 'epf', amount: 100000, monthly: 5000, asOf: '2026-09-01' }, {}, today);
  near(epf.value, 110000);
  assert.equal(epf.estimated, true);
  assert.equal(epf.stale, false);
  assert.equal(itemValue({ kind: 'epf', amount: 1, asOf: '2026-01-01' }, {}, today).stale, true);
  near(itemValue({ kind: 'loan', amount: 12000, monthly: 5000, asOf: '2026-09-01' }, {}, today).value, -2000);
  near(itemValue({ kind: 'loan', amount: 8000, monthly: 5000, asOf: '2026-09-01' }, {}, today).value, 0);
});

test('NPS is due for an update only after a year', () => {
  assert.equal(itemValue({ kind: 'nps', amount: 1, asOf: '2025-11-29' }, {}, today).stale, false);
  assert.equal(itemValue({ kind: 'nps', amount: 1, asOf: '2025-11-28' }, {}, today).stale, true);
});

test('gold follows the ETF price from the day the rate was typed, and keeps the rate without one', () => {
  const g = { kind: 'gold', grams: 10, rate: 7000, etfBase: 100, asOf: '2026-10-01' };
  near(itemValue(g, { gold: 110 }, today).value, 77000);
  assert.equal(itemValue(g, { gold: 110 }, today).live, true);
  near(itemValue(g, {}, today).value, 70000);
});

test('gold shows profit and loss only when the amount paid is known', () => {
  const g = { kind: 'gold', grams: 20.0928, rate: 12970.54, asOf: today };
  const paid = itemValue({ ...g, paid: 189881.7 }, {}, today);
  near(paid.gain, 70732.77);
  near(paid.gainPct, 37.25);
  near(itemValue({ ...g, paid: 300000 }, {}, today).gain, -39385.53);
  assert.equal(itemValue(g, {}, today).gain, null);
  assert.equal(itemValue({ kind: 'epf', amount: 100, paid: 50, asOf: today }, {}, today).gain, null);
});

test('checkItem: the amount paid for gold is optional, and changing it keeps the rate date', () => {
  const previous = { kind: 'gold', grams: 10, rate: 7000, etfBase: 100, asOf: '2026-10-01' };
  const draft = { kind: 'gold', grams: '10', rate: '7000' };
  const item = checkItem({ ...draft, paid: '1,89,881.70' }, { previous, today }).item;
  assert.deepEqual([item.paid, item.asOf], [189881.7, '2026-10-01']);
  assert.equal('paid' in checkItem({ ...draft, paid: '' }, { previous, today }).item, false);
  assert.equal(checkItem({ ...draft, paid: '0' }, { previous, today }).ok, false);
  assert.equal(checkItem({ ...draft, paid: 'abc' }, { previous, today }).ok, false);
});

test('NPS is units times price, falling back to the price saved with it', () => {
  const nps = { kind: 'nps', asOf: today, holdings: [{ scheme: 'SM1', units: 100, nav: 40 }, { scheme: 'SM2', units: 10, nav: 20 }] };
  near(itemValue(nps, { nps: { SM1: 50 } }, today).value, 5200);
  near(itemValue(nps, {}, today).value, 4200);
});

test('computeNetWorth: funds, stocks and entries, by kind and person, loans subtracted', () => {
  const rows = [{ value: 1000 }, { value: 500, kind: 'stock' }, { value: 300, owner: 'Kruti' }];
  const items = [{ id: 'a', kind: 'epf', amount: 2000, owner: 'Yash', asOf: today }, { id: 'b', kind: 'loan', amount: 400, owner: 'Kruti', asOf: today }];
  const all = computeNetWorth({ items, rows, today });
  near(all.total, 3400);
  near(all.assets, 3800);
  assert.deepEqual(all.byOwner, { Yash: 3500, Kruti: -100 });
  assert.deepEqual(all.parts.map((p) => p.key), ['epf', 'funds', 'stocks', 'loan']);
  near(computeNetWorth({ items, rows, owner: 'Kruti', today }).total, -100);
});

test('changeSince compares with the last earlier update that covers everyone shown', () => {
  const log = { '2026-10-01': { Yash: 100, Kruti: 50 }, '2026-11-01': { Yash: 200 }, [today]: { Yash: 999, Kruti: 999 } };
  assert.deepEqual(changeSince({ log, owners: ['Yash'], total: 260, today }), { date: '2026-11-01', change: 60 });
  assert.deepEqual(changeSince({ log, owners: ['Yash', 'Kruti'], total: 160, today }), { date: '2026-10-01', change: 10 });
  assert.equal(changeSince({ log: {}, owners: ['Yash'], total: 1, today }), null);
});

test('checkItem: amounts, dates and NPS lines are checked', () => {
  const ok = checkItem({ id: '1', kind: 'epf', amount: '1,00,000', monthly: '5000', asOf: today }, { today });
  assert.deepEqual(ok.item, { id: '1', kind: 'epf', name: 'EPF', owner: 'Yash', asOf: today, monthly: 5000, amount: 100000 });
  assert.equal(checkItem({ kind: 'epf', amount: '', asOf: today }, { today }).ok, false);
  assert.equal(checkItem({ kind: 'epf', amount: '1', asOf: '2027-01-01' }, { today }).ok, false);
  const line = { scheme: 'SM1', name: 'One', units: '10' };
  assert.equal(checkItem({ kind: 'nps', holdings: [line] }, { prices: { nps: { SM1: 40 } }, today }).item.holdings[0].nav, 40);
  assert.equal(checkItem({ kind: 'nps', holdings: [line] }, { today }).ok, false);
  assert.equal(checkItem({ kind: 'nps', holdings: [line, line] }, { prices: { nps: { SM1: 40 } }, today }).ok, false);
});

test('checkItem: an unchanged gold rate keeps its date and starting price; a new rate restarts them', () => {
  const previous = { kind: 'gold', grams: 10, rate: 7000, etfBase: 100, asOf: '2026-10-01' };
  const same = checkItem({ kind: 'gold', grams: '12', rate: '7000' }, { prices: { gold: 110 }, previous, today }).item;
  assert.deepEqual([same.etfBase, same.asOf, same.grams], [100, '2026-10-01', 12]);
  const fresh = checkItem({ kind: 'gold', grams: '10', rate: '7600' }, { prices: { gold: 110 }, previous, today }).item;
  assert.deepEqual([fresh.etfBase, fresh.asOf], [110, today]);
});

test('parsePairs reads the price service answer and ignores bad shapes', () => {
  assert.deepEqual(parsePairs({ data: [['SM1', 40.5], ['SM2', null], 'x'] }), { SM1: 40.5 });
  assert.deepEqual(parsePairs(null), {});
});

test('NPS scheme names are shortened, and short search words match whole words only', () => {
  const schemes = {
    A: 'NPS TRUST- A/C HDFC PENSION FUND MANAGEMENT LIMITED SCHEME E - TIER I POP',
    B: 'NPS TRUST A/C HDFC PENSION FUND MANAGEMENT LIMITED SCHEME E - TIER II DIRECT',
    C: 'SBI PENSION FUND SCHEME C - TIER I POP',
  };
  assert.equal(shortScheme(schemes.A), 'HDFC · Scheme E - Tier I POP');
  assert.equal(shortScheme('Something Else'), 'Something Else');
  assert.deepEqual(findSchemes(schemes, 'hdfc e tier i').map((x) => x[0]), ['A']);
  assert.deepEqual(findSchemes(schemes, 'tier').length, 3);
  assert.deepEqual(findSchemes(schemes, ''), []);
});

test('a month keeps the latest figure per person, saved only when it changes', () => {
  const months = { '2026-11': { Yash: { d: '2026-11-10', v: 1000 } } };
  assert.equal(monthRecord({ months, totals: { Yash: 1000.4 }, today: '2026-11-20' }), null);
  assert.equal(monthRecord({ months, totals: { Yash: 900 }, today: '2026-11-05' }), null, 'a later figure is not overwritten');
  assert.deepEqual(monthRecord({ months, totals: { Yash: 1200.456, Kruti: -50 }, today: '2026-11-20' }), { month: '2026-11', values: { Yash: { d: '2026-11-20', v: 1200.46 }, Kruti: { d: '2026-11-20', v: -50 } } });
  assert.equal(monthRecord({ months, totals: { Yash: 1000 }, today: '2026-12-01' }).month, '2026-12');
});

test('net worth by month joins saved months with balance updates', () => {
  const log = { '2026-10-30': { Yash: 700 }, '2026-11-25': { Yash: 1100 } };
  const months = { '2026-11': { Yash: { d: '2026-11-20', v: 1000 } }, '2026-12': { Yash: { d: '2026-12-02', v: 1300 }, Kruti: { d: '2026-12-02', v: 200 } } };
  assert.deepEqual(monthlyNetWorth({ months, log, owners: ['Yash'] }).points.map((p) => [p.month, p.value]), [['2026-10', 700], ['2026-11', 1100], ['2026-12', 1300]]);
  const both = monthlyNetWorth({ months, log, owners: ['Yash', 'Kruti'] });
  assert.deepEqual(both.points.map((p) => [p.month, p.value]), [['2026-12', 1500]]);
  assert.equal(both.skipped, 2);
  // someone with no figures at all does not hide the rest
  assert.equal(monthlyNetWorth({ log, owners: ['Yash', 'Kruti'] }).points.length, 2);
});

test('a new monthly amount applies from its date, and earlier months keep the old one', () => {
  const start = { id: 'e', kind: 'epf', name: 'EPF', owner: 'Yash', asOf: '2026-01-10', amount: 1000, monthly: 100 };
  const today = '2026-04-15';
  const draft = { id: 'e', kind: 'epf', owner: 'Yash', asOf: '2026-01-10', amount: '1000', monthly: '200', monthlyFrom: '2026-03-01' };
  const { item } = checkItem(draft, { previous: start, today });
  assert.deepEqual([item.monthly, item.changes], [100, [{ from: '2026-03-01', amount: 200 }]]);
  // 10 Feb adds 100; 10 Mar and 10 Apr add 200.
  assert.equal(itemValue(item, {}, today).value, 1500);
  assert.equal(monthlyOn(item, '2026-02-28'), 100);
  // A rise dated ahead waits for its date, and a second edit replaces what was planned from then on.
  const ahead = checkItem({ ...draft, monthly: '300', monthlyFrom: '2026-06-01' }, { previous: item, today }).item;
  assert.deepEqual([monthlyOn(ahead, today), monthlyOn(ahead, '2026-06-01'), latestMonthly(ahead)], [200, 300, 300]);
  const redone = checkItem({ ...draft, monthly: '250', monthlyFrom: '2026-05-01' }, { previous: ahead, today }).item;
  assert.deepEqual(redone.changes, [{ from: '2026-03-01', amount: 200 }, { from: '2026-05-01', amount: 250 }]);
  // Saving without touching the amount keeps the history; a new balance date folds in what it has passed.
  assert.deepEqual(checkItem({ ...draft, monthly: '300' }, { previous: ahead, today }).item.changes, ahead.changes);
  const fresh = checkItem({ ...draft, asOf: '2026-04-15', amount: '2000', monthly: '300' }, { previous: ahead, today }).item;
  assert.deepEqual([fresh.monthly, fresh.changes], [200, [{ from: '2026-06-01', amount: 300 }]]);
  // Contributions can stop.
  const stopped = checkItem({ ...draft, monthly: '', monthlyFrom: '2026-04-01' }, { previous: start, today }).item;
  assert.deepEqual([stopped.monthly, monthlyOn(stopped, today)], [100, 0]);
});
