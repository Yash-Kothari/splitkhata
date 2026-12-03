import test from 'node:test';
import assert from 'node:assert/strict';
import { lossPlan, computeReturns } from '../lib/portfolioLedger.js';
import { aimSips } from '../lib/portfolioInsights.js';

const today = '2026-12-03';
const fund = { key: 'f', short: 'Fund', name: 'Fund' };
const facts = { taxClassOf: () => 'equity', detailsOf: () => ({ exitLoad: [] }), lockInOf: () => 0, today };
const lot = (date, units, cost) => ({ date, units, cost });
const plan = (lots, nav, extra = {}) => lossPlan({ rows: [{ ...fund, nav }], funds: [fund], ledgers: { f: { lots, sales: [] } }, ...facts, ...extra });

test('the loss is the oldest run of units that adds up to the most, split by holding time', () => {
  // Oldest gains 100, then a long-term lot loses 500, a recent one loses 300, and the newest gains.
  const l = plan([lot('2024-01-01', 10, 900), lot('2025-01-01', 10, 1500), lot('2026-06-01', 10, 1300), lot('2026-11-01', 10, 500)], 100);
  assert.equal(l.picks[0].units, 30);
  assert.equal(l.long, -400);
  assert.equal(l.short, -300);
  assert.equal(l.loss, -700);
});

test('no loss to offer when the oldest units hide it, or when they are locked in', () => {
  assert.deepEqual(plan([lot('2024-01-01', 10, 100), lot('2026-06-01', 10, 1300)], 100).picks, []);
  assert.deepEqual(plan([lot('2026-06-01', 10, 1300)], 100, { lockInOf: () => 36 }).picks, []);
});

const funds = [
  { key: 'eq', name: 'Flexi', category: 'Flexi Cap' },
  { key: 'eq2', name: 'Mid', category: 'Mid cap' },
  { key: 'db', name: 'Liquid', category: 'Liquid' },
];
const rows = [{ ...funds[0], value: 90000 }, { ...funds[2], value: 10000 }];
const sum = (o) => Object.values(o).reduce((a, v) => a + v, 0);

test('SIP money goes to the class short of its target, keeping the daily total', () => {
  const aim = aimSips({ rows, funds, targets: { equity: 50, debt: 50 }, plan: { eq: 300, eq2: 100, db: 100 } });
  assert.equal(aim.perDay, 500);
  // A year adds 182,500 to 100,000: debt is 131,250 short of half and equity 51,250, so they share the SIP 360 to 140.
  assert.deepEqual(aim.plan, { eq: 105, eq2: 35, db: 360 });
  assert.equal(sum(aim.plan), 500);
});

test('a class already over its share gets nothing', () => {
  const aim = aimSips({ rows: [{ ...funds[0], value: 900000 }], funds, targets: { equity: 50, debt: 50 }, plan: { eq: 300, db: 100 } });
  assert.deepEqual(aim.plan, { db: 400 });
});

test('within a class it follows the SIPs there, and whole rupees add up', () => {
  const aim = aimSips({ rows: [], funds, targets: { equity: 100 }, plan: { eq: 200, eq2: 100, db: 101 } });
  assert.equal(sum(aim.plan), 401);
  assert.equal(aim.plan.db, undefined);
  assert.ok(Math.abs(aim.plan.eq / aim.plan.eq2 - 2) < 0.02);
});

test('a class with no SIP fund is reported, not filled', () => {
  const aim = aimSips({ rows, funds, targets: { equity: 50, gold: 50 }, plan: { eq: 400 } });
  const gold = aim.classes.find((c) => c.key === 'gold');
  assert.ok(gold.unplaced && gold.aimed > 0);
  assert.equal(sum(aim.plan) + gold.aimed, 400);
});

test('nothing to aim without targets or a SIP', () => {
  assert.equal(aimSips({ rows, funds, targets: null, plan: { eq: 1 } }), null);
  assert.equal(aimSips({ rows, funds, targets: { equity: 100 }, plan: {} }), null);
});

test('the yearly return is also given for each place the funds are held', () => {
  const held = [{ key: 'a', group: 'zerodha', short: 'A' }, { key: 'b', group: 'other', short: 'B' }];
  const rows = held.map((f) => ({ ...f, value: 110, navDate: today }));
  const ledgers = { a: { flows: [{ date: '2025-12-03', amount: -100 }] }, b: { flows: [{ date: '2026-11-20', amount: -100 }] } };
  const { byGroup } = computeReturns({ rows, funds: held, ledgers, today });
  assert.ok(Math.abs(byGroup.zerodha - 10) < 0.1);
  assert.equal(byGroup.other, null);
});
