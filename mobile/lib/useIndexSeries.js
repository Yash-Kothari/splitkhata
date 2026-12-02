import { useEffect, useMemo, useState } from 'react';
import { fetchScheme } from './usePortfolio';
import { reportError } from './errorReporting';
import { addDaysISO } from './portfolio';
import { comparableFunds } from './indexCompare';
import { LEAD_DAYS } from './portfolioPeriod';
import { todayISO } from './utils';

// The benchmark's prices back to the first purchase, fetched once per visit and shared by everything that compares.
const cache = new Map();

// `series` is undefined while fetching and null when it could not be fetched; `first` is null with no history to compare.
export default function useIndexSeries({ funds, ledgers, rows, benchmark }) {
  const [attempt, setAttempt] = useState(0);
  const [fetched, setFetched] = useState({ key: null, series: null });
  const today = todayISO();
  const first = useMemo(() => {
    const { used } = comparableFunds({ funds, ledgers, rows, equityOnly: false });
    return used.reduce((d, f) => ledgers[f.key].events.reduce((x, e) => (!x || e.date < x ? e.date : x), d), null);
  }, [funds, ledgers, rows]);
  const key = first && benchmark?.schemeCode ? `${benchmark.schemeCode}|${first}|${today}` : null;

  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    if (!cache.has(key)) cache.set(key, fetchScheme(benchmark.schemeCode, addDaysISO(first, -LEAD_DAYS), today));
    cache.get(key).then(
      (series) => live && setFetched({ key, series }),
      (err) => {
        cache.delete(key);
        reportError(err, 'Could not fetch the index prices');
        if (live) setFetched({ key, series: null });
      },
    );
    return () => {
      live = false;
    };
    // `key` stands for the scheme and dates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const retry = () => {
    setFetched({ key: null, series: null });
    setAttempt((n) => n + 1);
  };
  return { first, series: fetched.key === key ? fetched.series : undefined, retry };
}
