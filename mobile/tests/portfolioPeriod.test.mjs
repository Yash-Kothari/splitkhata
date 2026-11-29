import test from 'node:test';
import assert from 'node:assert/strict';
import { periodBounds, periodName, firstTradeDate, fundsHeldIn, computePeriodHistory, daysIn, priceSeries, codesToFetch } from '../lib/portfolioPeriod.js';

const near = (a, b, tol = 0.001) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
const funds = [{ key: 'A', schemeCode: '1' }, { key: 'B', schemeCode: '2', short: 'Bee' }];
const ledgers = {
  A: { events: [{ date: '2025-01-10', units: 10, amount: 1000 }, { date: '2025-02-04', units: 5, amount: 600 }, { date: '2025-02-06', units: -15, amount: 1900 }] },
  B: { events: [{ date: '2025-03-03', units: 2, amount: 50 }] },
};
const navByCode = { 1: [['2025-01-30', 100], ['2025-01-31', 110], ['2025-02-03', 112], ['2025-02-04', 120], ['2025-02-05', 118], ['2025-02-06', 125], ['2025-02-07', 130]] };

test('periodBounds covers a month or a year and stops at today', () => {
  assert.deepEqual(periodBounds({ year: 2024, month: 2 }, '2026-11-29'), { from: '2024-02-01', to: '2024-02-29' });
  assert.deepEqual(periodBounds({ year: 2025, month: 0 }, '2026-11-29'), { from: '2025-01-01', to: '2025-12-31' });
  assert.deepEqual(periodBounds({ year: 2026, month: 11 }, '2026-11-29'), { from: '2026-11-01', to: '2026-11-29' });
  assert.equal(periodName({ year: 2025, month: 3 }), 'March 2025');
  assert.equal(periodName({ year: 2025, month: 0 }), '2025');
});

test('only funds held or traded in the stretch count', () => {
  assert.equal(firstTradeDate(funds, ledgers), '2025-01-10');
  assert.deepEqual(fundsHeldIn(funds, ledgers, '2025-02-01', '2025-02-28').map((f) => f.key), ['A']);
  assert.deepEqual(fundsHeldIn(funds, ledgers, '2025-04-01', '2025-04-30').map((f) => f.key), ['B']);
});

test('each day uses the units held then: profit is on the day before, and a purchase is not profit', () => {
  const h = computePeriodHistory({ funds, ledgers, navByCode, from: '2025-02-01', to: '2025-02-28' });
  assert.deepEqual(h.dates, ['2025-01-31', '2025-02-03', '2025-02-04', '2025-02-05', '2025-02-06', '2025-02-07']);
  assert.deepEqual(h.value, [1100, 1120, 1800, 1770, 0, 0]);
  assert.deepEqual(h.invested, [1000, 1000, 1600, 1600, 0, 0]);
  // 10 units: +2, +8; then 15 units: -2, +7 on the day they are sold; nothing after
  assert.deepEqual(h.day, [0, 20, 80, -30, 105, 0]);
  const only = daysIn(h, '2025-02-01');
  assert.equal(only.dates[0], '2025-02-03');
  near(only.day.reduce((a, v) => a + v, 0), 175);
});

test('a weekend only the liquid fund prices is not a trading day; a closed fund does not count against one', () => {
  const three = [{ key: 'E', schemeCode: 'e' }, { key: 'F', schemeCode: 'f' }, { key: 'L', schemeCode: 'l' }];
  const buy = { events: [{ date: '2025-01-02', units: 1, amount: 1 }] };
  const navs = { e: [['2025-05-01', 1], ['2025-05-02', 1]], f: [['2025-05-01', 1], ['2025-05-02', 1]], l: [['2025-05-01', 1], ['2025-05-02', 1], ['2025-05-03', 1]] };
  const h = computePeriodHistory({ funds: three, ledgers: { E: buy, F: buy, L: buy }, navByCode: navs, from: '2025-05-01', to: '2025-05-04' });
  assert.deepEqual(h.dates, ['2025-05-01', '2025-05-02']);
  const closed = { ...navs, e: [['2025-01-03', 1]], f: [['2025-01-03', 1]] };
  assert.deepEqual(computePeriodHistory({ funds: three, ledgers: { E: buy, F: buy, L: buy }, navByCode: closed, from: '2025-05-01', to: '2025-05-04' }).dates, ['2025-05-01', '2025-05-02', '2025-05-03']);
});

test('a held fund with no price is named and left out', () => {
  const h = computePeriodHistory({ funds, ledgers, navByCode, from: '2025-03-01', to: '2025-03-31' });
  assert.deepEqual(h.unpriced, ['Bee']);
  assert.deepEqual(h.dates, []);
});

test('before a merger, converted units are priced from the old scheme', () => {
  // 300 old units became 200 new ones, so each new unit stands for 1.5 old ones
  const fund = { key: 'N', schemeCode: 'new', mergedFrom: { schemeCode: 'old', date: '2025-03-05', oldUnitsPerUnit: 1.5 } };
  const navs = { new: [['2025-03-03', 99], ['2025-03-05', 30], ['2025-03-06', 31]], old: [['2025-03-03', 18], ['2025-03-04', 19], ['2025-03-05', 20], ['2025-03-06', 0]] };
  assert.deepEqual(priceSeries(fund, navs), [['2025-03-03', 27], ['2025-03-04', 28.5], ['2025-03-05', 30], ['2025-03-06', 31]]);
  const h = computePeriodHistory({ funds: [fund], ledgers: { N: { events: [{ date: '2025-03-03', units: 200, amount: 5000 }] } }, navByCode: navs, from: '2025-03-03', to: '2025-03-06' });
  assert.deepEqual(h.value, [5400, 5700, 6000, 6200]);
  assert.deepEqual(h.day, [0, 300, 300, 200]);
  // old prices missing: the earlier days have none, not the new scheme's
  assert.deepEqual(priceSeries(fund, { new: navs.new }), [['2025-03-05', 30], ['2025-03-06', 31]]);
  assert.deepEqual(priceSeries({ ...fund, mergedFrom: { schemeCode: 'old' } }, navs), navs.new, 'an incomplete note is ignored');
});

test('only the prices a stretch needs are fetched', () => {
  const merged = { schemeCode: 'new', mergedFrom: { schemeCode: 'old', date: '2025-03-05', oldUnitsPerUnit: 1.5 } };
  assert.deepEqual(codesToFetch([merged], {}, '2024-01-01', '2024-01-31'), ['old']);
  assert.deepEqual(codesToFetch([merged], {}, '2025-03-01', '2025-03-31'), ['new', 'old']);
  assert.deepEqual(codesToFetch([merged], {}, '2025-04-01', '2025-04-30'), ['new']);
  assert.deepEqual(codesToFetch([merged], { new: [['2025-01-01', 1]] }, '2025-04-01', '2025-04-30'), []);
});

test('each fund’s share of a stretch adds up to the days in it', () => {
  const h = computePeriodHistory({ funds, ledgers, navByCode, from: '2025-02-01', to: '2025-02-28' });
  assert.deepEqual(h.byFund.map((f) => [f.key, f.gain]), [['A', 175]]);
});
