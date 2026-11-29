import test from 'node:test';
import assert from 'node:assert/strict';
import { compareWithIndex, comparableFunds } from '../lib/indexCompare.js';

const funds = [{ key: 'A', category: 'Mid cap' }, { key: 'L', category: 'Debt' }, { key: 'N', category: 'Mid cap', short: 'New' }];
const ledgers = {
  A: { events: [{ date: '2025-01-01', units: 10, amount: 1000 }, { date: '2025-07-01', units: -2, amount: 300 }] },
  L: { events: [{ date: '2025-01-01', units: 1, amount: 500 }] },
};
const rows = [{ key: 'A', value: 1200 }, { key: 'L', value: 530 }, { key: 'N', value: 10 }];
const series = [['2025-01-01', 100], ['2025-07-01', 150], ['2026-01-01', 200]];

test('the same rupees on the same days, in the index', () => {
  const r = compareWithIndex({ funds, ledgers, rows, series, today: '2026-01-01' });
  // 10 index units bought with 1000, 2 sold for 300, 8 left at 200
  assert.equal(r.index.value, 1600);
  assert.equal(r.mine.value, 1200);
  assert.equal(r.difference, -400);
  assert.deepEqual([r.bought, r.sold, r.mine.gain, r.index.gain], [1000, 300, 500, 900]);
  assert.ok(r.index.xirr > r.mine.xirr);
  assert.deepEqual(r.missing, ['New']);
});

test('debt funds join only when asked, and early money uses the first price', () => {
  assert.deepEqual(comparableFunds({ funds, ledgers, equityOnly: false }).used.map((f) => f.key), ['A', 'L']);
  const r = compareWithIndex({ funds, ledgers, rows, series: series.slice(1), today: '2026-01-01' });
  assert.equal(r.early, 1);
  assert.equal(compareWithIndex({ funds, ledgers: {}, rows, series, today: '2026-01-01' }), null);
});
