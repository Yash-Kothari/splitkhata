import { useState } from 'react';
import { View, Text, ActivityIndicator, Pressable } from 'react-native';
import { FoldCard, Line, Note, HISTORY_NEEDED } from './PortfolioRows';
import PortfolioPills from './PortfolioPills';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import useIndexSeries from '../lib/useIndexSeries';
import { formatShortDate } from '../lib/portfolio';
import { compareWithIndex } from '../lib/indexCompare';
import { todayISO } from '../lib/utils';
import { gainClass, signedPct } from './PortfolioSummary';

function Compare({ funds, ledgers, rows, benchmark }) {
  const { money, signed } = usePortfolioPrivacy();
  const [which, setWhich] = useState('equity');
  const equityOnly = which === 'equity';
  const today = todayISO();
  const { first, series, retry } = useIndexSeries({ funds, ledgers, rows, benchmark });

  if (!benchmark?.schemeCode) return <Note>No benchmark fund is set in your fund list.</Note>;
  if (!first) return <Note>{HISTORY_NEEDED}</Note>;
  if (series === undefined) {
    return (
      <View className="flex-row items-center gap-2 py-4">
        <ActivityIndicator />
        <Text className="font-body text-xs text-muted-text">Fetching index prices…</Text>
      </View>
    );
  }
  if (!series?.length) {
    return (
      <View>
        <Note tone="text-mustard">The index prices could not be fetched.</Note>
        <Pressable onPress={retry} accessibilityRole="button" className="self-start mt-2 min-h-10 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center">
          <Text className="font-body-semibold text-xs text-ink">Try Again</Text>
        </Pressable>
      </View>
    );
  }
  const r = compareWithIndex({ funds, ledgers, rows, series, today, equityOnly });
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
