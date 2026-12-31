import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
  const [loaded, setLoaded] = useState(false);
  const toggledRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getJSON(KEY, false), getJSON(START_HIDDEN_KEY, false)]).then(([stored, startHidden]) => {
      if (cancelled) return;
      if (!toggledRef.current) setHidden(Boolean(stored || startHidden));
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = useCallback(() => {
    toggledRef.current = true;
    setHidden((prev) => {
      const next = !prev;
      setJSON(KEY, next);
      return next;
    });
  }, []);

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

  // Hold rendering until the stored preference loads so "Start hidden" never flashes real amounts.
  if (!loaded) return null;
  return <PrivacyContext.Provider value={value}>{children}</PrivacyContext.Provider>;
}

export function usePortfolioPrivacy() {
  return useContext(PrivacyContext);
}
