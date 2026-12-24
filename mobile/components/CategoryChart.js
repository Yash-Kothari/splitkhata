import { useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Card from './Card';
import PickerField from './PickerField';
import { usePeople } from '../lib/PeopleContext';
import SpendDrilldownModal from './SpendDrilldownModal';
import { RingPointer, ringAt, usePartPick } from './ChartPointer';
import { MAX_DONUT_SIZE, MIN_DONUT_SIZE, OUTER_R_RATIO, INNER_R_RATIO, PAD_DEG, donutSlicePath } from './donut';
import {
  getCategoryMoMComparison,
  getCategoryEntries,
  formatMonthLabel,
  formatCurrency,
  computeBudgetStatus,
  CATEGORY_COLORS,
  DEFAULT_CATEGORIES as CATEGORIES,
} from '../lib/utils';

// RN port of web's CategoryChart.jsx. recharts' PieChart has no RN
// equivalent, so the donut is hand-drawn on react-native-svg (annular
// sectors via SVG arc paths). Pointing at or sliding round the ring shows
// that category in the middle; tapping a legend row opens the drill-down.
export default function CategoryChart({ entries, selectedMonth, onMonthChange, availableMonths, ledger, budgets = {}, collapsible = false, shareOf = null }) {
  const { label } = usePeople();
  // The passbook's "All Months" choice is shared with this chart: treat it as
  // no month filter. It used to be passed through as the month 'all', which
  // matched nothing - an empty donut captioned "Invalid Date".
  const monthKey = selectedMonth === 'all' ? null : selectedMonth;
  const monthLabel = monthKey ? formatMonthLabel(monthKey) : 'all months';
  const isTravel = ledger === 'travel';
  const data = useMemo(
    () => getCategoryMoMComparison(entries, isTravel ? null : monthKey, ledger).sort((a, b) => b.amount - a.amount),
    [entries, selectedMonth, ledger, isTravel],
  );
  const total = useMemo(() => data.reduce((sum, d) => sum + d.amount, 0), [data]);
  // Money received can leave a category net negative; a donut can only draw what was spent, so the
  // slices and percentages use the positive categories while the centre and legend show the net.
  const spentTotal = useMemo(() => data.reduce((sum, d) => sum + Math.max(d.amount, 0), 0), [data]);
  const currency = 'INR';
  const totalLabel = formatCurrency(total, currency);
  // A trip with guests: `entries` are already cut down to these people's shares.
  const shareLabel = shareOf ? `${shareOf.map(label).join(' + ')}'s share` : '';

  // On a phone the chart sits between Add Entry and the passbook, folded to a
  // one-line summary so it doesn't push the entries down a full screen.
  const [openState, setOpenState] = useState(false);
  const isOpen = !collapsible || openState;
  const topSummary = data
    .slice(0, 2)
    .filter((d) => d.amount > 0)
    .map((d) => `${d.category} ${spentTotal > 0 ? Math.round((d.amount / spentTotal) * 100) : 0}%`)
    .join(', ');

  const [cardWidth, setCardWidth] = useState(0);
  const donutSize = cardWidth > 0 ? Math.max(MIN_DONUT_SIZE, Math.min(cardWidth - 32, MAX_DONUT_SIZE)) : MIN_DONUT_SIZE;
  const outerR = donutSize * OUTER_R_RATIO;
  const innerR = donutSize * INNER_R_RATIO;
  const center = donutSize / 2;

  const [selectedCategory, setSelectedCategory] = useState(null);
  const drilldownEntries = useMemo(
    () => (selectedCategory ? getCategoryEntries(entries, isTravel ? null : monthKey, ledger, selectedCategory) : []),
    [entries, isTravel, selectedMonth, ledger, selectedCategory],
  );
  const budgetStatus = useMemo(() => {
    if (!selectedCategory || !budgets?.[selectedCategory]) return null;
    const [status] = computeBudgetStatus(data, { [selectedCategory]: budgets[selectedCategory] });
    return status || null;
  }, [selectedCategory, budgets, data]);

  // react-native-svg can't take a press on an SVG shape on the web, so the legend rows below open the drill-down,
  // and the ring is pointed at through a layer over it (ChartPointer.js).
  const drawn = data.filter((d) => d.amount > 0);
  const { shown, handlers } = usePartPick(drawn.map((d) => d.category), drawn.map((d) => d.amount), ringAt);
  const shownEntry = drawn.find((d) => d.category === shown);
  const centreLabel = shownEntry ? formatCurrency(shownEntry.amount, currency) : totalLabel;

  let cursor = 0;
  const spentTotalCount = data.filter((d) => d.amount > 0).length;
  const slices = data.filter((d) => d.amount > 0).map((entry) => {
    const rawAngle = spentTotal > 0 ? (entry.amount / spentTotal) * 360 : 0;
    const startAngle = cursor;
    const endAngle = cursor + rawAngle;
    cursor = endAngle;
    const gap = spentTotalCount > 1 ? PAD_DEG / 2 : 0;
    const inset = Math.min(gap, rawAngle / 2);
    return { entry, startAngle: startAngle + inset, endAngle: endAngle - inset };
  });

  return (
    <Card className="p-4 mb-4" onLayout={(e) => setCardWidth(e.nativeEvent.layout.width)}>
      <Pressable
        disabled={!collapsible}
        onPress={() => setOpenState((v) => !v)}
        className={`flex-row items-center justify-between gap-2 ${isOpen ? 'mb-3' : ''}`}
      >
        <View className="flex-1">
          <Text className="font-display text-lg text-ink">Category Breakdown</Text>
          <Text className="font-body text-xs text-muted-text" numberOfLines={1}>
            {isOpen || data.length === 0
              ? isTravel
                ? shareLabel
                  ? `${shareLabel} · guests left out`
                  : 'Spend by category'
                : 'Monthly spend & MoM comparison'
              : `${shareLabel ? 'Our share ' : ''}${totalLabel}${topSummary ? ` · ${topSummary}` : ''}`}
          </Text>
        </View>
        {collapsible && (
          <View className="px-2.5 py-1 rounded-md bg-paper border border-ink/10">
            <Text className="font-body-semibold text-xs text-muted-text">{isOpen ? 'Collapse' : 'Expand'}</Text>
          </View>
        )}
        {!isTravel && isOpen && (
          <View style={{ width: 150 }}>
            <PickerField
              value={selectedMonth}
              options={[{ value: 'all', label: 'All Months' }, ...availableMonths.map((m) => ({ value: m, label: formatMonthLabel(m) }))]}
              onChange={onMonthChange}
              label="Month"
            />
          </View>
        )}
      </Pressable>

      {!isOpen ? null : data.length === 0 ? (
        <View className="border-2 border-dashed border-ink/20 rounded-xl py-10 items-center justify-center bg-paper/50">
          <Text className="font-body text-sm text-muted-text text-center px-4">
            {isTravel ? 'No expenses recorded yet.' : `No expenses recorded in ${monthLabel}.`}
          </Text>
        </View>
      ) : (
        <>
          <View className="items-center justify-center" style={{ height: donutSize }}>
            <View style={{ width: donutSize, height: donutSize }}>
            <Svg width={donutSize} height={donutSize}>
              {slices.map(({ entry, startAngle, endAngle }, index) => {
                const idx = CATEGORIES.indexOf(entry.category);
                const colorIndex = idx >= 0 ? idx : index;
                const color = CATEGORY_COLORS[colorIndex % CATEGORY_COLORS.length];
                return (
                  <Path
                    key={entry.category}
                    d={donutSlicePath(center, center, innerR, outerR, startAngle, endAngle)}
                    fill={color}
                    fillOpacity={shown == null || shown === entry.category ? 1 : 0.35}
                  />
                );
              })}
            </Svg>
              <RingPointer size={donutSize} innerR={innerR} outerR={outerR} handlers={handlers} />
            </View>
            <View className="absolute inset-0 items-center justify-center" style={{ pointerEvents: 'none' }}>
              <View className="items-center px-2" style={{ maxWidth: donutSize * 0.38 }}>
                <Text
                  className={`font-mono-bold text-ink text-center ${centreLabel.length > 12 ? 'text-xs' : centreLabel.length > 9 ? 'text-sm' : 'text-lg'}`}
                >
                  {centreLabel}
                </Text>
                <Text className="font-body-medium text-2xs text-muted-text uppercase tracking-wider text-center" numberOfLines={1}>
                  {shownEntry ? shownEntry.category : 'Total'}
                </Text>
                {shownEntry && spentTotal > 0 ? (
                  <Text className="font-mono text-2xs text-muted-text">{Math.round((shownEntry.amount / spentTotal) * 100)}%</Text>
                ) : null}
              </View>
            </View>
          </View>

          <View className="mt-4 pt-3 border-t border-ink/10">
            <View className="flex-row items-center justify-between mb-2 px-1">
              <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text">Category</Text>
              <View className="flex-row items-center gap-3">
                <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text">Amount</Text>
                {!isTravel && <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text" style={{ minWidth: 56, textAlign: 'right' }}>MoM %</Text>}
              </View>
            </View>

            {data.map((entry, index) => {
              const idx = CATEGORIES.indexOf(entry.category);
              const colorIndex = idx >= 0 ? idx : index;
              const color = CATEGORY_COLORS[colorIndex % CATEGORY_COLORS.length];
              const isIncreased = entry.pctChange > 0;
              const isDecreased = entry.pctChange < 0;
              return (
                <Pressable
                  key={entry.category}
                  onPress={() => setSelectedCategory(entry.category)}
                  className={`flex-row items-center justify-between py-2 px-1.5 rounded-lg ${shown === entry.category ? 'bg-ink/5' : ''}`}
                >
                  <View className="flex-row items-center gap-2 flex-1 min-w-0 pr-2">
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
                    <Text className="font-body-semibold text-sm text-ink flex-1" numberOfLines={1}>{entry.category}</Text>
                  </View>
                  <View className="flex-row items-center gap-2 shrink-0">
                    <Text className="font-mono-bold text-sm text-ink">{formatCurrency(entry.amount, currency)}</Text>
                    {!isTravel && (
                      <View style={{ minWidth: 56, alignItems: 'flex-end' }}>
                        {entry.prevAmount > 0 ? (
                          <View className={`px-1.5 py-0.5 rounded ${isIncreased ? 'bg-stamp-red/15' : isDecreased ? 'bg-ledger-green/15' : 'bg-ink/5'}`}>
                            <Text className={`font-mono text-2xs ${isIncreased ? 'text-stamp-red' : isDecreased ? 'text-ledger-green' : 'text-muted-text'}`}>
                              {isIncreased ? '▲ +' : isDecreased ? '▼ ' : ''}{entry.pctChange}%
                            </Text>
                          </View>
                        ) : entry.isNew ? (
                          <View className="px-1.5 py-0.5 rounded bg-mustard/15">
                            <Text className="font-body-semibold text-2xs text-mustard">New</Text>
                          </View>
                        ) : (
                          <Text className="font-mono text-2xs text-muted-text">-</Text>
                        )}
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {selectedCategory && (
        <SpendDrilldownModal
          title={selectedCategory}
          period={isTravel ? 'Whole trip' : selectedMonth === 'all' ? 'All months' : formatMonthLabel(selectedMonth)}
          entries={drilldownEntries}
          currency={currency}
          detail={(e) => `${e.date} · Paid by ${label(e.payer)}${e.fullAmount != null ? ` · of ${formatCurrency(e.fullAmount, currency)}` : ''}`}
          budgetStatus={budgetStatus}
          emptyText="No expenses found for this category."
          onClose={() => setSelectedCategory(null)}
        />
      )}
    </Card>
  );
}
