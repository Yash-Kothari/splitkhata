import test from 'node:test';
import assert from 'node:assert/strict';
import { attentionItems } from '../lib/attention.js';
import { nameTwins, formatRupeesRounded } from '../lib/portfolio.js';

const today = '2026-12-03';
const money = (n) => `₹${n}`;

test('nothing to say gives an empty list', () => {
  assert.deepEqual(attentionItems({ today, money, dates: { count: 0 } }), []);
});

test('urgent lines come first, and each says where to go', () => {
  const items = attentionItems({
    today,
    money,
    nudges: [{ key: 'cas', level: 'stale', text: 'CAS due.' }, { key: 'limit-x', level: 'old', text: 'Over a limit.' }],
    premiums: [{ id: 'a', name: 'Life', premium: 500, next: '2026-12-08', days: 5 }],
    goals: [{ id: 'g', name: 'House', onTrack: false, short: 90 }, { id: 'h', name: 'Car', onTrack: true, short: 0 }],
  });
  assert.deepEqual(items.map((i) => i.key), ['limit-x', 'premium-a', 'cas', 'goal-g']);
  assert.equal(items[0].settings, 'portfolioLimits');
  assert.equal(items[2].settings, 'portfolioData');
  assert.equal(items[3].section, 'plan');
  assert.equal(items[1].text, 'Life: premium of ₹500 due in 5 days, on 8 Dec 2026.');
  assert.deepEqual(items[1].paid, { id: 'a', date: '2026-12-08' });
});

test('a premium is raised from five days before, and as overdue until paid', () => {
  const say = (days, next) => attentionItems({ today, money, showOwner: true, premiums: [{ id: 'a', name: 'Life', owner: 'Kruti', premium: 5, next, days }] });
  assert.deepEqual(say(6, '2026-12-09'), []);
  assert.match(say(5, '2026-12-08')[0].text, /^Life \(Kruti\): .* due in 5 days/);
  assert.match(say(-2, '2026-12-01')[0].text, /was due on 1 Dec 2026, 2 days ago\.$/);
});

test('cover gaps are raised once the figures are known', () => {
  const keys = (cover) => attentionItems({ today, money, cover }).map((i) => i.key);
  assert.deepEqual(keys({ gap: 500, pct: 40, hasHealth: false }), ['life-cover', 'health-cover']);
  assert.deepEqual(keys({ gap: 0, pct: 120, hasHealth: true }), []);
  assert.deepEqual(keys(null), []);
});

test('asset mix is raised only from five points off target', () => {
  const mix = { classes: [{ label: 'Equity', pct: 78, target: 70 }, { label: 'Debt', pct: 16, target: 20 }, { label: 'Gold', pct: 6, target: null }] };
  assert.equal(attentionItems({ today, money, mix })[0].text, 'Asset mix is off your target: Equity 8 points over.');
});

test('tax-free gain is raised from ₹1,000 and turns urgent near 31 March', () => {
  const h = (gain) => [{ owner: 'Yash', h: { gain, fy: { end: '2027-03-31' } } }];
  assert.deepEqual(attentionItems({ today, money, harvest: h(999) }), []);
  assert.equal(attentionItems({ today, money, harvest: h(5000) })[0].level, 'info');
  assert.equal(attentionItems({ today: '2027-03-01', money, harvest: h(5000) })[0].level, 'stale');
});

test('tax and exit load dates are one line', () => {
  const dates = { count: 2, longTerm: [{ key: 'f', first: '2026-12-20' }], exitLoad: [{ key: 'f', first: '2026-12-10' }], unlock: [] };
  assert.equal(attentionItems({ today, money, dates })[0].text, 'Units in 1 fund turn long term or pay less exit load in the next 30 days, from 10 Dec 2026.');
});

test('two lines with one name are told apart by person, or by where they are held', () => {
  const names = (list) => nameTwins(list).map((i) => i.short);
  assert.deepEqual(names([{ short: 'Flexi', group: 'zerodha' }, { short: 'Flexi', group: 'other', owner: 'Kruti' }]), ['Flexi', 'Flexi (Kruti)']);
  assert.deepEqual(names([{ short: 'Flexi', group: 'zerodha' }, { short: 'Flexi', group: 'other' }]), ['Flexi', 'Flexi (other)']);
  assert.deepEqual(names([{ short: 'Flexi', group: 'zerodha' }, { short: 'Flexi', group: 'other' }, { short: 'Flexi', group: 'zerodha', owner: 'Kruti' }]), ['Flexi', 'Flexi (other)', 'Flexi (Kruti)']);
});

test('amounts lose their paise from ₹100 up', () => {
  assert.equal(formatRupeesRounded(2363770.88), '₹23,63,771');
  assert.equal(formatRupeesRounded(-704), '-₹704');
  assert.equal(formatRupeesRounded(45.5), '₹45.50');
  assert.equal(formatRupeesRounded(0), '₹0');
});
