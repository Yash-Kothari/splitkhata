// Financial health: what is earned, spent, owed, covered and due, worked out from what the app already holds plus the
// monthly pay and a few assumptions typed in Settings. Arithmetic on those figures, not a forecast or a recommendation.
// Pure; tested in tests/health.test.mjs.
import { addDaysISO, daysBetween, isStock, ownerOf } from './portfolio.js';
import { assetOf, lockInMonthsOf } from './portfolioInsights.js';
import { itemValue } from './netWorth.js';
import { duesUntil } from './insurance.js';
import { amortise } from './loan.js';
import { monthsBefore, isLiquidFund } from './emergencyCover.js';
import { applyCashFunding, belongsToTrip } from './tripCash.js';
import { computeMemberTotals, excludeCashSpend, isCountableSpend, normalizeLedger, getMonthKey } from './utils.js';

export const DEFAULTS = {
  // The corpus aimed for, as a multiple of a year's spending.
  multiple: 25,
  returnPct: 10,
  inflationPct: 6,
  // Years of spending that life cover is compared with, on top of the loans.
  coverYears: 10,
  taxPct: 12.5,
  // Whether loan instalments are added to spending (false when they are already recorded as expenses).
  addEmi: true,
  includeTrips: true,
};

// Common rules of thumb the scorecard measures against.
export const MARKS = { savingsRate: 20, emergencyMonths: 6, emiToIncome: 40, debtToAssets: 50, lifeCover: 100 };

export const settingsOf = (doc) => ({ ...DEFAULTS, ...(doc?.settings || {}) });
const sum = (list, f) => list.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const mineOf = (owner) => (x) => !owner || ownerOf(x) === owner;

// ---------- spending ----------

// Trip spending per month and person. Each trip is shared among the household and that trip's guests, as on the Travel tab.
function tripShares({ travel, movements, trips, members }) {
  const entries = applyCashFunding(travel, movements, trips);
  const out = {};
  const taken = new Set();
  const add = (list, names) => {
    const byMonth = {};
    for (const e of excludeCashSpend(list)) {
      if (e.splitType === 'settlement' || e.isTripRollup || normalizeLedger(e.ledger) !== 'travel') continue;
      (byMonth[getMonthKey(e.date)] ||= []).push(e);
    }
    for (const [month, rows] of Object.entries(byMonth)) {
      const totals = computeMemberTotals(rows, names);
      for (const m of members) (out[month] ||= {})[m] = (out[month]?.[m] || 0) + (totals[m] || 0);
    }
  };
  for (const trip of trips) {
    const list = entries.filter((e) => !taken.has(e) && belongsToTrip(e, trip.id, trip.name));
    list.forEach((e) => taken.add(e));
    add(list, [...new Set([...members, ...(trip.guests || [])])]);
  }
  // Entries whose trip is gone are still money spent.
  add(entries.filter((e) => !taken.has(e)), members);
  return out;
}

// The full months before this one that have Household entries, newest first: { month, home, trips, total }, for one
// person's share or everyone (`owner` null).
export function spendByMonth({ household = [], travel = [], movements = [], trips = [], members = [], owner = null, today, count = 12, includeTrips = true }) {
  const away = includeTrips ? tripShares({ travel, movements, trips, members }) : {};
  return monthsBefore(today, count)
    .map((month) => {
      const mine = household.filter((e) => isCountableSpend(e, month, 'household'));
      if (!mine.length) return null;
      const totals = computeMemberTotals(mine, members);
      const home = owner ? totals[owner] || 0 : sum(mine, (e) => e.amount);
      const tripSpend = owner ? away[month]?.[owner] || 0 : sum(members, (m) => away[month]?.[m]);
      return { month, home, trips: tripSpend, total: home + tripSpend };
    })
    .filter(Boolean);
}

const average = (list, f) => (list.length ? sum(list, f) / list.length : 0);

// ---------- loans ----------

export function loansOf({ items = [], owner = null, today }) {
  return items
    .filter((i) => i.kind === 'loan' && mineOf(owner)(i))
    .map((i) => ({ id: i.id, name: i.name, owed: Math.max(0, -itemValue(i, {}, today).value), ratePct: Number(i.interest) || 0, emi: Number(i.emi) || 0, monthly: Number(i.emi) || Number(i.monthly) || 0 }))
    .filter((l) => l.owed > 0.5);
}

// ---------- 1. savings rate ----------

// Pay per month for these people. `missing` names those with no pay entered; the rate needs everyone's.
// Whose figures the Health section shows when only one person holds investments: the one picked there, 'Both' for
// everyone (null), else the first member.
export function healthOwner(choice, members) {
  if (choice === 'Both') return null;
  return members.includes(choice) ? choice : members[0];
}

export function incomeOf(doc, people) {
  const missing = people.filter((p) => !(Number(doc?.income?.[p]) > 0));
  return { total: sum(people, (p) => doc?.income?.[p]), missing, complete: people.length > 0 && !missing.length };
}

// Each month's pay less spending and loan instalments, using today's pay and instalments for every month.
export function savingsRate({ months = [], income, emi = 0, addEmi = true }) {
  if (!income?.complete) return { rows: [], average: null, averageKept: null };
  const loan = addEmi ? emi : 0;
  const rows = months.map((m) => {
    const kept = income.total - m.total - loan;
    return { ...m, loan, kept, rate: (kept / income.total) * 100 };
  });
  const recent = rows.slice(0, 3);
  return { rows, average: recent.length ? average(recent, (r) => r.rate) : null, averageKept: recent.length ? average(recent, (r) => r.kept) : null };
}

// ---------- what is owned ----------

const NPS_SCHEME = /scheme\s+([ecga])\b/i;
// E, C, G or A. The newer funds have no scheme letter, only a name such as "Kuber Equity Fund".
const npsLetter = (name = '') => (NPS_SCHEME.exec(name)?.[1] || (/\bequity\b/i.test(name) ? 'e' : '')).toLowerCase();

// Everything owned, by what the money is in and by how soon it can be used. Loans are not part of either.
/** @param {{ rows?: any[], crypto?: any[], items?: any[], info?: any, prices?: import('./netWorth.js').Prices, owner?: string | null, today: string }} input */
export function wholeMix({ rows = [], crypto = [], items = [], info = {}, prices = {}, owner = null, today }) {
  const mine = mineOf(owner);
  const classes = { equity: 0, international: 0, debt: 0, gold: 0, crypto: 0, other: 0 };
  const access = { ready: 0, sellable: 0, locked: 0, other: 0 };
  const put = (cls, how, value) => {
    if (!(value > 0)) return;
    classes[cls] += value;
    access[how] += value;
  };
  for (const r of rows.filter(mine)) put(assetOf(r, info), isLiquidFund(r) ? 'ready' : !isStock(r) && lockInMonthsOf(r, info) > 0 ? 'locked' : 'sellable', r.value);
  for (const c of crypto.filter(mine)) put('crypto', 'sellable', c.value);
  for (const item of items.filter((i) => i.kind !== 'loan' && mine(i))) {
    const value = itemValue(item, prices, today).value;
    if (item.kind === 'savings') put('debt', 'ready', value);
    else if (item.kind === 'fd') put('debt', 'sellable', value);
    else if (item.kind === 'epf' || item.kind === 'ppf') put('debt', 'locked', value);
    else if (item.kind === 'gold') put('gold', 'sellable', value);
    else if (item.kind === 'nps' && item.holdings?.length) {
      // Split by scheme letter, in proportion to each holding's worth.
      const worth = item.holdings.map((h) => ({ h, v: Number(h.units) * (Number(prices.nps?.[h.scheme]) || Number(h.nav) || 0) }));
      const all = sum(worth, (w) => w.v);
      for (const { h, v } of worth) {
        const letter = npsLetter(h.name);
        put(letter === 'e' ? 'equity' : letter === 'c' || letter === 'g' ? 'debt' : 'other', 'locked', all > 0 ? (value * v) / all : 0);
      }
    } else if (item.kind === 'nps') put('other', 'locked', value);
    else put('other', 'other', value);
  }
  const total = sum(Object.values(classes), (v) => v);
  const shape = (map, labels) =>
    labels.map(([key, label]) => ({ key, label, value: map[key], pct: total > 0 ? (map[key] / total) * 100 : 0 })).filter((x) => x.value >= 0.5);
  return {
    total,
    classes: shape(classes, [
      ['equity', 'Indian Equity'],
      ['international', 'International'],
      ['debt', 'Debt, EPF & Deposits'],
      ['gold', 'Gold & Silver'],
      ['crypto', 'Crypto'],
      ['other', 'Other'],
    ]),
    access: shape(access, [
      ['ready', 'Within Days'],
      ['sellable', 'Can Be Sold'],
      ['locked', 'Locked for Long'],
      ['other', 'Not Known'],
    ]),
  };
}

// ---------- 2. financial independence ----------

// Months until what is owned, less what is still owed, reaches `multiple` years of spending. Assets grow at the assumed
// return; the target and the monthly additions rise with inflation; loans shrink by their instalments.
export function independence({ assets, loans = [], yearlySpend, monthlyAdd = 0, multiple, returnPct, inflationPct, maxMonths = 720 }) {
  const target = yearlySpend * multiple;
  const owedNow = sum(loans, (l) => l.owed);
  const now = assets - owedNow;
  if (!(target > 0)) return null;
  const grow = (1 + returnPct / 100) ** (1 / 12) - 1;
  const rise = (1 + inflationPct / 100) ** (1 / 12) - 1;
  let have = assets;
  let goal = target;
  let add = monthlyAdd;
  const owing = loans.map((l) => ({ ...l }));
  let months = 0;
  while (have - sum(owing, (l) => l.owed) < goal && months < maxMonths) {
    have = have * (1 + grow) + add;
    for (const l of owing) if (l.emi > 0) l.owed = Math.max(0, l.owed - Math.max(0, l.emi - (l.owed * l.ratePct) / 1200));
    goal *= 1 + rise;
    add *= 1 + rise;
    months += 1;
  }
  const reached = have - sum(owing, (l) => l.owed) >= goal;
  return { target, now, pct: Math.max(0, Math.min(100, (now / target) * 100)), months: reached ? months : null };
}

// What goes in each month by itself: the daily SIPs (about 21 days) and the monthly amounts of EPF, NPS and the like.
export function monthlyAdditions({ sipPerDay = 0, items = [], owner = null }) {
  const sips = sipPerDay * 21;
  const balances = sum(items.filter((i) => i.kind !== 'loan' && mineOf(owner)(i)), (i) => i.monthly);
  return { sips, balances, total: sips + balances };
}

// ---------- 3. cover check ----------

export function coverCheck({ policies = [], loans = [], yearlySpend, coverYears, usable = 0, owner = null, today }) {
  // A policy counts for its cover even when no premium is left to pay.
  const mine = policies.filter((p) => !owner || p.owner === owner);
  const of = (...types) => mine.filter((p) => types.includes(p.type));
  const life = sum(of('term', 'life'), (p) => p.cover);
  const term = sum(of('term'), (p) => p.cover);
  const health = sum(of('health'), (p) => p.cover);
  const owed = sum(loans, (l) => l.owed);
  const family = yearlySpend * coverYears;
  const need = owed + family;
  return {
    life,
    term,
    health,
    hasTerm: of('term').length > 0,
    hasHealth: of('health').length > 0,
    owed,
    family,
    need,
    gap: Math.max(0, need - life),
    usable,
    gapAfterSavings: Math.max(0, need - life - usable),
    pct: need > 0 ? (life / need) * 100 : null,
    today,
  };
}

// ---------- 5. the next 30 days ----------

// What is known to leave the bank in the next `days` days, against the savings entered. Card bills are those billed and
// unpaid (`bills`: [{ id, name, amount, dueDate }]), including overdue ones.
export function nextDays({ policies = [], loans = [], bills = [], sipPerDay = 0, items = [], owner = null, today, days = 30 }) {
  const end = addDaysISO(today, days);
  const out = [];
  for (const p of policies.filter((x) => !owner || x.owner === owner)) {
    for (const due of duesUntil(p, today, end)) {
      out.push({ id: `p_${p.id}_${due}`, kind: due < today ? 'Premium, Overdue' : 'Premium', name: p.name, date: due, amount: Number(p.premium) || 0 });
    }
  }
  for (const l of loans) if (l.monthly > 0) out.push({ id: `l_${l.id}`, kind: 'Loan Instalment', name: l.name, date: null, amount: l.monthly });
  for (const b of bills) if (b.dueDate <= end && b.amount > 0) out.push({ id: `c_${b.id}`, kind: daysBetween(today, b.dueDate) < 0 ? 'Card Bill, Overdue' : 'Card Bill', name: b.name, date: b.dueDate, amount: b.amount });
  let sipDays = 0;
  for (let i = 1; i <= days; i += 1) {
    const weekday = new Date(`${addDaysISO(today, i)}T00:00:00Z`).getUTCDay();
    if (weekday !== 0 && weekday !== 6) sipDays += 1;
  }
  if (sipPerDay > 0) out.push({ id: 'sips', kind: 'SIPs', name: `${sipDays} weekdays of SIPs`, date: null, amount: sipPerDay * sipDays });
  out.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  const savings = items.filter((i) => i.kind === 'savings' && mineOf(owner)(i));
  const bank = savings.length ? sum(savings, (i) => itemValue(i, {}, today).value) : null;
  const total = sum(out, (x) => x.amount);
  return { items: out, total, bank, left: bank == null ? null : bank - total, until: end };
}

// ---------- 6. prepay or invest ----------

// One lump sum, two ways, compared on the day the loan would end if nothing were prepaid. Prepaying: the loan ends sooner
// and the freed instalments are invested. Investing: the loan runs as it is and the lump sum grows. Tax is taken on the
// investment gains only; any home loan tax benefit and prepayment charge are left out.
export function prepayOrInvest({ balance, ratePct, emi, lump, returnPct, taxPct = 0 }) {
  const base = amortise({ balance, ratePct, emi });
  if (!base || !(lump > 0) || lump >= balance) return null;
  const run = (prepay, rate) => {
    const r = (1 + rate / 100) ** (1 / 12) - 1;
    let owed = balance - (prepay ? lump : 0);
    let value = prepay ? 0 : lump;
    let put = value;
    let interest = 0;
    let months = 0;
    for (let m = 0; m < base.months; m += 1) {
      const due = (owed * ratePct) / 1200;
      const pay = Math.min(emi, owed + due);
      interest += owed > 0.5 ? due : 0;
      if (owed > 0.5) months += 1;
      owed = Math.max(0, owed + due - pay);
      const spare = emi - pay;
      value = value * (1 + r) + spare;
      put += spare;
    }
    return { wealth: value - Math.max(0, value - put) * (taxPct / 100), interest, months };
  };
  const prepay = run(true, returnPct);
  const invest = run(false, returnPct);
  // The yearly return at which the two come out equal.
  let low = 0;
  let high = 60;
  for (let i = 0; i < 50; i += 1) {
    const mid = (low + high) / 2;
    if (run(false, mid).wealth > run(true, mid).wealth) high = mid;
    else low = mid;
  }
  return {
    months: base.months,
    prepay,
    invest,
    interestSaved: invest.interest - prepay.interest,
    monthsSaved: invest.months - prepay.months,
    difference: invest.wealth - prepay.wealth,
    breakEvenPct: high < 59.9 ? high : null,
  };
}

// ---------- 7. scorecard ----------

// `value` null means there is not enough to measure it; `ok` is against MARKS.
export function scorecard({ rate, emergencyMonths, emi, income, owed, assets, cover }) {
  const row = (key, label, value, unit, mark, ok, missing) => ({ key, label, value, unit, mark, ok: value == null ? null : ok, missing: value == null ? missing : null });
  const emiShare = income?.complete && income.total > 0 ? (emi / income.total) * 100 : null;
  const debt = assets > 0 ? (owed / assets) * 100 : null;
  return [
    row('savingsRate', 'Savings Rate', rate, '%', `${MARKS.savingsRate}% or more`, rate >= MARKS.savingsRate, 'Add monthly pay'),
    row('emergencyMonths', 'Emergency Cover', emergencyMonths, 'months', `${MARKS.emergencyMonths} months or more`, emergencyMonths >= MARKS.emergencyMonths, 'Needs spending history'),
    row('emiToIncome', 'Instalments to Pay', emiShare, '%', `${MARKS.emiToIncome}% or less`, emiShare <= MARKS.emiToIncome, 'Add monthly pay'),
    row('debtToAssets', 'Debt to Assets', debt, '%', `${MARKS.debtToAssets}% or less`, debt <= MARKS.debtToAssets, 'Nothing owned yet'),
    row('lifeCover', 'Life Cover to Need', cover?.pct ?? null, '%', `${MARKS.lifeCover}% or more`, (cover?.pct ?? 0) >= MARKS.lifeCover, 'Needs spending history'),
    { key: 'healthCover', label: 'Health Cover', value: cover?.health || null, unit: 'rupees', mark: 'A policy recorded', ok: Boolean(cover?.hasHealth), missing: cover?.hasHealth ? null : 'None recorded' },
  ];
}

// This month's scores for the people looked at (`who`), when they differ from what is saved.
export function healthRecord({ months = {}, who, scores, today }) {
  const month = today.slice(0, 7);
  const values = Object.fromEntries(scores.filter((s) => s.value != null).map((s) => [s.key, Math.round(s.value * 100) / 100]));
  const old = months[month]?.[who];
  if (!Object.keys(values).length || (old && (old.d > today || JSON.stringify(old.v) === JSON.stringify(values)))) return null;
  return { month, who, record: { d: today, v: values } };
}

// ---------- Settings ----------

const number = (v) => {
  const t = String(v ?? '').replace(/[\s,]/g, '');
  return /^(\d+(\.\d+)?|\.\d+)$/.test(t) ? Number(t) : null;
};

// The Settings form: `draft` holds strings plus the two switches. An empty pay means not given.
export function checkHealth(draft, people) {
  const income = {};
  for (const p of people) {
    const text = String(draft.income?.[p] ?? '').trim();
    if (!text) continue;
    const n = number(text);
    if (!(n > 0)) return { ok: false, error: `${p}'s monthly pay must be a number above zero, or left empty.` };
    income[p] = n;
  }
  const settings = { addEmi: Boolean(draft.addEmi), includeTrips: Boolean(draft.includeTrips) };
  /** @type {[string, string, number, number][]} */
  const ranges = [
    ['multiple', 'The expense multiple', 10, 60],
    ['returnPct', 'The assumed return', 0, 30],
    ['inflationPct', 'Inflation', 0, 20],
    ['coverYears', 'Years of spending', 0, 40],
    ['taxPct', 'Tax on gains', 0, 45],
  ];
  for (const [key, label, low, high] of ranges) {
    const n = number(draft[key]);
    if (n == null || n < low || n > high) return { ok: false, error: `${label} must be between ${low} and ${high}.` };
    settings[key] = n;
  }
  return { ok: true, income, settings };
}
