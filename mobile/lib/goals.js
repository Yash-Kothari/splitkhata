// Goals: will an amount be there by a date, given what is set aside, what is added each month and an assumed return. An
// illustration of arithmetic, not a forecast. Pure; tested in tests/goals.test.mjs.
import { isIsoDate } from './portfolio.js';

// SIP days in a month, for turning the daily plan into a monthly figure.
export const TRADING_DAYS = 21;

export const monthsUntil = (today, date) => {
  const [y1, m1] = today.split('-').map(Number);
  const [y2, m2] = date.split('-').map(Number);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1));
};

export function goalProgress(goal, { investments = 0, sipMonthly = 0, today }) {
  const months = monthsUntil(today, goal.date);
  const start = goal.useInvestments ? investments : Number(goal.saved) || 0;
  const monthly = goal.useSips ? sipMonthly : Number(goal.monthly) || 0;
  const r = (1 + (Number(goal.returnPct) || 0) / 100) ** (1 / 12) - 1;
  const growth = (1 + r) ** months;
  // One unit added at the end of each month, grown to the date.
  const perMonth = r ? (growth - 1) / r : months;
  const projected = start * growth + monthly * perMonth;
  const short = Math.max(0, goal.target - projected);
  const needed = perMonth > 0 ? Math.max(0, (goal.target - start * growth) / perMonth) : null;
  return { months, start, monthly, projected, short, needed, onTrack: short < 1, pct: Math.min(100, (projected / goal.target) * 100) };
}

const number = (v) => {
  const t = String(v ?? '').replace(/[\s,]/g, '');
  return /^(\d+(\.\d+)?|\.\d+)$/.test(t) ? Number(t) : null;
};

export function checkGoal(draft, { today }) {
  const name = String(draft.name || '').trim();
  if (!name) return { ok: false, error: 'Give the goal a name.' };
  const target = number(draft.target);
  if (!(target > 0)) return { ok: false, error: 'Enter the amount you want to reach.' };
  if (!isIsoDate(draft.date) || draft.date <= today) return { ok: false, error: 'Choose a date after today.' };
  const returnPct = number(draft.returnPct);
  if (returnPct == null || returnPct > 40) return { ok: false, error: 'Enter an assumed return between 0 and 40 percent a year.' };
  const item = { id: draft.id, name, target, date: draft.date, returnPct, useInvestments: Boolean(draft.useInvestments), useSips: Boolean(draft.useSips) };
  for (const field of ['saved', 'monthly']) {
    if (field === 'saved' ? item.useInvestments : item.useSips) continue;
    const what = field === 'saved' ? 'already set aside' : 'added each month';
    const text = String(draft[field] ?? '').trim();
    const n = text ? number(text) : 0;
    if (n == null) return { ok: false, error: `The amount ${what} must be a number.` };
    item[field] = n;
  }
  return { ok: true, item };
}
