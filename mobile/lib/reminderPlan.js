// Which phone reminders to schedule. They say what is due, never an amount, as they show on a locked screen. Pure; tested
// in tests/reminderPlan.test.mjs.
import { addDaysISO } from './portfolio.js';
import { nextDue, addMonthsISO } from './insurance.js';
import { listRecentCardCycles } from './utils.js';

export const REMINDER_TYPES = [
  ['cards', 'Card Bills', '3 days before each card’s due date'],
  ['cas', 'Monthly CAS', 'On the 1st, to bring in the statement'],
  ['sip', 'SIP Money', 'Every Monday, to check the bank balance covers the week'],
  ['insurance', 'Insurance Premiums', 'A week before and on the day'],
];
export const NO_REMINDERS = { cards: false, cas: false, sip: false, insurance: false };
// iOS keeps at most 64 waiting notifications for an app.
export const MAX_REMINDERS = 60;
const DAYS_AHEAD = 120;

export function planReminders({ settings = NO_REMINDERS, cards = [], policies = [], hasSips = false, today }) {
  const end = addDaysISO(today, DAYS_AHEAD);
  const out = [];
  // Only days after today: one for today may already be past its hour.
  const add = (id, date, title, body) => {
    if (date > today && date <= end) out.push({ id: `${id}_${date}`, date, title, body });
  };
  if (settings.cards) {
    for (const card of cards) {
      if (!card.billingCycleDay || card.active === false) continue;
      const offset = Number.isFinite(Number(card.dueDateOffsetDays)) ? Number(card.dueDateOffsetDays) : 20;
      for (let n = -1; n <= 5; n += 1) {
        const [cycle] = listRecentCardCycles(card.billingCycleDay, addMonthsISO(today, n), 1);
        const due = addDaysISO(cycle.cycleEnd, offset);
        add(`card_${card.id}`, addDaysISO(due, -3), 'Card Bill Due Soon', `${card.name} is due on ${due.slice(8)}/${due.slice(5, 7)}.`);
      }
    }
  }
  if (settings.cas) {
    for (let n = 1; n <= 4; n += 1) add('cas', addMonthsISO(`${today.slice(0, 7)}-01`, n), 'Monthly Statement', 'Bring in this month’s CAS and open Portfolio to save last month’s net worth.');
  }
  if (settings.sip && hasSips) {
    for (let d = addDaysISO(today, 1); d <= end; d = addDaysISO(d, 1)) {
      if (new Date(`${d}T00:00:00Z`).getUTCDay() === 1) add('sip', d, 'This Week’s SIPs', 'Check the bank balance covers them.');
    }
  }
  if (settings.insurance) {
    for (const p of policies) {
      let due = nextDue(p, today);
      for (let i = 0; due && due <= end && i < 6; i += 1) {
        add(`policy_${p.id}_week`, addDaysISO(due, -7), 'Premium Due in a Week', p.name);
        add(`policy_${p.id}_day`, due, 'Premium Due Today', p.name);
        due = nextDue(p, addDaysISO(due, 1));
      }
    }
  }
  const seen = new Set();
  return out
    .filter((r) => !seen.has(r.id) && seen.add(r.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .slice(0, MAX_REMINDERS);
}
