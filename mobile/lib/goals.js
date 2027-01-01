// Goals: will an amount be there by a date, given what is set aside, what is added each month and an assumed return. An
// illustration of arithmetic, not a forecast. Pure; tested in tests/goals.test.mjs.
import { isIsoDate, ownerOf, SIP_DAYS_A_MONTH } from './portfolio.js';
import { itemValue, monthlyOn } from './netWorth.js';

// For turning the daily SIP plan into a monthly figure.
export { SIP_DAYS_A_MONTH };

export const monthsUntil = (today, date) => {
  const [y1, m1] = today.split('-').map(Number);
  const [y2, m2] = date.split('-').map(Number);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1));
};

// Balances meant for retirement and mostly locked until then, so a goal counts them only when asked to.
const RETIREMENT_KINDS = ['epf', 'ppf', 'nps'];

// What those Net Worth entries are worth today and what goes into them each month, for one person or everyone.
export function retirementMoney({ items = [], owner = null, prices = {}, today }) {
  const mine = items.filter((i) => RETIREMENT_KINDS.includes(i.kind) && (!owner || ownerOf(i) === owner));
  return {
    value: mine.reduce((a, i) => a + itemValue(i, prices, today).value, 0),
    monthly: mine.reduce((a, i) => a + monthlyOn(i, today), 0),
  };
}

// A goal with no `owner` is shared. One person's view shows their goals and the shared ones.
export const goalsFor = (goals, view) => (goals || []).filter((g) => !view || !g.owner || g.owner === view);

// Money after `months` of growth at a yearly return, with `monthly` added at the end of each month.
function grown(start, monthly, returnPct, months) {
  const r = (1 + (Number(returnPct) || 0) / 100) ** (1 / 12) - 1;
  const growth = (1 + r) ** months;
  return start * growth + monthly * (r ? (growth - 1) / r : months);
}

// What a goal needs `months` from now. A goal with `inflate` has its amount typed at today's prices, so it rises with them.
export const wantedAfter = (goal, months, inflationPct) =>
  goal.inflate ? goal.target * (1 + (Number(inflationPct) || 0) / 100) ** (months / 12) : goal.target;
export const wantedOn = (goal, today, inflationPct) => wantedAfter(goal, monthsUntil(today, goal.date), inflationPct);

// A goal's money today and at the end of each year up to its date, from goalProgress's figures, for its graph. The last
// point is the projected amount.
export function goalPath(goal, today) {
  const { start, monthly, returnPct, months, inflationPct } = goal;
  const year = Number(today.slice(0, 4));
  const out = [{ year, value: start, wanted: wantedAfter(goal, 0, inflationPct) }];
  // Months left in this year, then twelve at a time.
  for (let m = 12 - Number(today.slice(5, 7)), y = year; ; m += 12, y += 1) {
    const at = Math.min(m, months);
    if (at > 0) out.push({ year: y, value: grown(start, monthly, returnPct, at), wanted: wantedAfter(goal, at, inflationPct) });
    if (m >= months) return out;
  }
}

export function goalProgress(goal, { investments = 0, sipMonthly = 0, retirement = null, inflationPct = 0, today }) {
  const months = monthsUntil(today, goal.date);
  const locked = goal.includeRetirement && retirement ? retirement : { value: 0, monthly: 0 };
  const start = (goal.useInvestments ? investments : Number(goal.saved) || 0) + locked.value;
  const monthly = (goal.useSips ? sipMonthly : Number(goal.monthly) || 0) + locked.monthly;
  const r = (1 + (Number(goal.returnPct) || 0) / 100) ** (1 / 12) - 1;
  const growth = (1 + r) ** months;
  // One unit added at the end of each month, grown to the date.
  const perMonth = r ? (growth - 1) / r : months;
  const projected = start * growth + monthly * perMonth;
  const wanted = wantedAfter(goal, months, inflationPct);
  const short = Math.max(0, wanted - projected);
  const needed = perMonth > 0 ? Math.max(0, (wanted - start * growth) / perMonth) : null;
  return { months, start, monthly, locked, wanted, inflationPct, projected, short, needed, onTrack: short < 1, pct: wanted > 0 ? Math.min(100, (projected / wanted) * 100) : 0 };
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
  if (draft.includeRetirement) item.includeRetirement = true;
  if (draft.inflate) item.inflate = true;
  if (draft.owner) item.owner = draft.owner;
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
