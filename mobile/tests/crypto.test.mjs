import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCrypto, mergeCrypto, checkCryptoEdit, computeCrypto, cryptoByOwner, parseRate } from '../lib/crypto.js';
import { computeNetWorth } from '../lib/netWorth.js';

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
const today = '2026-11-30';
const people = ['Yash', 'Kruti'];
const file = {
  source: 'crypto',
  asOf: today,
  holdings: [
    { asset: 'btc', qty: 0.01, priceUsdt: 60000, wallet: 'Flexible Earn' },
    { asset: 'BTC', qty: 0.00000009, priceUsdt: 60000, wallet: 'Spot' },
    { asset: 'TRX', qty: 1000, priceUsdt: 0.3 },
    { asset: 'DON', qty: 0.02, priceUsdt: 0 },
  ],
};

test('parseCrypto joins a coin held in two wallets and takes the file as one person’s', () => {
  const p = parseCrypto(file, { people, today });
  assert.equal(p.ok, true);
  assert.equal(p.owner, 'Yash');
  assert.equal(p.usdtInr, null);
  assert.equal(p.items.length, 3);
  near(p.items[0].qty, 0.01000009, 1e-9);
  assert.deepEqual(p.items[0].wallets, ['Flexible Earn', 'Spot']);
});

test('parseCrypto refuses another person, a future date and bad figures', () => {
  assert.equal(parseCrypto({ ...file, owner: 'Kruti' }, { owner: 'Yash', people, today }).ok, false);
  assert.equal(parseCrypto({ ...file, owner: 'Someone' }, { people, today }).ok, false);
  assert.equal(parseCrypto({ ...file, asOf: '2026-12-01' }, { people, today }).ok, false);
  assert.equal(parseCrypto({ ...file, holdings: [] }, { people, today }).ok, false);
  assert.equal(parseCrypto({ ...file, usdtInr: 'abc' }, { people, today }).ok, false);
  assert.equal(parseCrypto({ ...file, holdings: [{ asset: 'BTC', qty: -1, priceUsdt: 1 }] }, { people, today }).ok, false);
  assert.equal(parseCrypto({ ...file, holdings: [{ asset: 'BTC', qty: 1 }] }, { people, today }).ok, false);
  assert.equal(parseCrypto(file, { owner: 'Kruti', people, today }).owner, 'Kruti');
});

test('a very small quantity and a typed rate are read', () => {
  const p = parseCrypto({ ...file, usdtInr: '88.5', holdings: [{ asset: 'USDC', qty: 2.5e-6, priceUsdt: 1 }] }, { people, today });
  assert.equal(p.usdtInr, 88.5);
  assert.equal(p.items[0].qty, 2.5e-6);
  assert.equal(parseRate('0'), null);
  assert.equal(parseRate(''), null);
});

test('mergeCrypto keeps invested amounts, flags a changed quantity and lists coins that left', () => {
  const previous = { items: [{ asset: 'BTC', qty: 0.005, priceUsdt: 1, invested: 20000 }, { asset: 'UNI', qty: 5, priceUsdt: 4 }] };
  const m = mergeCrypto(previous, parseCrypto(file, { people, today }), 90);
  assert.equal(m.data.items[0].invested, 20000);
  assert.equal(m.changes[0].checkInvested, true);
  assert.deepEqual(m.gone, ['UNI']);
  assert.equal(m.data.usdtInr, 90);
});

test('computeCrypto values in rupees and counts P&L only where the cost is known', () => {
  const doc = { people: { Yash: { asOf: '2026-11-20', usdtInr: 90, items: [{ asset: 'BTC', qty: 0.01, priceUsdt: 60000, invested: 45000 }, { asset: 'TRX', qty: 1000, priceUsdt: 0.3 }, { asset: 'DON', qty: 1, priceUsdt: 0 }] } } };
  const c = computeCrypto(doc, { today });
  near(c.value, 81000);
  near(c.valueUsdt, 900);
  near(c.invested, 45000);
  near(c.pnl, 9000);
  near(c.pnlPct, 20);
  assert.deepEqual(c.unknownCost, ['TRX']);
  assert.equal(c.hidden, 1);
  assert.equal(c.stale, true);
  assert.equal(computeCrypto(doc, { owner: 'Kruti', today }).rows.length, 0);
  assert.equal(computeCrypto(null, { today }).pnl, null);
});

test('checkCryptoEdit sets the rate and sets or clears invested amounts', () => {
  const person = { asOf: today, usdtInr: 90, items: [{ asset: 'BTC', qty: 1, priceUsdt: 2, invested: 5 }, { asset: 'TRX', qty: 1, priceUsdt: 1 }] };
  const r = checkCryptoEdit(person, { rate: '92.4', invested: { BTC: '', TRX: '1,500' } });
  assert.equal(r.ok, true);
  assert.equal(r.data.usdtInr, 92.4);
  assert.equal('invested' in r.data.items[0], false);
  assert.equal(r.data.items[1].invested, 1500);
  assert.equal(checkCryptoEdit(person, { rate: '', invested: {} }).ok, false);
  assert.equal(checkCryptoEdit(person, { rate: '90', invested: { TRX: 'x' } }).ok, false);
  assert.equal(checkCryptoEdit(person, { rate: '90', invested: {} }).data.items[0].invested, 5);
});

test('crypto counts in net worth, for the person who holds it', () => {
  const doc = { people: { Yash: { asOf: today, usdtInr: 100, items: [{ asset: 'BTC', qty: 1, priceUsdt: 10 }] } } };
  const crypto = cryptoByOwner(doc);
  const all = computeNetWorth({ rows: [{ value: 500 }], crypto, today });
  near(all.total, 1500);
  assert.deepEqual(all.parts.map((p) => p.key), ['crypto', 'funds']);
  near(computeNetWorth({ crypto, owner: 'Kruti', today }).total, 0);
});
