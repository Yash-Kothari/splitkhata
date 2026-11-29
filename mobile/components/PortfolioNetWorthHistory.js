import { useEffect, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import LineChart, { useChartColors } from './PortfolioLineChart';
import { Line, Note, Heading } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { savePortfolioNetWorthMonth } from '../lib/firebase';
import { reportError } from '../lib/errorReporting';
import { monthRecord, monthlyNetWorth } from '../lib/netWorth';
import { MONTH_NAMES } from '../lib/portfolioPeriod';
import { gainClass } from './PortfolioSummary';

const monthName = (m) => `${MONTH_NAMES[Number(m.slice(5, 7)) - 1].slice(0, 3)} ${m.slice(0, 4)}`;

// Saves this month's figure when there is a complete one (`totals`, or null while prices are still loading). Called by
// the card itself, so it happens with the card folded too.
export function useSaveMonth({ doc, totals, today }) {
  const record = totals ? monthRecord({ months: doc?.months, totals, today }) : null;
  const key = record ? JSON.stringify(record) : null;
  // The same figures are tried once, so a refused write cannot repeat itself.
  const tried = useRef(null);
  useEffect(() => {
    if (!key || tried.current === key) return;
    tried.current = key;
    const { month, values } = JSON.parse(key);
    savePortfolioNetWorthMonth(month, values).catch((err) => reportError(err, 'Net worth for the month did not save'));
  }, [key]);
}

// The months saved so far.
export default function PortfolioNetWorthHistory({ doc, owners, today }) {
  const { money, compact, signed } = usePortfolioPrivacy();
  const c = useChartColors();
  const [selected, setSelected] = useState(null);
  const { points, skipped } = monthlyNetWorth({ months: doc?.months, log: doc?.log, owners });
  if (!points.length) return null;
  const n = points.length;
  const sel = selected != null && selected < n ? selected : n - 1;
  const recent = points.map((p, i) => ({ ...p, change: i ? p.value - points[i - 1].value : null })).slice(-6).reverse();
  return (
    <View>
      <Heading>Month by Month</Heading>
      {n > 1 ? (
        <View className="mt-1 mb-1">
          <LineChart
            series={[{ key: 'worth', color: c.gain, width: 2, values: points.map((p) => p.value) }]}
            xLabels={[monthName(points[0].month), monthName(points[n - 1].month)]}
            formatY={compact}
            selected={sel}
            onSelect={setSelected}
            labelOf={(i) => `${monthName(points[i].month)}: ${money(points[i].value)}`}
          />
          <Text className="font-body text-xs text-ink mt-1">
            {monthName(points[sel].month)}: <Text className="font-mono-bold">{money(points[sel].value)}</Text>
          </Text>
        </View>
      ) : null}
      {recent.map((p) => (
        <Line
          key={p.month}
          label={monthName(p.month)}
          sub={p.month === today.slice(0, 7) ? 'So far' : null}
          value={money(p.value)}
          valueSub={p.change == null ? null : signed(p.change)}
          valueTone={p.change == null ? undefined : gainClass(p.change)}
        />
      ))}
      <Note>
        {n > 1 ? 'Each month keeps the last figure seen in it. ' : 'The first month is saved; the chart appears from the second. '}
        Open this tab at least once a month, as a month you miss is not filled in later.
      </Note>
      {skipped ? <Note>{skipped === 1 ? '1 month is' : `${skipped} months are`} left out, as not everyone has a figure for {skipped === 1 ? 'it' : 'them'}.</Note> : null}
    </View>
  );
}
