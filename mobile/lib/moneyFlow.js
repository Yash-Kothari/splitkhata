// Where each month's pay went: spending, loan installments, money invested, and what stayed. Pure; tested in
// tests/overview.test.mjs. Today's pay and installment are used for every month, as in the savings rate.
import { financialYear } from './portfolioLedger.js';

// `spend` is spendByMonth's list, `flows` monthlyFlows' byMonth. Newest month first.
export function moneyFlow({ spend = [], income, flows = {}, emi = 0, addEmi = true }) {
  if (!income?.complete) return [];
  const loan = addEmi ? emi : 0;
  return spend.map((m) => {
    const f = flows[m.month] || {};
    // Money taken back out of funds is not pay, so it only reduces what went in.
    const invested = (f.sip || 0) + (f.other || 0) - (f.out || 0);
    const kept = income.total - m.total - loan;
    return { month: m.month, pay: income.total, spend: m.total, loan, invested, left: kept - invested, kept, rate: (kept / income.total) * 100 };
  });
}

// The months of this financial year, or of the one before ('this' | 'last').
export function fyDate(which, today) {
  if (which !== 'last') return today;
  const start = financialYear(today).start;
  return `${start.slice(0, 4)}-03-31`;
}

export const inFinancialYear = (month, fy) => month >= fy.start.slice(0, 7) && month <= fy.end.slice(0, 7);
