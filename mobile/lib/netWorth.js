// Net worth: the funds and stocks the Portfolio already values, plus balances kept by hand (EPF, NPS, gold, deposits,
// loans). Pure; tested in tests/netWorth.test.mjs. Only two things have a public daily price: NPS schemes (npsnav.in, a
// community service) and gold (followed through a gold ETF's NAV). EPFO offers nothing to read, so EPF is a typed balance
// plus the monthly contribution.
import { daysBetween, isIsoDate, isStock, ownerOf, DEFAULT_OWNER } from './portfolio.js';

export const KINDS = [
  ['epf', 'EPF'],
  ['nps', 'NPS'],
  ['gold', 'Gold'],
  ['ppf', 'PPF'],
  ['fd', 'Fixed Deposit'],
  ['savings', 'Savings'],
  ['other', 'Other'],
  ['loan', 'Loan'],
];
export const kindLabel = (kind) => KINDS.find(([k]) => k === kind)?.[1] || 'Other';
// Kinds that grow by a regular contribution.
export const MONTHLY_KINDS = ['epf', 'nps', 'ppf', 'other', 'loan'];
// Days after which an entry is due another look.
export const STALE_DAYS = { epf: 100, nps: 365, gold: 180, ppf: 180, fd: 365, savings: 35, other: 180, loan: 35 };
// Nippon India ETF Gold BeES on AMFI: its NAV moves with the gold price.
export const GOLD_ETF = { schemeCode: '140088', name: 'Nippon India ETF Gold BeES' };

// Whole months from one date to another (0 until a full month has passed).
export function monthsBetween(from, to) {
  const [y1, m1, d1] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
}

// ---------- monthly amounts that change ----------
// `monthly` is the amount in force from the entry's date; `changes` ([{ from, amount }], oldest first) are later amounts,
// such as EPF after a pay rise. One may be dated ahead and takes over by itself.
const monthsLater = (date, months) => {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
};

export function monthlyOn(item, date) {
  let amount = Number(item?.monthly) || 0;
  for (const c of item?.changes || []) if (c.from <= date) amount = Number(c.amount) || 0;
  return amount;
}

// The last amount entered, whether it has started yet or not.
export const latestMonthly = (item) => (item?.changes?.length ? Number(item.changes[item.changes.length - 1].amount) || 0 : Number(item?.monthly) || 0);

// What an edit leaves: the new amount from `from`, replacing anything planned from then on; earlier months keep theirs.
// Changes the entry's date has already passed are folded into the starting amount.
function amounts(previous, entered, from, asOf) {
  let base = Number(previous?.monthly) || 0;
  let changes = previous?.changes || [];
  if (!previous) base = entered;
  else if (entered !== latestMonthly(previous)) changes = [...changes.filter((c) => c.from < from), { from, amount: entered }];
  base = monthlyOn({ monthly: base, changes }, asOf);
  let last = base;
  const later = [];
  for (const c of changes) {
    if (c.from <= asOf || c.amount === last) continue;
    later.push(c);
    last = c.amount;
  }
  return { ...(base > 0 ? { monthly: base } : {}), ...(later.length ? { changes: later } : {}) };
}

/** @typedef {{ gold?: number | null, nps?: Record<string, number> | null }} Prices */

// What one entry is worth today. `prices` is { gold: latest gold ETF NAV, nps: { scheme: NAV } }; without a price the one
// saved with the entry is used. A loan counts against the total.
/** @param {any} item @param {Prices} prices @param {string} today */
export function itemValue(item, prices, today) {
  const months = monthsBetween(item.asOf, today);
  let base = Number(item.amount) || 0;
  let live = false;
  if (item.kind === 'gold') {
    const now = Number(prices?.gold) || 0;
    const move = now > 0 && item.etfBase > 0 ? now / item.etfBase : 1;
    live = now > 0 && item.etfBase > 0;
    base = Number(item.grams) * Number(item.rate) * move;
  } else if (item.kind === 'nps' && item.holdings?.length) {
    base = item.holdings.reduce((a, h) => {
      const nav = Number(prices?.nps?.[h.scheme]) || 0;
      if (nav > 0) live = true;
      return a + Number(h.units) * (nav || Number(h.nav) || 0);
    }, 0);
  }
  // A loan's monthly figure is what you repay, so it brings the balance down. With the interest rate and the installment
  // known, each month repays what is left of the installment after that month's interest.
  // Each full month since the entry's date adds the amount in force when it ended.
  let added = 0;
  for (let m = 1; m <= months; m += 1) added += monthlyOn(item, monthsLater(item.asOf, m));
  if (item.kind === 'loan' && item.interest > 0 && item.emi > 0) {
    let owed = base;
    for (let m = 0; m < months && owed > 0; m += 1) owed -= Math.max(0, item.emi - (owed * item.interest) / 1200);
    added = base - Math.max(0, owed);
  }
  const value = item.kind === 'loan' ? -Math.max(0, base - added) : base + added;
  // Profit and loss, where what was paid for it is known (gold only for now).
  const paid = item.kind === 'gold' ? Number(item.paid) || 0 : 0;
  const gain = paid > 0 ? value - paid : null;
  const gainPct = paid > 0 ? (gain / paid) * 100 : null;
  return { value, live, gain, gainPct, estimated: added > 0, stale: daysBetween(item.asOf, today) > (STALE_DAYS[item.kind] || 180) };
}

// Everything together, for one person or everyone (`owner` null). `rows` are the portfolio's holdings, `crypto` one
// { owner, value } per person (see crypto.js).
/** @param {{ items?: any[], rows?: any[], crypto?: any[], owner?: string | null, prices?: Prices, today: string }} input */
export function computeNetWorth({ items = [], rows = [], crypto = [], owner = null, prices = {}, today }) {
  const mine = (x) => !owner || ownerOf(x) === owner;
  const entries = items.filter(mine).map((item) => ({ ...item, ...itemValue(item, prices, today) }));
  const parts = Object.fromEntries(
    [['funds', 'Mutual Funds'], ['stocks', 'Stocks'], ['crypto', 'Crypto'], ...KINDS].map(([key, label]) => [key, { key, label: key === 'loan' ? 'Loans' : label, value: 0 }]),
  );
  const byOwner = {};
  const add = (kind, who, value) => {
    (parts[kind] || parts.other).value += value;
    byOwner[who] = (byOwner[who] || 0) + value;
  };
  for (const r of rows.filter(mine)) add(isStock(r) ? 'stocks' : 'funds', ownerOf(r), r.value || 0);
  for (const c of crypto.filter(mine)) add('crypto', ownerOf(c), c.value || 0);
  for (const e of entries) add(e.kind, ownerOf(e), e.value);
  const used = Object.values(parts).filter((p) => Math.abs(p.value) >= 0.5);
  const total = used.reduce((a, p) => a + p.value, 0);
  const assets = used.filter((p) => p.value > 0).reduce((a, p) => a + p.value, 0);
  return {
    total,
    assets,
    parts: used.map((p) => ({ ...p, pct: p.value > 0 && assets > 0 ? (p.value / assets) * 100 : null })).sort((a, b) => b.value - a.value),
    byOwner,
    entries,
    stale: entries.filter((e) => e.stale),
    estimated: entries.some((e) => e.estimated),
  };
}

// What a person's net worth is made of, by type, for the stacked history. `assetOfRow` says what a fund holds.
export const WORTH_TYPES = [
  ['equity', 'Equity'],
  ['debt', 'Debt & Cash'],
  ['retirement', 'EPF, PPF & NPS'],
  ['gold', 'Gold & Silver'],
  ['crypto', 'Crypto'],
  ['loan', 'Loans'],
];
const TYPE_OF_KIND = { epf: 'retirement', ppf: 'retirement', nps: 'retirement', gold: 'gold', loan: 'loan' };

export function partsByOwner({ rows = [], crypto = [], entries = [], assetOfRow }) {
  const out = {};
  const add = (owner, type, value) => {
    const at = (out[owner] ||= {});
    at[type] = Math.round(((at[type] || 0) + value) * 100) / 100;
  };
  for (const r of rows) {
    const asset = assetOfRow(r);
    add(ownerOf(r), asset === 'debt' ? 'debt' : asset === 'gold' ? 'gold' : 'equity', r.value || 0);
  }
  for (const c of crypto) add(ownerOf(c), 'crypto', c.value || 0);
  for (const e of entries) add(ownerOf(e), TYPE_OF_KIND[e.kind] || 'debt', e.value);
  return out;
}

// The change since the last update before today that recorded everyone being looked at. `log` is { date: { owner: total } }.
export function changeSince({ log = {}, owners, total, byOwner = null, today }) {
  const date = Object.keys(log)
    .filter((d) => d < today && owners.every((o) => log[d][o] != null))
    .sort()
    .pop();
  if (!date) return null;
  const addedOwners = byOwner
    ? owners.filter((o) => Math.abs(Number(log[date][o]) || 0) < 1 && (Number(byOwner[o]) || 0) > 100)
    : [];
  return { date, change: total - owners.reduce((a, o) => a + log[date][o], 0), ...(addedOwners.length ? { addedOwners } : {}) };
}

// ---------- net worth over time ----------
// `months` is { 'YYYY-MM': { owner: { d, v } } }: each person's latest figure in that month, saved by the app itself.

// The figures to save today, or null when this month already holds them (to the rupee). `totals` is { owner: value }.
export function monthRecord({ months = {}, totals = {}, parts = null, today }) {
  const month = today.slice(0, 7);
  const stored = months[month] || {};
  const values = {};
  for (const [owner, v] of Object.entries(totals)) {
    const old = stored[owner];
    // A device whose date is behind never overwrites a later figure.
    const sameParts = (a, b) => {
      if (!b) return true;
      if (!a) return false;
      const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
      return keys.every((k) => Math.abs((Number(a[k]) || 0) - (Number(b[k]) || 0)) < 1);
    };
    if (old && (old.d > today || (Math.abs(old.v - v) < 1 && sameParts(old.p, parts?.[owner])))) continue;
    values[owner] = { d: today, v: Math.round(v * 100) / 100, ...(parts?.[owner] ? { p: parts[owner] } : {}) };
  }
  return Object.keys(values).length ? { month, values } : null;
}

// One point per month for these people: each one's latest figure in it, from the monthly records and from the days the
// balances were updated. A month missing someone who has figures elsewhere is left out (`skipped`), so a person being
// added never looks like a jump.
export function monthlyNetWorth({ months = {}, log = {}, owners = [] }) {
  const latest = {};
  const take = (month, owner, d, v) => {
    const at = ((latest[month] ||= {})[owner] ||= { d, v });
    if (d >= at.d) latest[month][owner] = { d, v };
  };
  for (const [date, totals] of Object.entries(log)) for (const [o, v] of Object.entries(totals || {})) take(date.slice(0, 7), o, date, v);
  for (const [month, people] of Object.entries(months)) for (const [o, r] of Object.entries(people || {})) take(month, o, r.d, r.v);
  const known = owners.filter((o) => Object.values(latest).some((m) => m[o]));
  const points = [];
  let skipped = 0;
  for (const month of Object.keys(latest).sort()) {
    const m = latest[month];
    if (!known.length || !known.some((o) => m[o])) continue;
    if (!known.every((o) => m[o])) {
      skipped += 1;
      continue;
    }
    const date = known.reduce((d, o) => (m[o].d > d ? m[o].d : d), '');
    points.push({ month, date, value: known.reduce((a, o) => a + m[o].v, 0) });
  }
  return { points, skipped };
}

const number = (v) => {
  const t = String(v ?? '').replace(/[\s,]/g, '');
  return /^(\d+(\.\d+)?|\.\d+)$/.test(t) ? Number(t) : null;
};

// Checks what was typed and shapes the stored entry. `draft` holds strings; `prices` supplies the NAVs saved with it, and
// `previous` the entry being edited, so a gold rate left unchanged keeps following the price from the day it was typed.
export function checkItem(draft, { prices = /** @type {Prices} */ ({}), previous = null, today }) {
  const kind = KINDS.some(([k]) => k === draft.kind) ? draft.kind : null;
  if (!kind) return { ok: false, error: 'Choose what this is.' };
  const item = { id: draft.id, kind, name: String(draft.name || '').trim() || kindLabel(kind), owner: draft.owner || DEFAULT_OWNER, asOf: draft.asOf || today };
  if (!isIsoDate(item.asOf) || item.asOf > today) return { ok: false, error: 'The date cannot be empty or in the future.' };
  if (MONTHLY_KINDS.includes(kind)) {
    const typed = String(draft.monthly || '').trim();
    const entered = typed ? number(typed) : 0;
    if (entered == null) return { ok: false, error: 'The monthly amount must be a number.' };
    const same = previous?.kind === kind ? previous : null;
    const from = draft.monthlyFrom || today;
    if (same && entered !== latestMonthly(same) && !isIsoDate(from)) return { ok: false, error: 'Choose the date the new monthly amount applies from.' };
    Object.assign(item, amounts(same, entered, from, item.asOf));
  }
  if (kind === 'gold') {
    const grams = number(draft.grams);
    const rate = number(draft.rate);
    if (!(grams > 0)) return { ok: false, error: 'Enter how many grams of gold.' };
    if (!(rate > 0)) return { ok: false, error: "Enter today's price of one gram." };
    const same = previous?.kind === 'gold' && Number(previous.rate) === rate;
    Object.assign(item, { grams, rate, asOf: same ? previous.asOf : today, etfBase: same ? previous.etfBase || null : Number(prices.gold) || null });
    if (String(draft.paid ?? '').trim()) {
      const paid = number(draft.paid);
      if (!(paid > 0)) return { ok: false, error: 'The amount paid must be a number above zero, or left empty.' };
      item.paid = paid;
    }
    return { ok: true, item };
  }
  const holdings = kind === 'nps' ? (draft.holdings || []).filter((h) => h.scheme || String(h.units || '').trim()) : [];
  if (holdings.length) {
    const out = [];
    for (const h of holdings) {
      const units = number(h.units);
      if (!h.scheme || !(units > 0)) return { ok: false, error: 'Each NPS line needs a scheme and its units.' };
      if (out.some((x) => x.scheme === h.scheme)) return { ok: false, error: 'The same scheme is listed twice.' };
      const nav = Number(prices.nps?.[h.scheme]) || Number(h.nav) || 0;
      if (!(nav > 0)) return { ok: false, error: 'The price of that scheme could not be fetched. Try again, or enter the balance instead.' };
      out.push({ scheme: h.scheme, name: h.name || h.scheme, units, nav });
    }
    item.holdings = out;
    return { ok: true, item };
  }
  if ((kind === 'fd' || kind === 'ppf') && String(draft.maturity || '').trim()) {
    if (!isIsoDate(draft.maturity)) return { ok: false, error: 'The maturity date is not a date.' };
    item.maturity = draft.maturity;
  }
  const amount = number(draft.amount);
  if (amount == null) return { ok: false, error: kind === 'loan' ? 'Enter the amount still owed.' : 'Enter the balance.' };
  item.amount = amount;
  if (kind === 'loan') {
    const interest = String(draft.interest ?? '').trim() ? number(draft.interest) : null;
    const emi = String(draft.emi ?? '').trim() ? number(draft.emi) : null;
    if (String(draft.interest ?? '').trim() && !(interest > 0 && interest < 50)) return { ok: false, error: 'The interest rate must be a percentage a year, such as 7.9.' };
    if (String(draft.emi ?? '').trim() && !(emi > 0)) return { ok: false, error: 'The monthly installment must be a number above zero.' };
    if (interest) item.interest = interest;
    if (emi) item.emi = emi;
    // The installment and rate work out what is repaid, so a typed figure would only disagree with them.
    if (interest && emi) {
      delete item.monthly;
      delete item.changes;
    }
  }
  return { ok: true, item };
}

// "NPS TRUST A/C HDFC PENSION FUND MANAGEMENT LIMITED SCHEME E - TIER I DIRECT" as "HDFC · Scheme E - Tier I Direct".
export function shortScheme(name) {
  const plain = String(name || '').replace(/^NPS TRUST[\s-]*A\/C[\s-]*/i, '');
  const m = plain.match(/^(.*?)\s+PENSION FUND.*?SCHEME[\s-]*(.*)$/i);
  if (!m) return plain;
  const words = (t) => t.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\b(Ii|Gs|Pop)\b/g, (w) => w.toUpperCase());
  const house = m[1].length <= 5 ? m[1].toUpperCase() : words(m[1]);
  return `${house} · Scheme ${words(m[2])}`;
}

// Schemes whose short name has every typed word; one or two letters ("E", "II") must be a whole word.
export function findSchemes(schemes, query) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return Object.entries(schemes || {})
    .map(([code, name]) => [code, shortScheme(name)])
    .filter(([, name]) => {
      const lower = name.toLowerCase();
      const tokens = lower.split(/[^a-z0-9]+/);
      return words.every((w) => (w.length <= 2 ? tokens.includes(w) : lower.includes(w)));
    })
    .sort((a, b) => (a[1] < b[1] ? -1 : 1));
}

// npsnav.in answers { data: [[schemeCode, value], ...] }, for both prices and names.
export const parsePairs = (json) => Object.fromEntries((Array.isArray(json?.data) ? json.data : []).filter((p) => Array.isArray(p) && p[0] && p[1] != null));

// The months that kept their make-up, for these people: [{ month, parts: { type: value } }]. Months saved before types
// were kept, or missing a person, are left out.
export function worthByType({ months = {}, owners = [] }) {
  const known = owners.filter((o) => Object.values(months).some((m) => m?.[o]));
  return Object.keys(months)
    .sort()
    .filter((m) => known.length && known.every((o) => months[m]?.[o]?.p))
    .map((month) => {
      const parts = {};
      for (const o of known) for (const [type, v] of Object.entries(months[month][o].p)) parts[type] = (parts[type] || 0) + v;
      return { month, parts };
    });
}
