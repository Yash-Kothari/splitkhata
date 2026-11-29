// The month grid of the P&L calendar. Pure; tested in tests/pnlCalendar.test.mjs.

// Weeks starting on Monday; a cell is an ISO date, or null outside the month.
export function calendarWeeks({ year, month }) {
  const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length }, (_, i) => `${year}-${String(month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

// `byDate` is { date: gain }.
export function dayStats(byDate) {
  const days = Object.entries(byDate);
  if (!days.length) return null;
  const ranked = [...days].sort((a, b) => b[1] - a[1]);
  return {
    total: days.reduce((a, [, v]) => a + v, 0),
    up: days.filter(([, v]) => v >= 0.5).length,
    down: days.filter(([, v]) => v <= -0.5).length,
    best: ranked[0],
    worst: ranked[ranked.length - 1],
  };
}

// Short enough for a narrow cell: 850, 12k, 1.2L.
export function shortAmount(v) {
  const n = Math.abs(v);
  const sign = v <= -0.5 ? '-' : '';
  if (n >= 99950) return `${sign}${(n / 100000).toFixed(1)}L`;
  if (n >= 9950) return `${sign}${Math.round(n / 1000)}k`;
  if (n >= 999.5) return `${sign}${(n / 1000).toFixed(1)}k`;
  return `${sign}${Math.round(n)}`;
}
