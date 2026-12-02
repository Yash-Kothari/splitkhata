import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formatRupeesCompact, formatRupeesRounded } from './portfolio';
import { getJSON, setJSON } from './deviceStore';

// "Hide amounts": one switch for the whole Portfolio tab, for showing the screen to someone or using it in public.
// Rupee amounts and units become dots; percentages stay, since they say nothing about how much you hold. The choice is
// remembered on this device only. Components format every amount through this hook instead of formatCurrency, so this is also where paise are dropped.
const KEY = 'portfolio_hide_amounts';
// Set in Settings: every visit starts hidden on this device, and showing amounts lasts for that visit only.
export const START_HIDDEN_KEY = 'portfolio_start_hidden';
const DOTS = '••••••';

const PrivacyContext = createContext({
  hidden: false,
  toggle: () => {},
  money: (n) => formatRupeesRounded(n),
  signed: (n) => `${n > 0 ? '+' : ''}${formatRupeesRounded(n)}`,
  compact: (n) => formatRupeesCompact(n),
  units: (text) => text,
});

export function PortfolioPrivacyProvider({ children }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getJSON(KEY, false), getJSON(START_HIDDEN_KEY, false)]).then(([stored, startHidden]) => {
      if (!cancelled) setHidden(Boolean(stored || startHidden));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = useCallback(() => {
    const next = !hidden;
    setHidden(next);
    setJSON(KEY, next);
  }, [hidden]);

  const value = useMemo(
    () => ({
      hidden,
      toggle,
      money: (n) => (hidden ? `₹ ${DOTS}` : formatRupeesRounded(n)),
      signed: (n) => (hidden ? `${n > 0 ? '+' : n < 0 ? '-' : ''}₹ ${DOTS}` : `${n > 0 ? '+' : ''}${formatRupeesRounded(n)}`),
      compact: (n) => (hidden ? DOTS : formatRupeesCompact(n)),
      units: (text) => (hidden ? DOTS : text),
    }),
    [hidden, toggle],
  );

  return <PrivacyContext.Provider value={value}>{children}</PrivacyContext.Provider>;
}

export function usePortfolioPrivacy() {
  return useContext(PrivacyContext);
}
