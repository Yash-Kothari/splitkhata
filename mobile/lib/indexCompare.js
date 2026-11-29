// "What if the same money had gone into the index?": every purchase and sale in the transaction histories is repeated in
// the benchmark fund on the same day. Pure; tested in tests/indexCompare.test.mjs.
import { isStock, navOnOrBefore } from './portfolio.js';
import { xirr } from './portfolioLedger.js';

export const isDebtFund = (fund) => /debt|liquid|overnight/i.test(fund.category || '');

// The funds that can be compared (a history to repeat), and those held without one.
export function comparableFunds({ funds = [], ledgers = {}, rows = [], equityOnly = true }) {
  const wanted = funds.filter((f) => !isStock(f) && !(equityOnly && isDebtFund(f)));
  const used = wanted.filter((f) => ledgers[f.key]?.events?.length);
  const missing = wanted.filter((f) => !ledgers[f.key]?.events?.length && rows.some((r) => r.key === f.key && r.value > 0)).map((f) => f.short || f.name || f.key);
  return { used, missing };
}

// `series` is the benchmark's [date, price] list, oldest first, reaching back to the first purchase.
export function compareWithIndex({ funds, ledgers, rows = [], series = [], today, equityOnly = true }) {
  const { used, missing } = comparableFunds({ funds, ledgers, rows, equityOnly });
  const events = used.flatMap((f) => ledgers[f.key].events).filter((e) => e.date <= today).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (!events.length || !series.length) return null;
  let units = 0;
  let bought = 0;
  let sold = 0;
  let early = 0;
  const flows = [];
  for (const e of events) {
    let price = navOnOrBefore(series, e.date)?.[1];
    if (!price) {
      // Money that moved before the benchmark fund had a price is put in at its first one.
      price = series[0][1];
      early += 1;
    }
    if (e.units > 0) {
      units += e.amount / price;
      bought += e.amount;
      flows.push({ date: e.date, amount: -e.amount });
    } else {
      units -= e.amount / price;
      sold += e.amount;
      flows.push({ date: e.date, amount: e.amount });
    }
  }
  const mine = rows.filter((r) => used.some((f) => f.key === r.key)).reduce((a, r) => a + r.value, 0);
  const index = units * series[series.length - 1][1];
  const side = (value) => ({ value, gain: value + sold - bought, xirr: xirr([...flows, { date: today, amount: value }]) });
  return { since: events[0].date, bought, sold, mine: side(mine), index: side(index), difference: mine - index, funds: used.length, missing, early };
}
