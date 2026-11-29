import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonthsISO, nextDue, summariseInsurance, checkPolicy } from '../lib/insurance.js';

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
