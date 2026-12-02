// Which index fund an Indian equity fund is fairly measured against. All are index funds on AMFI, so their prices come
// from the same free service as the funds'. Large caps and anything unmatched use the portfolio's own benchmark (Nifty 50)
// or the broad Nifty 500. Pure; tested in tests/overview.test.mjs.
import { isStock } from './portfolio.js';
import { assetOf } from './portfolioInsights.js';

export const INDEXES = {
  small: { schemeCode: '148519', name: 'Nifty Smallcap 250' },
  mid: { schemeCode: '148726', name: 'Nifty Midcap 150' },
  broad: { schemeCode: '147625', name: 'Nifty 500' },
  pharma: { schemeCode: '150930', name: 'Nifty Pharma' },
};

// The fund's index, `null` for the portfolio's own benchmark, or `false` when no comparison would be fair (not Indian equity).
export function indexFor(fund, info) {
  if (isStock(fund) || assetOf(fund, info) !== 'equity') return false;
  const category = String(fund.category || '').toLowerCase();
  const name = String(fund.name || '').toLowerCase();
  if (/pharma|health/.test(name)) return INDEXES.pharma;
  if (/small ?cap/.test(category)) return INDEXES.small;
  if (/mid ?cap/.test(category)) return INDEXES.mid;
  if (/large ?cap/.test(category) || /nifty 50\b/.test(name)) return null;
  return INDEXES.broad;
}

// The index funds the held funds need prices for.
export function indexesNeeded(funds, info) {
  const out = new Map();
  for (const f of funds || []) {
    const index = indexFor(f, info);
    if (index) out.set(index.schemeCode, index);
  }
  return [...out.values()];
}
