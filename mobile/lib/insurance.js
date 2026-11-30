// Insurance policies typed in Settings: cover, premiums and when the next one is due. Pure; tested in
// tests/insurance.test.mjs.
import { addDaysISO, daysBetween, isIsoDate } from './portfolio.js';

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

// The first due date on or after today, or null once the last premium (`until`, when given) has passed. A date is rolled
// forward on the assumption that the earlier premium was paid.
export function nextDue(policy, today) {
  if (!isIsoDate(policy.due)) return null;
  let n = 0;
  let date = policy.due;
  while (date < today) {
    n += 1;
    date = addMonthsISO(policy.due, n * stepOf(policy.frequency));
  }
  return policy.until && date > policy.until ? null : date;
}

// How many premiums are still to come, from the next one to the last. Null when the policy names no last premium.
export function premiumsLeft(policy, today) {
  if (!isIsoDate(policy.until)) return null;
  let count = 0;
  for (let due = nextDue(policy, today); due && count < 1200; due = nextDue(policy, addDaysISO(due, 1))) count += 1;
  return count;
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

// The premium or premiums due soonest (several may share a date), or none when every policy is paid up.
export function upcomingPremiums({ items = [], owner = null, today }) {
  const { policies } = summariseInsurance({ items, owner, today });
  return policies.filter((p) => p.next && p.next === policies[0].next);
}

const number = (v) => {
  const t = String(v ?? '').replace(/[\s,]/g, '');
  return /^(\d+(\.\d+)?|\.\d+)$/.test(t) ? Number(t) : null;
};

export function checkPolicy(draft) {
  const type = POLICY_TYPES.some(([k]) => k === draft.type) ? draft.type : 'other';
  const item = { id: draft.id, type, name: String(draft.name || '').trim() || typeLabel(type), owner: draft.owner, frequency: FREQUENCIES.some(([k]) => k === draft.frequency) ? draft.frequency : 'yearly' };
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
  if (draft.until) {
    if (!isIsoDate(draft.until) || draft.until < draft.due) return { ok: false, error: 'The last premium cannot be before the next one.' };
    item.until = draft.until;
  }
  return { ok: true, item };
}
