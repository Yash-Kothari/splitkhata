// Value and daily P&L for any stretch of the past, worked out from each fund's transaction history: the units held on a
// day are what had been bought and not yet sold by then. Pure; tested in tests/portfolioPeriod.test.mjs.
import { addDaysISO, isStock, navOnOrBefore } from './portfolio.js';
import { replayLots } from './portfolioLedger.js';

const EPS = 0.0005;
// Far enough back to find the trading day before a period starts, across weekends and holidays.
export const LEAD_DAYS = 12;

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// A month ({ year, month: 1-12 }) or a whole year (month 0), never past today.
export function periodBounds({ year, month }, today) {
  const mm = (n) => String(n).padStart(2, '0');
  const from = `${year}-${mm(month || 1)}-01`;
  const last = month ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 31;
  const end = `${year}-${mm(month || 12)}-${mm(last)}`;
  return { from, to: end > today ? today : end };
}

export const periodName = ({ year, month }) => (month ? `${MONTH_NAMES[month - 1]} ${year}` : String(year));

// The first day anything was bought, among these funds.
export function firstTradeDate(funds, ledgers) {
  let first = null;
  for (const f of funds || []) {
    for (const e of ledgers?.[f.key]?.events || []) if (!first || e.date < first) first = e.date;
  }
  return first;
}

// A fund's prices over time. A fund that took over another (`mergedFrom: { schemeCode, date, oldUnitsPerUnit }`) holds
// converted units for money that was then in the old scheme, so before the merger date a unit is worth the old scheme's
// price times the old units it replaced. Without those prices the earlier days stay unpriced rather than wrong.
export const mergerOf = (fund) => {
  const m = fund?.mergedFrom;
  return m?.schemeCode && m.date && Number(m.oldUnitsPerUnit) > 0 ? m : null;
};

export function priceSeries(fund, navByCode) {
  const own = navByCode?.[String(fund.schemeCode)] || [];
  const m = mergerOf(fund);
  if (!m) return own;
  const old = (navByCode?.[String(m.schemeCode)] || []).filter(([d]) => d < m.date).map(([d, v]) => [d, v * Number(m.oldUnitsPerUnit)]);
  return [...old, ...own.filter(([d]) => d >= m.date)];
}

// The scheme codes whose prices from `start` to `to` the stored ones do not reach back far enough for.
export function codesToFetch(funds, navByCode, start, to) {
  const out = new Set();
  const want = (code) => {
    if (!(navByCode?.[String(code)]?.[0]?.[0] <= start)) out.add(String(code));
  };
  for (const f of funds) {
    const m = mergerOf(f);
    if (!m || to >= m.date) want(f.schemeCode);
    if (m && start < m.date) want(m.schemeCode);
  }
  return [...out];
}

const unitsOn = (events, date) => events.reduce((a, e) => (e.date <= date ? a + e.units : a), 0);

// The funds that were held at some point in the stretch (including the day before it, which its first P&L needs).
export function fundsHeldIn(funds, ledgers, from, to) {
  const lead = addDaysISO(from, -1);
  return (funds || []).filter((f) => {
    const events = ledgers?.[f.key]?.events;
    if (isStock(f) || !events) return false;
    return unitsOn(events, lead) > EPS || events.some((e) => e.date >= from && e.date <= to);
  });
}

// Same shape as computeHistory: dates, value, invested (cost of the units held) and day (each day's change on the units
// held the day before). The first date is the last trading day before `from`, when there is one. `unpriced` names funds
// that were held but have no price for the stretch, so the figures leave them out.
export function computePeriodHistory({ funds, ledgers, navByCode, from, to }) {
  const held = fundsHeldIn(funds, ledgers, from, to);
  const start = addDaysISO(from, -LEAD_DAYS);
  const priced = [];
  const unpriced = [];
  for (const f of held) {
    const series = priceSeries(f, navByCode);
    if (series.some(([d]) => d >= start && d <= to)) priced.push({ f, series });
    else unpriced.push(f.short || f.name || f.key);
  }
  const empty = { dates: [], value: [], invested: [], day: [], byFund: [], constantBefore: null, unpriced };
  if (!priced.length) return empty;

  // A trading day is one most of the funds priced (liquid funds also publish on weekends). Funds not yet started, or
  // closed (no price for LEAD_DAYS), are not counted against a day; one whose price is merely not out yet still is.
  const counts = new Map();
  for (const p of priced) for (const [d] of p.series) if (d >= start && d <= to) counts.set(d, (counts.get(d) || 0) + 1);
  const spans = priced.map((p) => [p.series[0][0], p.series[p.series.length - 1][0]]);
  const open = (d) => spans.filter(([a, b]) => a <= d && addDaysISO(b, LEAD_DAYS) >= d).length;
  const all = [...counts.keys()].sort().filter((d) => counts.get(d) >= Math.ceil(open(d) / 2));
  const lead = all.filter((d) => d < from).pop();
  const dates = [...(lead ? [lead] : []), ...all.filter((d) => d >= from)];
  if (!dates.length) return empty;

  const state = priced.map((p) => ({
    ...p,
    events: [...ledgers[p.f.key].events].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
    next: 0,
    units: 0,
    cost: 0,
  }));
  const value = [];
  const invested = [];
  const day = [];
  // What each fund added over the stretch itself (the lead day aside).
  const moved = priced.map(() => 0);
  let prev = null;
  for (const date of dates) {
    let v = 0;
    let c = 0;
    let d = 0;
    const now = state.map((s, i) => {
      let next = s.next;
      while (next < s.events.length && s.events[next].date <= date) next += 1;
      if (next !== s.next) {
        const lots = replayLots(s.events.slice(0, next));
        s.next = next;
        s.units = lots.units > EPS ? lots.units : 0;
        s.cost = s.units ? lots.cost : 0;
      }
      const nav = navOnOrBefore(s.series, date)?.[1] ?? null;
      if (nav != null) {
        v += s.units * nav;
        c += s.cost;
        if (prev && prev[i].nav != null) {
          const gain = prev[i].units * (nav - prev[i].nav);
          d += gain;
          if (date >= from) moved[i] += gain;
        }
      }
      return { units: s.units, nav };
    });
    value.push(v);
    invested.push(c);
    day.push(d);
    prev = now;
  }
  const byFund = priced.map((p, i) => ({ key: p.f.key, short: p.f.short || p.f.name || p.f.key, group: p.f.group, gain: moved[i] }));
  return { dates, value, invested, day, byFund, constantBefore: null, unpriced };
}

// The days inside the stretch, without the lead day that only anchors the first day's P&L.
export function daysIn(history, from) {
  const at = history.dates.findIndex((d) => d >= from);
  if (at < 0) return { dates: [], value: [], invested: [], day: [] };
  return { dates: history.dates.slice(at), value: history.value.slice(at), invested: history.invested.slice(at), day: history.day.slice(at) };
}
