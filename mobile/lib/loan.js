// Loan arithmetic: how long a balance lasts at an installment and rate, and what paying extra saves. Interest is taken on
// the balance once a month, which is close to but not exactly how a lender counts days. Pure; tested in tests/loan.test.mjs.
const MAX_MONTHS = 600;

export function amortise({ balance, ratePct, emi, extraMonthly = 0, lumpSum = 0 }) {
  const r = ratePct / 1200;
  let owed = Math.max(0, balance - lumpSum);
  let months = 0;
  let interest = 0;
  while (owed > 0.5) {
    const due = owed * r;
    // An installment that does not cover the interest never ends.
    if (emi + extraMonthly <= due || months >= MAX_MONTHS) return null;
    interest += due;
    owed = Math.max(0, owed + due - emi - extraMonthly);
    months += 1;
  }
  return { months, interest };
}

// The installment that clears `balance` in `months`.
export function emiFor({ balance, ratePct, months }) {
  const r = ratePct / 1200;
  if (!(months > 0)) return null;
  return r ? (balance * r) / (1 - (1 + r) ** -months) : balance / months;
}

// Paying extra, two ways: keep the installment and finish sooner, or keep the end date and pay less each month.
export function prepaymentPlan({ balance, ratePct, emi, lumpSum = 0, extraMonthly = 0 }) {
  const now = amortise({ balance, ratePct, emi });
  if (!now) return null;
  const sooner = amortise({ balance, ratePct, emi, lumpSum, extraMonthly });
  let lower = null;
  if (lumpSum > 0 && lumpSum < balance) {
    const smaller = emiFor({ balance: balance - lumpSum, ratePct, months: now.months });
    // The same months at a smaller installment; the last one may be part of a month.
    const run = amortise({ balance: balance - lumpSum, ratePct, emi: smaller });
    lower = run ? { emi: smaller, saved: now.interest - run.interest } : null;
  }
  return { now, sooner: { ...sooner, monthsSaved: now.months - sooner.months, saved: now.interest - sooner.interest }, lower };
}

// 'YYYY-MM' that many months after today.
export function monthAfter(today, months) {
  const [y, m] = today.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 7);
}
