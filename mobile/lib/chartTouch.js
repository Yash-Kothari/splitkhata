// A finger sliding along a chart (components/PortfolioLineChart.js TapColumns).

// A drag counts as sliding along the chart only once it is clearly sideways, so starting to scroll the page over a
// chart does not move the picked point.
export const SLIDE_START = 6;
export function isSlide(dx, dy) {
  return Math.abs(dx) >= SLIDE_START && Math.abs(dx) > Math.abs(dy);
}

// Which of the n columns, each `slot` wide, the finger is over; past either end it stays on the end column.
export function columnAt(offsetX, slot, n) {
  if (n < 1 || !(slot > 0)) return 0;
  return Math.min(Math.max(Math.floor(offsetX / slot), 0), n - 1);
}

// How far round a ring a point is, clockwise from the top, from 0 to 1. dx and dy are measured from the centre, downwards.
export function ringFraction(dx, dy) {
  return (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1;
}

// Which part of a ring or split bar lies that far along it. `shares` are the parts' sizes in drawing order and `whole`
// is the full ring or bar, which can be more than their sum; -1 where there is no part.
export function partAt(fraction, shares, whole = shares.reduce((a, b) => a + b, 0)) {
  if (!(whole > 0)) return -1;
  const at = Math.min(Math.max(fraction, 0), 1 - 1e-6);
  let end = 0;
  for (let i = 0; i < shares.length; i++) {
    end += shares[i] / whole;
    if (shares[i] > 0 && at < end) return i;
  }
  return -1;
}
