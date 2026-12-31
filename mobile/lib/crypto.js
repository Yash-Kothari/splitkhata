// Crypto held on an exchange (Binance). Kept apart from the funds and stocks, so it never enters their P&L, tax, overlap
// or SIP figures. There is no price feed here: each import carries every coin's price in USDT and the rupee rate of one
// USDT, and the values stay at those until the next import. Pure; tested in tests/crypto.test.mjs.
import { daysBetween, isIsoDate, ownerOf, DEFAULT_OWNER } from './portfolio.js';

// Days after which the saved prices are called old.
export const CRYPTO_STALE_DAYS = 7;
// Leftovers worth less than this are totalled but not listed.
export const DUST_RUPEES = 1;

const number = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  const t = String(v ?? '').replace(/[\s,₹]/g, '');
  return /^(\d+(\.\d+)?|\.\d+)(e[+-]?\d+)?$/i.test(t) ? Number(t) : null;
};

/** The rupee rate typed for one USDT, or null when it is not a usable one. */
export const parseRate = (v) => {
  const n = number(v);
  return n > 0 && n < 1000 ? n : null;
};

// An import file: { source: 'crypto', owner?, asOf, usdtInr?, holdings: [{ asset, qty, priceUsdt, wallet?, invested? }] }.
// The same coin in two wallets becomes one line. `owner` is the person picked on the screen, if any.
export function parseCrypto(json, { owner = null, people = [DEFAULT_OWNER], today }) {
  const fail = (error) => ({ ok: false, error });
  const fileOwner = json?.owner != null && String(json.owner).trim() ? String(json.owner).trim() : null;
  const who = fileOwner || owner || DEFAULT_OWNER;
  if (owner && fileOwner && fileOwner !== owner) return fail(`This file is ${fileOwner}'s, but ${owner} is selected.`);
  if (!people.includes(who)) return fail(`${who} is not one of the people.`);
  if (!isIsoDate(json?.asOf) || json.asOf > today) return fail('The file needs an "asOf" date that is not in the future.');
  if (!Array.isArray(json.holdings) || !json.holdings.length) return fail('The file lists no coins under "holdings".');
  const usdtInr = json.usdtInr == null ? null : parseRate(json.usdtInr);
  if (json.usdtInr != null && usdtInr == null) return fail('"usdtInr" should be the rupee value of one USDT.');
  const byAsset = new Map();
  const problems = [];
  for (const h of json.holdings) {
    const asset = String(h?.asset || '').trim().toUpperCase();
    const qty = number(h?.qty);
    const priceUsdt = number(h?.priceUsdt);
    const invested = h?.invested == null || h.invested === '' ? null : number(h.invested);
    if (!/^[A-Z0-9]{1,15}$/.test(asset)) {
      problems.push(`Unknown coin ${h?.asset || '(no name)'}`);
      continue;
    }
    if (qty == null || priceUsdt == null) {
      problems.push(`${asset} needs a quantity and a price (0 if it has none)`);
      continue;
    }
    if (h.invested != null && h.invested !== '' && invested == null) {
      problems.push(`Bad invested amount for ${asset}`);
      continue;
    }
    const at = byAsset.get(asset) || { asset, qty: 0, priceUsdt: 0, wallets: [] };
    at.qty += qty;
    at.priceUsdt = priceUsdt || at.priceUsdt;
    if (h.wallet && !at.wallets.includes(String(h.wallet))) at.wallets.push(String(h.wallet));
    if (invested != null) at.invested = (at.invested || 0) + invested;
    byAsset.set(asset, at);
  }
  if (problems.length) return fail(problems.join('. '));
  return { ok: true, owner: who, asOf: json.asOf, usdtInr, items: [...byAsset.values()] };
}

// What to save for one person: the file is the complete list, so a coin missing from it is gone. An invested amount typed
// earlier is kept for a coin the file gives none for. Also says what changed, for the preview.
export function mergeCrypto(previous, parsed, usdtInr) {
  const before = new Map((previous?.items || []).map((i) => [i.asset, i]));
  const items = parsed.items.map((i) => {
    const old = before.get(i.asset);
    return i.invested == null && old?.invested != null && i.qty > 0 ? { ...i, invested: old.invested } : { ...i };
  });
  const changes = items.map((i) => {
    const old = before.get(i.asset);
    return {
      asset: i.asset,
      prevQty: old ? old.qty : null,
      qty: i.qty,
      // The kept amount was typed for a different quantity.
      checkInvested: Boolean(old && old.invested != null && Math.abs(old.qty - i.qty) > old.qty * 0.001),
    };
  });
  const gone = [...before.keys()].filter((asset) => !items.some((i) => i.asset === asset));
  return { data: { asOf: parsed.asOf, usdtInr, items }, changes, gone };
}

// The settings form: a new rupee rate and invested amounts ({ asset: typed text }, empty meaning not known).
export function checkCryptoEdit(person, { rate, invested }) {
  const usdtInr = parseRate(rate);
  if (usdtInr == null) return { ok: false, error: 'Enter the rupee value of one USDT.' };
  const items = [];
  for (const item of person.items) {
    const { invested: old, ...rest } = item;
    const typed = String(invested[item.asset] ?? (old == null ? '' : old)).trim();
    if (!typed) {
      items.push(rest);
      continue;
    }
    const n = number(typed);
    if (n == null) return { ok: false, error: `The amount for ${item.asset} must be a number.` };
    items.push({ ...rest, invested: n });
  }
  return { ok: true, data: { ...person, usdtInr, items } };
}

// Everything held, for one person or everyone (`owner` null). `doc` is { people: { name: { asOf, usdtInr, items } } }.
// P&L counts only the coins whose invested amount is known.
export function computeCrypto(doc, { owner = null, today }) {
  const people = Object.entries(doc?.people || {}).filter(([who, p]) => (!owner || who === owner) && p?.items?.length);
  const rows = [];
  for (const [who, p] of people) {
    for (const i of p.items) {
      const value = i.qty * i.priceUsdt * p.usdtInr;
      const invested = i.invested ?? null;
      rows.push({
        ...i,
        owner: who,
        value,
        valueUsdt: i.qty * i.priceUsdt,
        invested,
        pnl: invested == null ? null : value - invested,
        pnlPct: invested > 0 ? ((value - invested) / invested) * 100 : null,
      });
    }
  }
  rows.sort((a, b) => b.value - a.value);
  const sum = (list, key) => list.reduce((a, r) => a + r[key], 0);
  const known = rows.filter((r) => r.invested != null);
  const invested = known.length ? sum(known, 'invested') : null;
  const pnl = known.length ? sum(known, 'value') - invested : null;
  const asOf = people.reduce((d, [, p]) => (!d || p.asOf < d ? p.asOf : d), null);
  const listed = rows.filter((r) => r.value >= DUST_RUPEES);
  return {
    rows,
    listed,
    hidden: rows.length - listed.length,
    value: sum(rows, 'value'),
    valueUsdt: sum(rows, 'valueUsdt'),
    invested,
    pnl,
    pnlPct: invested > 0 ? (pnl / invested) * 100 : null,
    // Coins worth listing that have no invested amount, so the P&L leaves them out.
    unknownCost: listed.filter((r) => r.invested == null).map((r) => r.asset),
    asOf,
    stale: asOf ? daysBetween(asOf, today) > CRYPTO_STALE_DAYS : false,
    rates: people.map(([who, p]) => ({ owner: who, usdtInr: p.usdtInr })),
  };
}

// One row per person for the net worth sum.
export const cryptoByOwner = (doc) =>
  Object.entries(doc?.people || {})
    .filter(([, p]) => p?.items?.length)
    .map(([owner, p]) => ({ owner: ownerOf({ owner }), value: p.items.reduce((a, i) => a + i.qty * i.priceUsdt * p.usdtInr, 0) }));
