import test from 'node:test';
import assert from 'node:assert/strict';
import { goalProgress, checkGoal, monthsUntil } from '../lib/goals.js';

test('a goal grows what is set aside and what is added', () => {
  assert.equal(monthsUntil('2026-11-29', '2027-11-01'), 12);
  const flat = goalProgress({ target: 2000, date: '2027-11-01', saved: 400, monthly: 100, returnPct: 0 }, { today: '2026-11-29' });
  assert.deepEqual([flat.projected, flat.short, flat.needed, flat.onTrack], [1600, 400, 1600 / 12, false]);
  const grown = goalProgress({ target: 1000, date: '2027-11-01', useInvestments: true, useSips: true, returnPct: 12 }, { investments: 1000, sipMonthly: 10, today: '2026-11-29' });
  assert.ok(grown.projected > 1240 && grown.projected < 1250);
  assert.equal(grown.onTrack, true);
  assert.equal(grown.needed, 0);
});

test('a goal needs a name, an amount and a later date', () => {
  const draft = { name: 'Car', target: '10,00,000', date: '2028-01-01', returnPct: '10', saved: '', monthly: '5000' };
  assert.deepEqual(checkGoal(draft, { today: '2026-11-29' }).item.target, 1000000);
  assert.equal(checkGoal({ ...draft, date: '2026-11-29' }, { today: '2026-11-29' }).ok, false);
  assert.equal(checkGoal({ ...draft, name: ' ' }, { today: '2026-11-29' }).ok, false);
});
