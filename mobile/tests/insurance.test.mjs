import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonthsISO, nextDue, premiumsLeft, summariseInsurance, upcomingPremiums, checkPolicy } from '../lib/insurance.js';

test('the next premium date rolls forward and keeps month ends', () => {
  assert.equal(addMonthsISO('2026-01-31', 1), '2026-02-28');
  assert.equal(nextDue({ due: '2025-01-31', frequency: 'monthly' }, '2026-02-01'), '2026-02-28');
  assert.equal(nextDue({ due: '2026-12-05', frequency: 'yearly' }, '2026-11-29'), '2026-12-05');
  assert.equal(nextDue({ due: '2024-03-10', frequency: 'yearly' }, '2026-11-29'), '2027-03-10');
});

test('cover by type and premiums a year', () => {
  const items = [
    { id: 'a', type: 'term', owner: 'Yash', cover: 100, premium: 12, frequency: 'yearly', due: '2027-01-01' },
    { id: 'b', type: 'health', owner: 'Kruti', cover: 50, premium: 2, frequency: 'monthly', due: '2026-12-01' },
  ];
  const all = summariseInsurance({ items, today: '2026-11-29' });
  assert.deepEqual(all.cover, { health: 50, term: 100 });
  assert.equal(all.yearly, 36);
  assert.deepEqual(all.policies.map((p) => [p.id, p.days]), [['b', 2], ['a', 33]]);
  assert.equal(summariseInsurance({ items, owner: 'Yash', today: '2026-11-29' }).yearly, 12);
  assert.equal(checkPolicy({ premium: '100', due: '2027-01-01' }).ok, true);
  assert.equal(checkPolicy({ premium: '', due: '2027-01-01' }).ok, false);
});

test('premiums stop after the last one', () => {
  const p = { id: 'a', type: 'life', premium: 10, cover: 500, frequency: 'quarterly', due: '2026-12-30', until: '2027-06-30' };
  assert.equal(premiumsLeft(p, '2026-11-30'), 3);
  assert.equal(nextDue(p, '2027-06-30'), '2027-06-30');
  assert.equal(nextDue(p, '2027-07-01'), null);
  const done = summariseInsurance({ items: [p], today: '2027-07-01' });
  assert.deepEqual([done.yearly, done.cover.life, done.policies[0].left], [0, 500, 0]);
  assert.equal(summariseInsurance({ items: [p], today: '2026-11-30' }).policies[0].leftAmount, 30);
  assert.equal(premiumsLeft({ ...p, until: undefined }, '2026-11-30'), null);
  const draft = { premium: '10', due: '2026-12-30' };
  assert.equal(checkPolicy({ ...draft, until: '2026-12-01' }).ok, false);
  assert.equal(checkPolicy({ ...draft, until: '' }).item.until, undefined);
});

test('upcomingPremiums gives the soonest due, all that share the date, and nothing once paid up', () => {
  const items = [
    { id: 'a', owner: 'Yash', premium: 1, frequency: 'yearly', due: '2027-02-01' },
    { id: 'b', owner: 'Yash', premium: 2, frequency: 'quarterly', due: '2026-12-30' },
    { id: 'c', owner: 'Kruti', premium: 3, frequency: 'yearly', due: '2026-12-30' },
    { id: 'd', owner: 'Yash', premium: 4, frequency: 'yearly', due: '2020-01-01', until: '2021-01-01' },
  ];
  const today = '2026-11-30';
  assert.deepEqual(upcomingPremiums({ items, today }).map((p) => [p.id, p.days]), [['b', 30], ['c', 30]]);
  assert.deepEqual(upcomingPremiums({ items, owner: 'Yash', today }).map((p) => p.id), ['b']);
  assert.deepEqual(upcomingPremiums({ items: [items[3]], today }), []);
  assert.deepEqual(upcomingPremiums({ today }), []);
});
