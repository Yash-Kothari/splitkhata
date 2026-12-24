import test from 'node:test';
import assert from 'node:assert/strict';
import { forexFees, markupPctOn, withMarkupRate, chargedOf, feesOf, savedFeeDrafts } from '../lib/forex.js';
import { computeCardRewardLedger, computeHsbcCycleReward, customShareAmounts, CARD_STRATEGY_DEFAULTS, rankCardsForEntry } from '../lib/utils.js';

test('markup and 18% GST on it come on top of the purchase, and a typed statement figure wins', () => {
  assert.deepEqual(forexFees(10000, 2), { markup: 200, gst: 36, total: 10236 });
  assert.deepEqual(forexFees(999.99, 3.5), { markup: 35, gst: 6.3, total: 1041.29 });
  assert.deepEqual(forexFees(10000, 2, { markup: 201 }), { markup: 201, gst: 36.18, total: 10237.18 });
  assert.deepEqual(forexFees(10000, 2, { gst: 36.2 }), { markup: 200, gst: 36.2, total: 10236.2 });
});

test('editing a saved entry keeps the markup a refund gave back', () => {
  // The bank returned the 1.99% markup on a refund, but not the GST.
  assert.deepEqual(savedFeeDrafts({ base: -407.94, pct: 1.99, markup: -8.12, gst: 0 }), { markup: '8.12', gst: '0' });
  assert.deepEqual(savedFeeDrafts({ base: -407.94, pct: 1.99, markup: 0, gst: 0 }), { markup: null, gst: null });
  assert.deepEqual(savedFeeDrafts({ base: 10000, pct: 2, markup: 200, gst: 36 }), { markup: null, gst: null });
  assert.deepEqual(savedFeeDrafts({ base: 10000, pct: 2, markup: 201, gst: 36.18 }), { markup: '201', gst: null });
  assert.deepEqual(savedFeeDrafts(undefined), { markup: null, gst: null });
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

test('Live+ pays no cashback on an international spend from 26 July 2026, in either tier', () => {
  const params = { ...CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate, bonusCapScope: 'statement_cycle' };
  const forex = { pct: 1.99, markup: 199, gst: 35.82 };
  const lines = [
    { id: 'before', date: '2026-07-25', amount: 10000, isBonusEligible: false, forex },
    { id: 'after', date: '2026-07-26', amount: 10000, isBonusEligible: false, forex },
    { id: 'home', date: '2026-07-27', amount: 2000, isBonusEligible: false },
    { id: 'dining', date: '2026-07-28', amount: 1000, isBonusEligible: true, forex },
  ];
  const result = computeHsbcCycleReward(params, lines);
  assert.equal(result.baseEarned, 180);
  assert.equal(result.bonusEarned, 0);
  assert.deepEqual(result.perTransaction.map((p) => p.estimated), [150, 0, 30, 0]);
  assert.equal(result.perTransaction[1].detail.kind, 'international');
  assert.equal(result.perTransaction[3].detail.kind, 'international');
  assert.equal(computeHsbcCycleReward({ ...params, bonusCapScope: 'calendar_month' }, lines).baseEarned, 180);
});

test('the card suggestion while typing knows the spend is international', () => {
  const card = { id: 'live', rewardStrategy: 'hsbc_tiered_cashback_aggregate', billingCycleDay: 1, strategyParamsHistory: [{ effectiveFrom: '2000-01-01', params: CARD_STRATEGY_DEFAULTS.hsbc_tiered_cashback_aggregate }] };
  const earned = (options) => rankCardsForEntry([card], [], 10000, 'Amazon', '2026-12-24', null, options)[0].earned;
  assert.equal(earned({}), 150);
  assert.equal(earned({ international: true }), 0);
});
