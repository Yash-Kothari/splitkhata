import { useEffect, useMemo, useState } from 'react';
import { fetchScheme } from './usePortfolio';
import { reportError } from './errorReporting';
import { todayISO } from './utils';
import { addDaysISO } from './portfolio';
import { periodBounds, fundsHeldIn, computePeriodHistory, codesToFetch, LEAD_DAYS } from './portfolioPeriod';

// Older prices are fetched when a past period is picked and kept for this visit only: years of them for every fund would
// make the whole portfolio slow to load if they were stored.
const cache = new Map();
const load = (code, from, to) => {
  const key = `${code}|${from}|${to}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      fetchScheme(code, from, to).catch((err) => {
        cache.delete(key);
        throw err;
      }),
    );
  }
  return cache.get(key);
};

const merge = (a = [], b = []) => [...new Map([...a, ...b])].sort((x, y) => (x[0] < y[0] ? -1 : 1));

// The history of one picked period ({ year, month }), or null while nothing is picked.
export default function usePeriodHistory(period, { funds, ledgers, navByCode }) {
  const [fetched, setFetched] = useState({ key: null, navs: {}, failed: 0 });
  // A period is a picked month or year, or a stretch given outright ({ from, to }).
  const bounds = period ? (period.from ? period : periodBounds(period, todayISO())) : null;
  const from = bounds?.from || null;
  const to = bounds?.to || null;

  // Only the funds whose stored prices do not reach back far enough.
  const wanted = useMemo(() => {
    if (!from) return [];
    return codesToFetch(fundsHeldIn(funds, ledgers, from, to), navByCode, addDaysISO(from, -LEAD_DAYS), to);
  }, [funds, ledgers, navByCode, from, to]);
  const key = from ? `${from}|${to}|${wanted.join(',')}` : null;

  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    const start = addDaysISO(from, -LEAD_DAYS);
    const queue = [...wanted];
    const navs = {};
    let failed = 0;
    const worker = async () => {
      for (let code = queue.shift(); code; code = queue.shift()) {
        try {
          navs[code] = await load(code, start, to);
        } catch (err) {
          failed += 1;
          if (failed === 1) reportError(err, 'Could not fetch older NAVs');
        }
      }
    };
    // Two at a time, like the daily NAV check: the price service refuses bursts.
    Promise.all([worker(), worker()]).then(() => {
      if (live) setFetched({ key, navs, failed });
    });
    return () => {
      live = false;
    };
    // `key` stands for the dates and the schemes wanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const ready = key != null && fetched.key === key;
  const history = useMemo(() => {
    if (!ready) return null;
    const navs = { ...navByCode };
    for (const [code, series] of Object.entries(fetched.navs)) navs[code] = merge(series, navByCode?.[code]);
    return computePeriodHistory({ funds, ledgers, navByCode: navs, from, to });
  }, [ready, fetched, funds, ledgers, navByCode, from, to]);

  return { history, loading: key != null && !ready, failed: ready ? fetched.failed : 0, from, to };
}
