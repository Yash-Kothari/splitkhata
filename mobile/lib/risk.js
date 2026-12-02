// How rough the ride was: the worst fall from a high, the worst month and how much the value swings. Worked from each
// day's gain on the units held the day before, so money added or taken out never reads as a rise or fall. Pure; tested
// in tests/overview.test.mjs.
const TRADING_DAYS = 250;
// Fewer days than this say too little.
export const RISK_MIN_DAYS = 60;

export function riskOf({ dates = [], value = [], day = [] }) {
  const returns = [];
  for (let i = 1; i < dates.length; i += 1) {
    if (value[i - 1] > 0) returns.push({ date: dates[i], r: day[i] / value[i - 1] });
  }
  if (returns.length < RISK_MIN_DAYS) return null;
  let level = 1;
  let high = 1;
  let highDate = dates[0];
  let worst = { pct: 0, from: null, to: null };
  const months = new Map();
  for (const { date, r } of returns) {
    level *= 1 + r;
    if (level > high) {
      high = level;
      highDate = date;
    }
    const fall = (level / high - 1) * 100;
    if (fall < worst.pct) worst = { pct: fall, from: highDate, to: date };
    const month = date.slice(0, 7);
    months.set(month, (months.get(month) || 1) * (1 + r));
  }
  const [month, factor] = [...months.entries()].sort((a, b) => a[1] - b[1])[0];
  const mean = returns.reduce((a, x) => a + x.r, 0) / returns.length;
  const variance = returns.reduce((a, x) => a + (x.r - mean) ** 2, 0) / (returns.length - 1);
  return {
    drawdown: worst,
    worstMonth: { month, pct: (factor - 1) * 100 },
    // A year's typical swing, from the day-to-day one.
    volatility: Math.sqrt(variance * TRADING_DAYS) * 100,
    since: dates[0],
    days: returns.length,
  };
}
