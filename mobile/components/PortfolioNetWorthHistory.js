import { useEffect, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import LineChart, { useChartColors } from './PortfolioLineChart';
import { Line, Note, Heading } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { savePortfolioNetWorthMonth } from '../lib/firebase';
import { reportError } from '../lib/errorReporting';
import { monthRecord, monthlyNetWorth, worthByType, WORTH_TYPES } from '../lib/netWorth';
import { CATEGORY_COLORS } from '../lib/utils';
import { MONTH_NAMES } from '../lib/portfolioPeriod';
import { gainClass } from './PortfolioSummary';
import { barAt, usePartPick } from './ChartPointer';

const monthName = (m) => `${MONTH_NAMES[Number(m.slice(5, 7)) - 1].slice(0, 3)} ${m.slice(0, 4)}`;

// Saves this month's figure when there is a complete one (`totals`, or null while prices are still loading). Called by
// the card itself, so it happens with the card folded too.
export function useSaveMonth({ doc, totals, parts = null, today }) {
  const record = totals ? monthRecord({ months: doc?.months, totals, parts, today }) : null;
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
      <ByType months={doc?.months} owners={owners} />
      <Note>
        {n > 1 ? 'Each month keeps the last figure seen in it. ' : 'The first month is saved; the chart appears from the second. '}
        Open this tab at least once a month, as a month you miss is not filled in later.
      </Note>
      {skipped ? <Note>{skipped === 1 ? '1 month is' : `${skipped} months are`} left out, as not everyone has a figure for {skipped === 1 ? 'it' : 'them'}.</Note> : null}
    </View>
  );
}

// Each month's make-up as one bar: what is owned stacked by type, with loans stated beside it.
function ByType({ months, owners }) {
  const { money } = usePortfolioPrivacy();
  const list = worthByType({ months, owners }).slice(-6).reverse();
  if (!list.length) return null;
  const owned = (m) => WORTH_TYPES.filter(([k]) => k !== 'loan').reduce((a, [k]) => a + Math.max(0, m.parts[k] || 0), 0);
  const widest = Math.max(...list.map(owned)) || 1;
  const used = WORTH_TYPES.filter(([k]) => k !== 'loan' && list.some((m) => m.parts[k] > 0));
  const colour = (k) => CATEGORY_COLORS[WORTH_TYPES.findIndex(([t]) => t === k) % CATEGORY_COLORS.length];
  return (
    <View>
      <Heading>By Type</Heading>
      <View className="flex-row flex-wrap" style={{ gap: 10 }}>
        {used.map(([k, label]) => (
          <View key={k} className="flex-row items-center gap-1">
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: colour(k) }} />
            <Text className="font-body text-2xs text-muted-text">{label}</Text>
          </View>
        ))}
      </View>
      {list.map((m) => (
        <TypeMonth key={m.month} m={m} used={used} colour={colour} total={owned(m)} widest={widest} money={money} />
      ))}
    </View>
  );
}

// One month's bar. Pointing at or sliding along it names that type and its figure where the month's total was.
function TypeMonth({ m, used, colour, total, widest, money }) {
  const values = used.map(([k]) => Math.max(0, m.parts[k] || 0));
  const { shown, handlers } = usePartPick(used.map(([k]) => k), values, barAt);
  const at = used.findIndex(([k]) => k === shown);
  return (
    <View className="py-1.5 border-b border-ink/10">
      <View className="flex-row justify-between gap-3">
        <Text className="font-body text-xs text-ink">{monthName(m.month)}</Text>
        {at >= 0 ? (
          <Text className="font-mono text-2xs text-ink">
            {used[at][1]}: {money(values[at])} ({Math.round((values[at] / (total || 1)) * 100)}%)
          </Text>
        ) : (
          <Text className="font-mono text-2xs text-muted-text">
            {money(total)} owned{m.parts.loan ? ` · ${money(-m.parts.loan)} loans` : ''}
          </Text>
        )}
      </View>
      <View {...handlers} className="py-1" style={{ width: `${(total / widest) * 100}%`, touchAction: 'pan-y', userSelect: 'none', cursor: 'pointer' }}>
        <View className="flex-row h-3 rounded-full overflow-hidden">
          {used.map(([k], i) => (
            <View key={k} style={{ width: `${(values[i] / (total || 1)) * 100}%`, backgroundColor: colour(k), opacity: shown == null || shown === k ? 1 : 0.35 }} />
          ))}
        </View>
      </View>
    </View>
  );
}
