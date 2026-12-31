import { useState } from 'react';
import { View, Text } from 'react-native';
import { FoldCard, FundLines, Line, Note, Heading, HISTORY_NEEDED } from './PortfolioRows';
import PortfolioPills from './PortfolioPills';
import PortfolioPeriod, { PeriodStatus } from './PortfolioPeriod';
import usePeriodHistory from '../lib/usePeriodHistory';
import { periodName } from '../lib/portfolioPeriod';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate, isStock } from '../lib/portfolio';
import { todayISO } from '../lib/utils';
import { gainClass } from './PortfolioSummary';

function Movers({ rows, funds, ledgers, navByCode, since }) {
  const { signed } = usePortfolioPrivacy();
  const [mode, setMode] = useState('day');
  const [period, setPeriod] = useState(() => ({ year: Number(todayISO().slice(0, 4)), month: Number(todayISO().slice(5, 7)) }));
  const month = mode === 'month';
  const past = usePeriodHistory(month && since ? period : null, { funds, ledgers, navByCode });
  const latest = rows.reduce((d, r) => (!isStock(r) && r.navDate > d ? r.navDate : d), '');
  const list = month ? past.history?.byFund || [] : rows.filter((r) => !isStock(r)).map((r) => ({ key: r.key, short: r.short || r.name, group: r.group, gain: r.day }));
  const moved = list.filter((f) => Math.abs(f.gain) >= 0.5);
  const up = moved.filter((f) => f.gain > 0).sort((a, b) => b.gain - a.gain);
  const down = moved.filter((f) => f.gain < 0).sort((a, b) => a.gain - b.gain);
  const total = list.reduce((a, f) => a + f.gain, 0);
  const render = (f) => <Line key={f.key} label={f.short} value={signed(f.gain)} tone={gainClass(f.gain)} />;
  return (
    <View>
      <PortfolioPills options={[['day', 'Latest Day'], ['month', 'A Month']]} value={mode} onChange={setMode} />
      {month ? <PortfolioPeriod period={period} onChange={setPeriod} since={since} pickOnly /> : null}
      {month && since ? <PeriodStatus result={past} /> : null}
      {month && !since ? (
        <Note>{HISTORY_NEEDED}</Note>
      ) : month && past.loading ? null : (
        <View className="mt-2">
          <Text className={`font-mono-bold text-2xl ${gainClass(total)}`}>{signed(total)}</Text>
          <Text className="font-body text-xs text-muted-text">{month ? periodName(period) : latest ? `Each fund’s latest day, to ${formatShortDate(latest)}` : 'Latest day'}</Text>
          {up.length ? (
            <View>
              <Heading>Made the Most</Heading>
              <FundLines key={`up:${mode}:${period || 'latest'}`} items={up} first={5} render={render} />
            </View>
          ) : null}
          {down.length ? (
            <View>
              <Heading>Lost the Most</Heading>
              <FundLines key={`down:${mode}:${period || 'latest'}`} items={down} first={5} render={render} />
            </View>
          ) : null}
          {!moved.length ? <Note>Nothing moved.</Note> : null}
        </View>
      )}
    </View>
  );
}

export default function PortfolioMovers({ collapsible = false, ...props }) {
  return (
    <FoldCard title="What Moved It" subtitle="The funds behind a day’s or month’s profit or loss" collapsible={collapsible}>
      <Movers {...props} />
    </FoldCard>
  );
}
