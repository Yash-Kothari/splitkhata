import test from 'node:test';
import assert from 'node:assert/strict';
import { goalProgress, checkGoal, monthsUntil, retirementMoney, goalsFor, goalPath } from '../lib/goals.js';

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

test('EPF, PPF and NPS count only for a goal that includes them', () => {
  const today = '2026-12-04';
  const items = [
    { kind: 'epf', owner: 'Yash', amount: 300, monthly: 20, asOf: today },
    { kind: 'nps', owner: 'Yash', asOf: today, holdings: [{ scheme: 'a', units: 2, nav: 50 }] },
    { kind: 'ppf', owner: 'Kruti', amount: 40, asOf: today },
    { kind: 'savings', owner: 'Yash', amount: 999, asOf: today },
  ];
  const mine = retirementMoney({ items, owner: 'Yash', prices: { nps: { a: 60 } }, today });
  assert.deepEqual(mine, { value: 420, monthly: 20 });
  assert.equal(retirementMoney({ items, today }).value, 440);
  const goal = { target: 1000, date: '2027-12-01', saved: 100, monthly: 10, returnPct: 0 };
  assert.equal(goalProgress(goal, { retirement: mine, today }).start, 100);
  const withIt = goalProgress({ ...goal, includeRetirement: true }, { retirement: mine, today });
  assert.deepEqual([withIt.start, withIt.monthly], [520, 30]);
  const draft = { name: 'Retire', target: '5', date: '2040-01-01', returnPct: '10', includeRetirement: true };
  assert.equal(checkGoal(draft, { today }).item.includeRetirement, true);
});

test('a goal is one person’s or shared, and a view shows theirs and the shared ones', () => {
  const goals = [{ id: 's' }, { id: 'y', owner: 'Yash' }, { id: 'k', owner: 'Kruti' }];
  const ids = (view) => goalsFor(goals, view).map((g) => g.id);
  assert.deepEqual([ids(null), ids('Yash')], [['s', 'y', 'k'], ['s', 'y']]);
  const draft = { name: 'Car', target: '5', date: '2040-01-01', returnPct: '10' };
  assert.equal(checkGoal({ ...draft, owner: 'Kruti' }, { today: '2026-12-04' }).item.owner, 'Kruti');
  assert.equal(checkGoal({ ...draft, owner: '' }, { today: '2026-12-04' }).item.owner, undefined);
});

test('the graph runs from today to the goal date and ends on the projected amount', () => {
  const today = '2026-12-04';
  const goal = { target: 1000000, date: '2029-06-30', returnPct: 10, saved: 100000, monthly: 10000 };
  const g = { ...goal, ...goalProgress(goal, { today }) };
  const points = goalPath(g, today);
  assert.deepEqual(points.map((p) => p.year), [2026, 2027, 2028, 2029]);
  assert.equal(points[0].value, 100000);
  assert.ok(points.every((p, i) => !i || p.value > points[i - 1].value));
  assert.ok(Math.abs(points[points.length - 1].value - g.projected) < 0.01);
  // A date in this same year needs only two points.
  const soon = goalPath({ start: 1, monthly: 0, returnPct: 10, months: 2 }, '2026-01-10');
  assert.deepEqual(soon.map((p) => p.year), [2026, 2026]);
});

test('an amount at today’s prices rises with inflation until the date', () => {
  const today = '2026-12-01';
  const goal = { target: 1000, date: '2028-12-01', saved: 1000, monthly: 0, returnPct: 0 };
  const fixed = goalProgress(goal, { inflationPct: 10, today });
  assert.deepEqual([fixed.wanted, fixed.onTrack], [1000, true]);
  const rising = goalProgress({ ...goal, inflate: true }, { inflationPct: 10, today });
  assert.equal(Math.round(rising.wanted), 1210);
  assert.equal(Math.round(rising.short), 210);
  assert.equal(Math.round(rising.needed * 24), 210);
  assert.equal(Math.floor(rising.pct), 82);
  assert.deepEqual(goalPath({ ...goal, ...rising, inflate: true }, today).map((p) => Math.round(p.wanted)), [1000, 1100, 1210]);
  const draft = { name: 'Car', target: '5', date: '2030-01-01', returnPct: '10', inflate: true };
  assert.equal(checkGoal(draft, { today }).item.inflate, true);
  assert.equal(checkGoal({ ...draft, inflate: false }, { today }).item.inflate, undefined);
});
