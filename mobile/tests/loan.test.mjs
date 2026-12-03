import test from 'node:test';
import assert from 'node:assert/strict';
import { amortise, emiFor, prepaymentPlan, monthAfter } from '../lib/loan.js';
import { itemValue, checkItem } from '../lib/netWorth.js';

const near = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);

test('an installment worked out for a term clears the loan in that term', () => {
  const emi = emiFor({ balance: 1000000, ratePct: 9, months: 120 });
  near(emi, 12667.58, 0.01);
  const run = amortise({ balance: 1000000, ratePct: 9, emi });
  assert.equal(run.months, 120);
  near(run.interest, emi * 120 - 1000000);
  assert.equal(amortise({ balance: 1000000, ratePct: 12, emi: 10000 }), null, 'interest alone');
});

test('paying extra finishes sooner, or lowers the installment', () => {
  const plan = prepaymentPlan({ balance: 1000000, ratePct: 9, emi: 12667.58, lumpSum: 100000 });
  assert.ok(plan.sooner.monthsSaved > 15 && plan.sooner.saved > 100000);
  assert.ok(plan.lower.emi < 12667.58 && plan.lower.saved > 0 && plan.lower.saved < plan.sooner.saved);
  const monthly = prepaymentPlan({ balance: 1000000, ratePct: 9, emi: 12667.58, extraMonthly: 5000 });
  assert.equal(monthly.lower, null);
  assert.ok(monthly.sooner.months < 80);
  assert.equal(prepaymentPlan({ balance: 1000, ratePct: 9, emi: 2000, lumpSum: 5000 }).sooner.months, 0);
  assert.equal(monthAfter('2026-11-29', 3), '2027-02');
});

test('a loan with a rate and installment repays the principal part each month', () => {
  const item = { kind: 'loan', amount: 100000, emi: 10000, interest: 12, monthly: 1, asOf: '2026-09-01' };
  // 1000 interest in the first month, then 910
  assert.equal(itemValue(item, {}, '2026-11-01').value, -(100000 - 9000 - 9090));
  const saved = checkItem({ kind: 'loan', amount: '100000', emi: '10,000', interest: '7.9', monthly: '5', asOf: '2026-09-01' }, { today: '2026-11-01' });
  assert.deepEqual([saved.item.emi, saved.item.interest, saved.item.monthly], [10000, 7.9, undefined]);
  assert.equal(checkItem({ kind: 'loan', amount: '1', interest: '90' }, { today: '2026-11-01' }).ok, false);
});
