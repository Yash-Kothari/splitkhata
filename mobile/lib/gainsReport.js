// A financial year's redemptions for the tax return, the year at a glance, and the next advance tax date. Pure; tested in
// tests/overview.test.mjs.
import { isStock, ownerOf, daysBetween } from './portfolio.js';
import { financialYear, taxBucket, realisedGains, computeTax, xirr, XIRR_MIN_DAYS } from './portfolioLedger.js';

const TERM = { equityST: 'Short', equityLT: 'Long', otherLT: 'Long', slab: 'Slab rate' };
const cents = (n) => Math.round(n * 100) / 100;

// One line per purchase lot used by each redemption in the year `on` falls in.
export function gainLines({ funds, ledgers, taxClassOf, owners, on }) {
  const fy = financialYear(on);
  const out = [];
  for (const f of funds || []) {
    if (isStock(f) || !owners.includes(ownerOf(f)) || !ledgers[f.key]) continue;
    for (const s of ledgers[f.key].sales) {
      if (s.date < fy.start || s.date > fy.end) continue;
      for (const lot of s.lots) {
        const proceeds = (s.amount * lot.units) / s.units;
        out.push({
          owner: ownerOf(f),
          fund: f.name || f.short,
          isin: f.isin || '',
          assetClass: taxClassOf(f),
          bought: lot.date,
          sold: s.date,
          units: Math.round(lot.units * 1000) / 1000,
          cost: cents(lot.cost),
          proceeds: cents(proceeds),
          gain: cents(proceeds - lot.cost),
          term: TERM[taxBucket(taxClassOf(f), lot.date, s.date)],
          estimated: Boolean(lot.estimated || s.estimated),
        });
      }
    }
  }
  return out.sort((a, b) => a.owner.localeCompare(b.owner) || a.sold.localeCompare(b.sold) || a.fund.localeCompare(b.fund) || a.bought.localeCompare(b.bought));
}

const HEADINGS = ['Owner', 'Fund', 'ISIN', 'Tax Class', 'Bought', 'Sold', 'Units', 'Cost', 'Sale Value', 'Gain', 'Term', 'Estimated'];
// A cell starting like a formula would run when the file is opened in a spreadsheet, so it is quoted as text.
const cell = (v) => {
  const t = String(v ?? '');
  const safe = typeof v === 'string' && /^[\t\r\s]*[=+\-@]/.test(t) ? `'${t}` : t;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const gainsCsv = (lines) =>
  [HEADINGS, ...lines.map((l) => [l.owner, l.fund, l.isin, l.assetClass, l.bought, l.sold, l.units, l.cost, l.proceeds, l.gain, l.term, l.estimated ? 'Yes' : ''])]
    .map((row) => row.map(cell).join(','))
    .join('\n');

// The funds' yearly return over one stretch: what they were worth going in, what was added or taken out, and what they are
// worth at its end. `history` is computePeriodHistory for that stretch, whose first day is the one before it.
export function periodReturn({ history, funds, ledgers, to }) {
  const { dates, value } = history;
  if (dates.length < 2) return null;
  const from = dates[0];
  const end = dates[dates.length - 1];
  const unpriced = new Set(history.unpriced || []);
  const flows = [];
  for (const f of funds || []) {
    if (isStock(f) || unpriced.has(f.key) || unpriced.has(f.short || f.name || f.key)) continue;
    for (const x of ledgers[f.key]?.flows || []) if (x.date > from && x.date <= end) flows.push(x);
  }
  const start = value[0];
  const last = value[value.length - 1];
  const added = flows.reduce((a, x) => a - x.amount, 0);
  const gain = last - start - added;
  const all = [...(start > 0 ? [{ date: from, amount: -start }] : []), ...flows, ...(last > 0 ? [{ date: end, amount: last }] : [])].sort((a, b) => (a.date < b.date ? -1 : 1));
  const first = all[0]?.date;
  return { gain, start, end: last, added, rate: first && daysBetween(first, end) >= XIRR_MIN_DAYS ? xirr(all) : null };
}

// Money in and out, gains booked and estimated tax for the year `on` falls in, for these people.
export function yearInReview({ funds, ledgers, taxClassOf, owners, flows = {}, slabPct, slabPctFor = null, on }) {
  const fy = financialYear(on);
  let sip = 0;
  let other = 0;
  let out = 0;
  for (const [month, f] of Object.entries(flows)) {
    if (month < fy.start.slice(0, 7) || month > fy.end.slice(0, 7)) continue;
    sip += f.sip || 0;
    other += f.other || 0;
    out += f.out || 0;
  }
  const people = owners.map((owner) => realisedGains({ funds, ledgers, taxClassOf, owner, today: on }));
  const gain = people.reduce((a, r) => a + Object.values(r.buckets).reduce((x, v) => x + v, 0), 0);
  // The tax-free limit and the slab are each person's own.
  const tax = people.reduce((a, r, i) => a + computeTax(r.buckets, slabPctFor ? slabPctFor(owners[i]) : slabPct), 0);
  return { fy, sip, other, out, gain, tax };
}

// ---------- advance tax ----------

// Advance tax is due only when a year's tax left after TDS reaches this.
export const ADVANCE_TAX_MIN = 10000;
const INSTALLMENTS = ['06-15', '09-15', '12-15', '03-15'];

// The next installment date in the financial year `today` falls in, or null after the last one.
export function nextAdvanceDate(today) {
  const year = Number(financialYear(today).start.slice(0, 4));
  return INSTALLMENTS.map((d) => `${d.startsWith('03') ? year + 1 : year}-${d}`).find((d) => d >= today) || null;
}
