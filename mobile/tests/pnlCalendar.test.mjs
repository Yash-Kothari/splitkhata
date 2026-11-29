import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarWeeks, dayStats, shortAmount } from '../lib/pnlCalendar.js';

test('the month grid starts on a Monday', () => {
  const weeks = calendarWeeks({ year: 2026, month: 11 });
  assert.equal(weeks[0].indexOf('2026-11-01'), 6);
  assert.equal(weeks.flat().filter(Boolean).length, 30);
  assert.ok(weeks.every((w) => w.length === 7));
});

test('up and down days, the best and the worst', () => {
  const s = dayStats({ '2026-11-02': 10, '2026-11-03': -30, '2026-11-04': 0 });
  assert.deepEqual([s.total, s.up, s.down, s.best[0], s.worst[0]], [-20, 1, 1, '2026-11-02', '2026-11-03']);
  assert.equal(dayStats({}), null);
  assert.deepEqual([850, -12400, 1250, 123456, -0.2].map(shortAmount), ['850', '-12k', '1.3k', '1.2L', '0']);
});
