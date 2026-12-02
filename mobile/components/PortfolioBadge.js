import { useEffect, useState } from 'react';
import usePortfolio from '../lib/usePortfolio';
import useAttention from '../lib/useAttention';
import { setAttentionCount } from '../lib/attentionStore';
import { getJSON } from '../lib/deviceStore';
import { todayISO } from '../lib/utils';
import { formatRupeesRounded } from '../lib/portfolio';

// Works out the tab's count while another tab is open, so it shows without opening Portfolio. It only reads: the daily
// price check stays with the Portfolio tab. Draws nothing.
function Count({ view }) {
  const p = usePortfolio({ autoBackfill: false, view });
  if (p.loading || !p.hasSetup) return null;
  return <Items p={p} />;
}

function Items({ p }) {
  const items = useAttention(p, todayISO(), formatRupeesRounded);
  useEffect(() => setAttentionCount(items.length), [items.length]);
  return null;
}

export default function PortfolioBadge() {
  // The same person the tab was last left showing.
  const [view, setView] = useState(undefined);
  useEffect(() => {
    let live = true;
    getJSON('portfolio_view', null).then((stored) => live && setView(stored || null));
    return () => {
      live = false;
    };
  }, []);
  return view === undefined ? null : <Count view={view} />;
}
