// Insurance policies typed in Settings: cover, premiums and when the next one is due. Pure; tested in
// tests/insurance.test.mjs.
import { daysBetween, isIsoDate } from './portfolio.js';
import { DUE_NOTICE_DAYS } from './dueNotice.js';

export const POLICY_TYPES = [
  ['term', 'Term Life'],
  ['health', 'Health'],
  ['vehicle', 'Vehicle'],
  ['life', 'Other Life'],
  ['other', 'Other'],
];
export const typeLabel = (type) => POLICY_TYPES.find(([k]) => k === type)?.[1] || 'Other';
export const FREQUENCIES = [
  ['yearly', 'Yearly', 12],
  ['half', 'Every 6 Months', 6],
  ['quarterly', 'Every 3 Months', 3],
  ['monthly', 'Monthly', 1],
];
const stepOf = (frequency) => Number(FREQUENCIES.find(([k]) => k === frequency)?.[2]) || 12;

// `months` after a date, staying in the month when the day does not exist in it.
export function addMonthsISO(date, months) {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

// Premiums are marked paid from this date on; anything due before it is taken as paid.
export const PAID_FROM = '2026-12-01';
// A premium is raised, and can be marked paid, from this many days before it is due: the same notice as a card bill.
export const PREMIUM_NOTICE_DAYS = DUE_NOTICE_DAYS;

// The policy's due dates in order, up to the last premium when one is named.
function* schedule(policy) {
  if (!isIsoDate(policy.due)) return;
  const step = stepOf(policy.frequency);
  for (let n = 0; n < 2400; n += 1) {
    const date = addMonthsISO(policy.due, n * step);
    if (policy.until && date > policy.until) return;
    yield date;
  }
}

// Not marked paid, and either still to come or due since marking began.
const owed = (policy, date, today) => !(isIsoDate(policy.paid) && date <= policy.paid) && (date >= today || date >= PAID_FROM);

// Every premium still owed up to `end`, oldest first; an earlier one stays here until it is marked paid.
export function duesUntil(policy, today, end) {
  const out = [];
  for (const date of schedule(policy)) {
    if (date > end) break;
    if (owed(policy, date, today)) out.push(date);
  }
  return out;
}

// The earliest premium owed (before today when it is overdue), or null once all are paid.
export function nextDue(policy, today) {
  for (const date of schedule(policy)) if (owed(policy, date, today)) return date;
  return null;
}

// How many premiums are still to come, from the next one to the last. Null when the policy names no last premium.
export function premiumsLeft(policy, today) {
  return isIsoDate(policy.until) ? duesUntil(policy, today, policy.until).length : null;
}

// The policy with its premium due on `date` marked paid.
export const markPaid = (items, id, date) => items.map((p) => (p.id === id ? { ...p, paid: date } : p));

// Takes the last mark back.
export function undoPaid(items, id) {
  return items.map((p) => {
    if (p.id !== id || !p.paid) return p;
    const { paid, ...rest } = p;
    let before = null;
    for (const date of schedule(p)) {
      if (date >= paid) break;
      before = date;
    }
    return before ? { ...rest, paid: before } : rest;
  });
}

export function summariseInsurance({ items = [], owner = null, today }) {
  const mine = items.filter((p) => !owner || p.owner === owner);
  const policies = mine
    .map((p) => {
      const date = nextDue(p, today);
      const left = premiumsLeft(p, today);
      return {
        ...p,
        next: date,
        days: date ? daysBetween(today, date) : null,
        left,
        leftAmount: left == null ? null : left * (Number(p.premium) || 0),
        // A policy that is paid up costs nothing a year, though its cover still counts.
        yearly: date ? (Number(p.premium) || 0) * (12 / stepOf(p.frequency)) : 0,
      };
    })
    .sort((a, b) => (a.next || '9999').localeCompare(b.next || '9999'));
  const cover = {};
  for (const p of policies) if (p.cover) cover[p.type] = (cover[p.type] || 0) + p.cover;
  return { policies, cover, yearly: policies.reduce((a, p) => a + p.yearly, 0) };
}

// Unpaid premiums that are overdue or due within the notice days, soonest first.
export const premiumsDueNow = ({ items = [], owner = null, today }) =>
  summariseInsurance({ items, owner, today }).policies.filter((p) => p.next && p.days <= PREMIUM_NOTICE_DAYS);

const number = (v) => {
  const t = String(v ?? '').replace(/[\s,]/g, '');
  return /^(\d+(\.\d+)?|\.\d+)$/.test(t) ? Number(t) : null;
};

export function checkPolicy(draft) {
  const type = POLICY_TYPES.some(([k]) => k === draft.type) ? draft.type : 'other';
  const item = { id: draft.id, type, name: String(draft.name || '').trim() || typeLabel(type), owner: draft.owner, frequency: FREQUENCIES.some(([k]) => k === draft.frequency) ? draft.frequency : 'yearly' };
  // Cover an employer pays for has an amount and nothing to pay, so no premium, due date or reminder.
  if (draft.employer) {
    const cover = number(draft.cover);
    if (!(cover > 0)) return { ok: false, error: 'Enter the cover your employer gives.' };
    return { ok: true, item: { id: item.id, type, name: item.name, owner: item.owner, employer: true, cover } };
  }
  const premium = number(draft.premium);
  if (!(premium > 0)) return { ok: false, error: 'Enter the premium.' };
  item.premium = premium;
  if (String(draft.cover ?? '').trim()) {
    const cover = number(draft.cover);
    if (!(cover > 0)) return { ok: false, error: 'The cover must be a number above zero, or left empty.' };
    item.cover = cover;
  }
  if (!isIsoDate(draft.due)) return { ok: false, error: 'Choose when the next premium is due.' };
  item.due = draft.due;
  // Editing a policy keeps what was marked paid.
  if (isIsoDate(draft.paid)) item.paid = draft.paid;
  const until = String(draft.until ?? '').trim();
  if (until) {
    if (!isIsoDate(until) || until < draft.due) return { ok: false, error: 'The last premium cannot be before the next one.' };
    item.until = until;
  }
  return { ok: true, item };
}
