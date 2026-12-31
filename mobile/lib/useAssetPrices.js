import { useEffect, useState } from 'react';
import { addDaysISO, parseMfapiHistory } from './portfolio';
import { GOLD_ETF, parsePairs } from './netWorth';
import { todayISO } from './utils';

// The public NPS price service and the AMFI mirror. Only public scheme codes are ever sent.
const NPS_API = 'https://npsnav.in/api';
const MF_API = 'https://api.mfapi.in/mf';
// One fetch of each per app session, shared by the card and the Settings page; a failed one is tried again next time.
const cache = new Map();

function once(key, load) {
  if (!cache.has(key)) {
    cache.set(
      key,
      load().catch(() => {
        cache.delete(key);
        return null;
      }),
    );
  }
  return cache.get(key);
}

async function json(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Price service answered ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// A date range, not the bare scheme: the mirror's cached replies have no CORS header (see usePortfolio).
const loadGold = async () => {
  const to = todayISO();
  const series = parseMfapiHistory((await json(`${MF_API}/${GOLD_ETF.schemeCode}?startDate=${addDaysISO(to, -20)}&endDate=${to}`))?.data);
  if (!series.length) throw new Error('No gold price');
  return series[series.length - 1][1];
};
const loadNps = async () => Object.fromEntries(Object.entries(parsePairs(await json(`${NPS_API}/latest-min`))).map(([k, v]) => [k, Number(v)]));
const loadSchemes = async () => parsePairs(await json(`${NPS_API}/schemes`));

// Today's gold and NPS prices, fetched only when something needs them. `failed` lists what could not be fetched.
export default function useAssetPrices({ gold = false, nps = false, schemes = false } = {}) {
  const [prices, setPrices] = useState(
    /** @type {{ gold: number | null, nps: Record<string, number> | null, schemes: Record<string, string> | null, failed: string[] }} */ ({ gold: null, nps: null, schemes: null, failed: [] }),
  );
  useEffect(() => {
    let live = true;
    const today = todayISO();
    const wanted = /** @type {[string, string, () => Promise<unknown>][]} */ ([]);
    if (gold) wanted.push(['gold', `gold:${today}`, loadGold]);
    if (nps) wanted.push(['nps', `nps:${today}`, loadNps]);
    if (schemes) wanted.push(['schemes', `schemes:${today}`, loadSchemes]);
    wanted.forEach(([key, cacheKey, load]) => {
      once(cacheKey, load).then((value) => {
        if (!live) return;
        setPrices((p) => ({ ...p, [key]: value, failed: value ? p.failed.filter((k) => k !== key) : [...new Set([...p.failed, key])] }));
      });
    });
    return () => {
      live = false;
    };
  }, [gold, nps, schemes]);
  return prices;
}
