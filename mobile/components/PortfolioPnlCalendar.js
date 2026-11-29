import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { FoldCard, Line, Note, HISTORY_NEEDED } from './PortfolioRows';
import PortfolioPeriod, { PeriodStatus } from './PortfolioPeriod';
import usePeriodHistory from '../lib/usePeriodHistory';
import { daysIn, periodName } from '../lib/portfolioPeriod';
import { calendarWeeks, dayStats, shortAmount } from '../lib/pnlCalendar';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate } from '../lib/portfolio';
import { todayISO } from '../lib/utils';
import { gainClass } from './PortfolioSummary';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function Calendar({ funds, ledgers, navByCode, since }) {
  const { signed, hidden } = usePortfolioPrivacy();
  const [period, setPeriod] = useState(() => ({ year: Number(todayISO().slice(0, 4)), month: Number(todayISO().slice(5, 7)) }));
  const [picked, setPicked] = useState(null);
  const past = usePeriodHistory(since ? period : null, { funds, ledgers, navByCode });
  if (!since) return <Note>{HISTORY_NEEDED}</Note>;
  const days = past.history ? daysIn(past.history, past.from) : { dates: [], day: [] };
  const byDate = Object.fromEntries(days.dates.map((d, i) => [d, days.day[i]]));
  const stats = dayStats(byDate);
  return (
    <View>
      <PortfolioPeriod period={period} onChange={(p) => { setPeriod(p); setPicked(null); }} since={since} pickOnly />
      <PeriodStatus result={past} />
      {past.loading ? null : (
        <View>
          <View className="flex-row">
            {WEEKDAYS.map((d, i) => (
              <Text key={i} className="flex-1 text-center font-body-semibold text-2xs text-muted-text">{d}</Text>
            ))}
          </View>
          {calendarWeeks(period).map((week, w) => (
            <View key={w} className="flex-row">
              {week.map((date, i) => {
                const gain = date ? byDate[date] : undefined;
                const tint = gain == null || Math.abs(gain) < 0.5 ? 'bg-paper' : gain > 0 ? 'bg-ledger-green/15' : 'bg-stamp-red/15';
                return (
                  <View key={date || i} className="flex-1 p-0.5">
                    {date ? (
                      <Pressable
                        onPress={() => setPicked(date)}
                        disabled={gain == null}
                        accessibilityRole="button"
                        accessibilityLabel={`${formatShortDate(date)}${gain == null ? '' : `: ${signed(gain)}`}`}
                        className={`h-11 rounded-md items-center justify-center border ${picked === date ? 'border-ink' : 'border-ink/10'} ${tint}`}
                      >
                        <Text className="font-body text-2xs text-muted-text">{Number(date.slice(8))}</Text>
                        {gain != null && !hidden ? <Text className={`font-mono text-[9px] ${gainClass(gain)}`} numberOfLines={1}>{shortAmount(gain)}</Text> : null}
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
          {picked && byDate[picked] != null ? <Line strong label={formatShortDate(picked)} value={signed(byDate[picked])} tone={gainClass(byDate[picked])} /> : null}
          {stats ? (
            <View className="mt-1">
              <Line label={periodName(period)} sub={`${stats.up} up, ${stats.down} down`} value={signed(stats.total)} tone={gainClass(stats.total)} />
              <Line label="Best Day" sub={formatShortDate(stats.best[0])} value={signed(stats.best[1])} tone={gainClass(stats.best[1])} />
              <Line label="Worst Day" sub={formatShortDate(stats.worst[0])} value={signed(stats.worst[1])} tone={gainClass(stats.worst[1])} />
            </View>
          ) : (
            <Note>No trading days to show for this month.</Note>
          )}
        </View>
      )}
    </View>
  );
}

export default function PortfolioPnlCalendar({ collapsible = false, ...props }) {
  return (
    <FoldCard title="P&L Calendar" subtitle="A month of up and down days" collapsible={collapsible}>
      <Calendar {...props} />
    </FoldCard>
  );
}
