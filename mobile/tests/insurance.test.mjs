import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonthsISO, nextDue, premiumsLeft, summariseInsurance, checkPolicy, duesUntil, markPaid, undoPaid, premiumsDueNow } from '../lib/insurance.js';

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
  assert.equal(nextDue({ ...p, paid: '2027-03-30' }, '2027-06-30'), '2027-06-30');
  const last = { ...p, paid: '2027-06-30' };
  assert.equal(nextDue(last, '2027-07-01'), null);
  const done = summariseInsurance({ items: [last], today: '2027-07-01' });
  assert.deepEqual([done.yearly, done.cover.life, done.policies[0].left], [0, 500, 0]);
  assert.equal(summariseInsurance({ items: [p], today: '2026-11-30' }).policies[0].leftAmount, 30);
  assert.equal(premiumsLeft({ ...p, until: undefined }, '2026-11-30'), null);
  const draft = { premium: '10', due: '2026-12-30' };
  assert.equal(checkPolicy({ ...draft, until: '2026-12-01' }).ok, false);
  assert.equal(checkPolicy({ ...draft, until: '' }).item.until, undefined);
});

test('a premium stays owed after its date until it is marked paid', () => {
  const items = [{ id: 'a', premium: 10, frequency: 'monthly', due: '2026-12-10' }];
  assert.equal(nextDue(items[0], '2026-12-20'), '2026-12-10');
  assert.deepEqual(duesUntil(items[0], '2027-01-15', '2027-02-28'), ['2026-12-10', '2027-01-10', '2027-02-10']);
  assert.equal(summariseInsurance({ items, today: '2026-12-20' }).policies[0].days, -10);
  const paid = markPaid(items, 'a', '2026-12-10');
  assert.equal(nextDue(paid[0], '2026-12-05'), '2027-01-10');
  assert.deepEqual(undoPaid(paid, 'a'), items);
  assert.equal(undoPaid(markPaid(items, 'a', '2027-01-10'), 'a')[0].paid, '2026-12-10');
});

test('dates from before paid marking began are taken as paid, and an edit keeps the mark', () => {
  assert.equal(nextDue({ due: '2026-11-05', frequency: 'monthly' }, '2026-12-03'), '2026-12-05');
  assert.equal(checkPolicy({ premium: '10', due: '2026-12-30', paid: '2026-12-30' }).item.paid, '2026-12-30');
});

test('the tab counts premiums due within five days, like card bills, until marked paid', () => {
  const items = [{ id: 'a', premium: 1, frequency: 'yearly', due: '2026-12-30' }];
  assert.equal(premiumsDueNow({ items, today: '2026-12-24' }).length, 0);
  assert.equal(premiumsDueNow({ items, today: '2026-12-25' }).length, 1);
  assert.equal(premiumsDueNow({ items, today: '2027-01-10' }).length, 1);
  assert.equal(premiumsDueNow({ items: markPaid(items, 'a', '2026-12-30'), today: '2026-12-25' }).length, 0);
});

test('employer cover needs only an amount, counts as cover and is never due', () => {
  const draft = { id: 'e', type: 'health', owner: 'Yash', employer: true, cover: '5,00,000', premium: '', due: '2026-12-05', paid: '2026-12-05' };
  const { ok, item } = checkPolicy(draft);
  assert.equal(ok, true);
  assert.deepEqual(item, { id: 'e', type: 'health', name: 'Health', owner: 'Yash', employer: true, cover: 500000 });
  assert.equal(checkPolicy({ ...draft, cover: '' }).ok, false);
  const s = summariseInsurance({ items: [item], today: '2026-12-03' });
  assert.deepEqual([s.cover.health, s.yearly, s.policies[0].next], [500000, 0, null]);
  assert.deepEqual(duesUntil(item, '2026-12-03', '2027-12-31'), []);
});
