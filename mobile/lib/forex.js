// Foreign-currency fees on a card: the bank's markup on the purchase, and GST on that markup. Both appear
// on the card statement as charges of their own, earn nothing, and are part of what the purchase cost.

export const GST_PCT = 18;

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// A card's markup rate on `date`. Banks change it from time to time, so a card keeps every rate with the day
// it applies from: [{ from: 'YYYY-MM-DD' | '', pct }]. '' means "from the start". null when none applies.
export function markupPctOn(history, date) {
  let best = null;
  for (const rate of history || []) {
    const from = rate.from || '';
    if (from <= (date || '') && (!best || from >= (best.from || ''))) best = rate;
  }
  return best ? best.pct : null;
}

// The history with this rate added; a rate from the same day replaces the one there.
export function withMarkupRate(history, from, pct) {
  const normalized = from || '';
  return [...(history || []).filter((r) => (r.from || '') !== normalized), { from: normalized, pct }].sort((a, b) => (a.from || '').localeCompare(b.from || ''));
}

// The fees on a purchase. `markup` / `gst` are figures typed off the statement, used instead of the worked-out ones.
export function forexFees(base, pct, { markup = null, gst = null } = {}) {
  const fee = markup ?? round2((Number(base) * Number(pct || 0)) / 100);
  const tax = gst ?? round2((fee * GST_PCT) / 100);
  return { markup: fee, gst: tax, total: round2(Number(base) + fee + tax) };
}

// What the Markup ₹ and GST ₹ boxes hold when a saved entry is edited: a figure only where it differs from what
// the form would work out by itself (null = work it out). A refund works out to no markup, so any it gave back
// is kept as typed.
export function savedFeeDrafts(forex) {
  if (!forex) return { markup: null, gst: null };
  const { base, pct, markup, gst } = forex;
  const autoMarkup = base < 0 ? 0 : forexFees(base, pct).markup;
  return {
    markup: autoMarkup === markup ? null : String(Math.abs(markup)),
    gst: forexFees(base, pct, { markup }).gst === gst ? null : String(Math.abs(gst)),
  };
}

// The fees a card line or entry carries, and what a card line actually puts on the bill.
export const feesOf = (record) => round2((Number(record?.forex?.markup) || 0) + (Number(record?.forex?.gst) || 0));
export const chargedOf = (txn) => (feesOf(txn) ? round2(Number(txn.amount) + feesOf(txn)) : txn.amount);
