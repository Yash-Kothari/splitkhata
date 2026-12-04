// Emergency cover: how many months of Household spending the money you can reach quickly would pay for. Pure; tested in
// tests/emergencyCover.test.mjs.
import { isStock, ownerOf } from './portfolio.js';
import { itemValue, monthlyOn } from './netWorth.js';
import { computeMemberTotals, isCountableSpend } from './utils.js';

// Debt funds that pay out within a day or so. Other debt funds can move in price, so they are not counted.
const LIQUID = /\b(liquid|overnight|money market)\b/i;
export const isLiquidFund = (fund) => !isStock(fund) && LIQUID.test(fund.name || fund.short || '');

// The `count` calendar months before this one, newest first, as 'YYYY-MM'.
export function monthsBefore(today, count) {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 2 - i, 1));
    return d.toISOString().slice(0, 7);
  });
}

// Household spending per full month: everything for everyone (`owner` null), or that person's share. Months with nothing
// recorded are left out rather than counted as free.
export function monthlySpend({ entries = [], members = [], owner = null, today, count = 3 }) {
  return monthsBefore(today, count)
    .map((month) => {
      const mine = entries.filter((e) => isCountableSpend(e, month, 'household'));
      if (!mine.length) return null;
      const amount = owner ? computeMemberTotals(mine, members)[owner] || 0 : mine.reduce((a, e) => a + (Number(e.amount) || 0), 0);
      return { month, amount };
    })
    .filter(Boolean);
}

// `rows` are the portfolio's holdings and `items` the hand-kept balances. Ready money is liquid funds and savings.
// `withEmi` adds the monthly loan repayments, for when they are not recorded as expenses.
export function computeEmergencyCover({ rows = [], items = [], entries = [], members = [], owner = null, today, count = 3, withEmi = true }) {
  const mine = (x) => !owner || ownerOf(x) === owner;
  const liquid = rows.filter((r) => mine(r) && isLiquidFund(r) && r.value >= 0.5).map((r) => ({ key: r.key, name: r.short || r.name, owner: ownerOf(r), value: r.value }));
  const savings = items
    .filter((i) => mine(i) && i.kind === 'savings')
    .map((i) => ({ key: i.id, name: i.name, owner: ownerOf(i), value: itemValue(i, {}, today).value, asOf: i.asOf, stale: itemValue(i, {}, today).stale }));
  const ready = [...liquid, ...savings].reduce((a, x) => a + x.value, 0);
  const months = monthlySpend({ entries, members, owner, today, count });
  const spend = months.length ? months.reduce((a, m) => a + m.amount, 0) / months.length : 0;
  const emi = items
    .filter((i) => mine(i) && i.kind === 'loan' && itemValue(i, {}, today).value < 0)
    // The whole installment leaves the bank; the principal alone is used only where the installment was not entered.
    .reduce((a, i) => a + (Number(i.emi) || monthlyOn(i, today)), 0);
  const monthly = spend + (withEmi ? emi : 0);
  // Looking at everyone, a person whose spending counts but who has no ready money recorded makes the cover read low.
  const holders = new Set([...liquid, ...savings].map((x) => x.owner));
  const without = owner || !holders.size ? [] : members.filter((m) => !holders.has(m));
  return { liquid, savings, ready, months, spend, emi, monthly, cover: months.length && monthly > 0 ? ready / monthly : null, without };
}
