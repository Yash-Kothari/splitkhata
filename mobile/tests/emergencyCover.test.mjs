import test from 'node:test';
import assert from 'node:assert/strict';
import { isLiquidFund, monthsBefore, monthlySpend, computeEmergencyCover } from '../lib/emergencyCover.js';

const members = ['Yash', 'Kruti'];
const spend = (date, amount, extra = {}) => ({ date, amount, ledger: 'household', payer: 'Yash', split: false, ...extra });
const entries = [
  spend('2026-10-03', 30000),
  spend('2026-10-20', 10000, { split: true }),
  spend('2026-09-05', 20000, { payer: 'Kruti' }),
  spend('2026-09-06', 5000, { splitType: 'settlement', owedBy: 'Kruti', split: true }),
  spend('2026-10-07', 9000, { ledger: 'travel' }),
  spend('2026-11-02', 99000),
  spend('2026-06-02', 7000),
];
const rows = [
  { key: 'L', name: 'Axis Liquid Fund', value: 100000, owner: 'Yash' },
  { key: 'O', name: 'PGIM India Overnight Fund', value: 20000, owner: 'Yash' },
  { key: 'F', name: 'Franklin India Floating Interest Rates Fund', value: 50000, owner: 'Yash' },
  { key: 'E', name: 'Tata Flexi Cap Fund', value: 500000, owner: 'Yash' },
];
const items = [
  { id: 's', kind: 'savings', name: 'Bank', owner: 'Yash', amount: 60000, asOf: '2026-11-01' },
  { id: 'fd', kind: 'fd', name: 'Deposit', owner: 'Yash', amount: 999999, asOf: '2026-11-01' },
  { id: 'l', kind: 'loan', name: 'Home Loan', owner: 'Yash', amount: 1000000, monthly: 15000, asOf: '2026-11-01' },
  { id: 'done', kind: 'loan', name: 'Old', owner: 'Yash', amount: 0, monthly: 5000, asOf: '2026-11-01' },
];

test('only funds that pay out at once are ready money', () => {
  assert.deepEqual(rows.filter(isLiquidFund).map((r) => r.key), ['L', 'O']);
  assert.equal(isLiquidFund({ name: 'Some Liquid Co', kind: 'stock' }), false);
});

test('spending is counted over full months before this one, across a year end', () => {
  assert.deepEqual(monthsBefore('2027-01-15', 3), ['2026-12', '2026-11', '2026-10']);
  // November is not over; July and August have nothing and June is outside three months
  assert.deepEqual(monthlySpend({ entries, members, today: '2026-11-29', count: 3 }), [{ month: '2026-10', amount: 40000 }, { month: '2026-09', amount: 20000 }]);
  assert.equal(monthlySpend({ entries, members, today: '2026-11-29', count: 6 }).length, 3);
  assert.deepEqual(monthlySpend({ entries, members, owner: 'Kruti', today: '2026-11-29', count: 3 }), [{ month: '2026-10', amount: 5000 }, { month: '2026-09', amount: 20000 }]);
});

test('cover is ready money over monthly spend, with loan repayments if asked', () => {
  const base = { rows, items, entries, members, today: '2026-11-29', count: 3 };
  const all = computeEmergencyCover(base);
  assert.equal(all.ready, 180000);
  assert.equal(all.spend, 30000);
  assert.equal(all.emi, 15000, 'a repaid loan adds nothing');
  assert.equal(all.cover, 4);
  assert.deepEqual(all.without, ['Kruti']);
  assert.equal(computeEmergencyCover({ ...base, withEmi: false }).cover, 6);
  const hers = computeEmergencyCover({ ...base, owner: 'Kruti' });
  assert.equal(hers.ready, 0);
  assert.equal(hers.cover, 0);
  assert.deepEqual(hers.without, []);
});

test('no earlier month means no figure', () => {
  assert.equal(computeEmergencyCover({ rows, items, entries: [spend('2026-11-02', 100)], members, today: '2026-11-29' }).cover, null);
});
