import { useEffect, useMemo, useState } from 'react';
import { View, Text, ActivityIndicator, Pressable } from 'react-native';
import { FoldCard, Line, Note, HISTORY_NEEDED } from './PortfolioRows';
import PortfolioPills from './PortfolioPills';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { fetchScheme } from '../lib/usePortfolio';
import { reportError } from '../lib/errorReporting';
import { addDaysISO, formatShortDate } from '../lib/portfolio';
import { compareWithIndex, comparableFunds } from '../lib/indexCompare';
import { LEAD_DAYS } from '../lib/portfolioPeriod';
import { todayISO } from '../lib/utils';
import { gainClass, signedPct } from './PortfolioSummary';

// The benchmark's prices back to the first purchase, fetched once per visit.
const cache = new Map();

function Compare({ funds, ledgers, rows, benchmark }) {
  const { money, signed } = usePortfolioPrivacy();
  const [which, setWhich] = useState('equity');
  const [attempt, setAttempt] = useState(0);
  const [fetched, setFetched] = useState({ key: null, series: null });
  const equityOnly = which === 'equity';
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

  if (!benchmark?.schemeCode) return <Note>No benchmark fund is set in your fund list.</Note>;
  if (!first) return <Note>{HISTORY_NEEDED}</Note>;
  if (fetched.key !== key) {
    return (
      <View className="flex-row items-center gap-2 py-4">
        <ActivityIndicator />
        <Text className="font-body text-xs text-muted-text">Fetching index prices…</Text>
      </View>
    );
  }
  if (!fetched.series?.length) {
    return (
      <View>
        <Note tone="text-mustard">The index prices could not be fetched.</Note>
        <Pressable onPress={() => { setFetched({ key: null, series: null }); setAttempt((n) => n + 1); }} accessibilityRole="button" className="self-start mt-2 min-h-10 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center">
          <Text className="font-body-semibold text-xs text-ink">Try Again</Text>
        </Pressable>
      </View>
    );
  }
  const r = compareWithIndex({ funds, ledgers, rows, series: fetched.series, today, equityOnly });
  const rate = (v) => (v == null ? null : `${signedPct(v)} a year`);
  return (
    <View>
      <PortfolioPills options={[['equity', 'Equity Funds'], ['all', 'All Funds']]} value={which} onChange={setWhich} />
      {!r ? (
        <Note>Nothing to compare yet.</Note>
      ) : (
        <View className="mt-2">
          <Text className={`font-mono-bold text-2xl ${gainClass(r.difference)}`}>{signed(r.difference)}</Text>
          <Text className="font-body text-xs text-muted-text mb-1">
            {r.difference >= 0 ? 'Your funds are ahead of the index' : 'The index would be ahead of your funds'}
          </Text>
          <Line label="Your Funds" sub={`${signed(r.mine.gain)} gain`} value={money(r.mine.value)} valueSub={rate(r.mine.xirr)} />
          <Line label="Same Money in the Index" sub={`${signed(r.index.gain)} gain`} value={money(r.index.value)} valueSub={rate(r.index.xirr)} />
          <Note>
            {money(r.bought)} put in and {money(r.sold)} taken out of {r.funds} funds since {formatShortDate(r.since)} {r.since.slice(0, 4)}, repeated on the same days in {benchmark.name}. Taxes and exit loads are not counted.
            {r.early ? ' Money from before the index fund began is put in at its first price.' : ''}
          </Note>
          {r.missing.length ? <Note tone="text-mustard">Left out, as there is no history: {r.missing.join(', ')}.</Note> : null}
        </View>
      )}
    </View>
  );
}

export default function PortfolioIndexCompare({ collapsible = false, ...props }) {
  return (
    <FoldCard title="Same Money in the Index" subtitle="Your funds against simply buying the index" collapsible={collapsible}>
      <Compare {...props} />
    </FoldCard>
  );
}
