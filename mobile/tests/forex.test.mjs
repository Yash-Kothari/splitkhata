import test from 'node:test';
import assert from 'node:assert/strict';
import { forexFees, markupPctOn, withMarkupRate, chargedOf, feesOf } from '../lib/forex.js';
import { computeCardRewardLedger, customShareAmounts } from '../lib/utils.js';

test('markup and 18% GST on it come on top of the purchase, and a typed statement figure wins', () => {
  assert.deepEqual(forexFees(10000, 2), { markup: 200, gst: 36, total: 10236 });
  assert.deepEqual(forexFees(999.99, 3.5), { markup: 35, gst: 6.3, total: 1041.29 });
  assert.deepEqual(forexFees(10000, 2, { markup: 201 }), { markup: 201, gst: 36.18, total: 10237.18 });
  assert.deepEqual(forexFees(10000, 2, { gst: 36.2 }), { markup: 200, gst: 36.2, total: 10236.2 });
});

test('a card uses the markup in force on the entry date', () => {
  let history = withMarkupRate([], '', 2);
  history = withMarkupRate(history, '2027-04-01', 3);
  assert.equal(markupPctOn(history, '2027-03-31'), 2);
  assert.equal(markupPctOn(history, '2027-04-01'), 3);
  assert.equal(markupPctOn(withMarkupRate(history, '2027-04-01', 1.5), '2027-05-01'), 1.5);
  assert.equal(markupPctOn(withMarkupRate([], '2027-01-01', 2), '2026-12-31'), null);
  assert.equal(markupPctOn(undefined, '2027-01-01'), null);
});

test('fees are on the card bill but earn nothing', () => {
  const card = { id: 'c', rewardStrategy: 'flat_cashback', billingCycleDay: 1 };
  const line = { id: 't', cardId: 'c', amount: 10000, date: '2030-03-05' };
  const fees = { ...line, forex: { pct: 2, markup: 200, gst: 36 } };
  assert.equal(feesOf(fees), 236);
  assert.equal(chargedOf(fees), 10236);
  assert.equal(chargedOf(line), 10000);
  const bill = (txn) => computeCardRewardLedger(card, [txn], '2030-03-10', []);
  assert.equal(bill(fees).cycleBills['2030-03-01'].statement, 10236);
  assert.equal(bill(fees).cycleRewards['2030-03-01'].totalReward, bill(line).cycleRewards['2030-03-01'].totalReward);
});

test('custom amounts typed against the purchase share the fees in proportion', () => {
  assert.deepEqual(customShareAmounts(10236, { Asha: 6000, Bela: 4000 }, ['Asha', 'Bela']), { Asha: 6141.6, Bela: 4094.4 });
});
