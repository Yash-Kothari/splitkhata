// Insurance policies typed in Settings: cover, premiums and when the next one is due. Pure; tested in
// tests/insurance.test.mjs.
import { daysBetween, isIsoDate } from './portfolio.js';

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

// The first due date on or after today. A date is rolled forward on the assumption that the earlier premium was paid.
export function nextDue(policy, today) {
  if (!isIsoDate(policy.due)) return null;
  let n = 0;
  let date = policy.due;
  while (date < today) {
    n += 1;
    date = addMonthsISO(policy.due, n * stepOf(policy.frequency));
  }
  return date;
}

export function summariseInsurance({ items = [], owner = null, today }) {
  const mine = items.filter((p) => !owner || p.owner === owner);
  const policies = mine
    .map((p) => {
      const date = nextDue(p, today);
      return { ...p, next: date, days: date ? daysBetween(today, date) : null, yearly: (Number(p.premium) || 0) * (12 / stepOf(p.frequency)) };
    })
    .sort((a, b) => (a.next || '9999').localeCompare(b.next || '9999'));
  const cover = {};
  for (const p of policies) if (p.cover) cover[p.type] = (cover[p.type] || 0) + p.cover;
  return { policies, cover, yearly: policies.reduce((a, p) => a + p.yearly, 0) };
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
  return { ok: true, item };
}
