// Every dated money matter in the next few months in one list: premiums, card bills, installments, maturities, tax dates
// and the dates units change. Pure; tested in tests/overview.test.mjs.
import { addDaysISO, daysBetween, isIsoDate, ownerOf } from './portfolio.js';
import { duesUntil } from './insurance.js';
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
    for (const due of duesUntil(p, today, until)) add(due, 'Premium', p.name, Number(p.premium) || 0, `premium|${p.id}|${due}`);
  }
  for (const b of bills) if (b.amount > 0) add(b.dueDate, 'Card Bill', b.name, b.amount, `bill|${b.id}`);
  for (const i of items) {
    if ((!owner || ownerOf(i) === owner) && isIsoDate(i.maturity) && i.maturity >= today) add(i.maturity, 'Matures', i.name, Number(i.amount) || null, `maturity|${i.id}`);
  }
  for (const g of goals) if (g.date >= today) add(g.date, 'Goal Date', g.name, Number(g.target) || null, `goal|${g.id}`);
  const advance = nextAdvanceDate(today);
  if (advance) add(advance, 'Tax', 'Advance tax installment');
  add(financialYear(today).end, 'Tax', 'Financial year ends: last day to book gains or losses');
  // Daily SIPs change units in many funds at once, so each kind of change is one line a month, not one a fund; it would
  // otherwise bury the premiums and tax dates.
  for (const [kind, label] of Object.entries(UNIT_KINDS)) {
    const byMonth = new Map();
    for (const e of dates?.[kind] || []) {
      const month = e.first.slice(0, 7);
      const at = byMonth.get(month) || { date: e.first, value: 0, funds: new Map() };
      if (e.first < at.date) at.date = e.first;
      at.value += e.value;
      at.funds.set(e.key, e.short);
      byMonth.set(month, at);
    }
    for (const [month, at] of byMonth) {
      const names = [...at.funds.values()];
      add(at.date, label, names.length === 1 ? names[0] : `Units in ${names.length} Funds`, at.value, `${kind}|${month}`);
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
