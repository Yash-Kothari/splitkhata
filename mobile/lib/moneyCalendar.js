// Every dated money matter in the next few months in one list: premiums, card bills, instalments, maturities, tax dates
// and the dates units change. Pure; tested in tests/overview.test.mjs.
import { addDaysISO, daysBetween, isIsoDate, ownerOf } from './portfolio.js';
import { nextDue } from './insurance.js';
import { nextAdvanceDate } from './gainsReport.js';
import { financialYear } from './portfolioLedger.js';

export const CALENDAR_DAYS = 90;
const UNIT_KINDS = { longTerm: 'Units Turn Long Term', exitLoad: 'Exit Load Falls', unlock: 'Lock-In Ends' };

// `dates` is upcomingDates' result; `bills` [{ id, name, amount, dueDate }]; `items` the net worth entries.
export function moneyCalendar({ policies = [], bills = [], items = [], goals = [], dates = null, owner = null, today, days = CALENDAR_DAYS }) {
  const until = addDaysISO(today, days);
  const out = [];
  const add = (date, kind, name, amount = null, key = `${kind}|${name}|${date}`) => {
    if (date <= until) out.push({ key, date, kind, name, amount, days: daysBetween(today, date) });
  };
  for (const p of policies.filter((x) => !owner || x.owner === owner)) {
    let due = nextDue(p, today);
    while (due && due <= until) {
      add(due, 'Premium', p.name, Number(p.premium) || 0, `premium|${p.id}|${due}`);
      due = nextDue(p, addDaysISO(due, 1));
    }
  }
  for (const b of bills) if (b.amount > 0) add(b.dueDate, 'Card Bill', b.name, b.amount, `bill|${b.id}`);
  for (const i of items) {
    if ((!owner || ownerOf(i) === owner) && isIsoDate(i.maturity) && i.maturity >= today) add(i.maturity, 'Matures', i.name, Number(i.amount) || null, `maturity|${i.id}`);
  }
  for (const g of goals) if (g.date >= today) add(g.date, 'Goal Date', g.name, Number(g.target) || null, `goal|${g.id}`);
  const advance = nextAdvanceDate(today);
  if (advance) add(advance, 'Tax', 'Advance tax instalment');
  add(financialYear(today).end, 'Tax', 'Financial year ends: last day to book gains or losses');
  for (const [kind, label] of Object.entries(UNIT_KINDS)) {
    for (const e of dates?.[kind] || []) add(e.first, label, e.short, e.value, `${kind}|${e.id}`);
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
