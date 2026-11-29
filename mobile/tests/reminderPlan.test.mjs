import test from 'node:test';
import assert from 'node:assert/strict';
import { planReminders, MAX_REMINDERS } from '../lib/reminderPlan.js';

const today = '2026-11-29';
const cards = [{ id: 'c', name: 'Card', billingCycleDay: 15, dueDateOffsetDays: 20 }, { id: 'off', name: 'Old', billingCycleDay: 1, active: false }];

test('nothing is scheduled until it is switched on', () => {
  assert.deepEqual(planReminders({ cards, today, hasSips: true }), []);
});

test('card bills three days before the due date, the CAS on the 1st, SIPs on Mondays', () => {
  const card = planReminders({ settings: { cards: true }, cards, today });
  // the statement of 15 Nov is due on 5 Dec
  assert.equal(card[0].date, '2026-12-02');
  assert.match(card[0].body, /05\/12/);
  assert.equal(new Set(card.map((r) => r.id)).size, card.length);
  assert.ok(card.every((r) => r.date > today && !r.id.startsWith('card_off')));
  assert.deepEqual(planReminders({ settings: { cas: true }, today }).map((r) => r.date), ['2026-12-01', '2027-01-01', '2027-02-01', '2027-03-01']);
  assert.equal(planReminders({ settings: { sip: true }, hasSips: true, today })[0].date, '2026-11-30');
  assert.deepEqual(planReminders({ settings: { sip: true }, today }), []);
});

test('no premium reminders after the last premium', () => {
  const policies = [{ id: 'p', name: 'Life', due: '2026-12-10', frequency: 'monthly', until: '2027-01-10' }];
  assert.equal(planReminders({ settings: { insurance: true }, policies, today }).length, 4);
});

test('premiums a week before and on the day, within the limit', () => {
  const policies = [{ id: 'p', name: 'Health', due: '2026-12-10', frequency: 'monthly' }];
  const list = planReminders({ settings: { insurance: true }, policies, today });
  assert.deepEqual(list.slice(0, 2).map((r) => r.date), ['2026-12-03', '2026-12-10']);
  const all = planReminders({ settings: { cards: true, cas: true, sip: true, insurance: true }, cards: Array.from({ length: 20 }, (_, i) => ({ ...cards[0], id: `c${i}` })), policies, hasSips: true, today });
  assert.equal(all.length, MAX_REMINDERS);
});
