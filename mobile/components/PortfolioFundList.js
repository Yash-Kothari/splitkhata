import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, TextInput } from 'react-native';
import Card from './Card';
import PortfolioPills from './PortfolioPills';
import { getJSON, setJSON } from '../lib/deviceStore';
import { formatShortDate, ownersOf, isStock, otherFundsLabel } from '../lib/portfolio';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { indexFor } from '../lib/fairBenchmark';
import { assetOf, isRegularPlan } from '../lib/portfolioInsights';
import { arrowOf, gainClass, signedPct } from './PortfolioSummary';

// A fund this many points or more behind the index over a year is tagged; closer than that is within an index fund's own drag.
const BEHIND_POINTS = 1;

// Holdings under this share of the portfolio are folded into one line, when there are at least two in a group.
const SMALL_SHARE = 1;
const SORT_KEY = 'portfolio_fund_sort';
const SORTS = [
  ['value', 'Value'],
  ['day', 'Today'],
  ['return', 'Return'],
  ['xirr', 'XIRR'],
];
const FILTERS = [
  ['all', 'All'],
  ['regular', 'Regular'],
  ['behind', 'Behind 1Y'],
  ['equity', 'Equity'],
  ['debt', 'Debt'],
];
const SORT_BY = { value: (r) => r.value, day: (r) => r.dayPct ?? r.day ?? 0, return: (r) => r.pnlPct ?? 0 };

const num = (n, d = 3) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: d });

const FundRow = memo(function FundRow({ r, annual = null, drawdown = null, behind = null, estimateNoted = false, onSale = null }) {
  const { money, signed, units } = usePortfolioPrivacy();
  const [open, setOpen] = useState(false);
  const stock = isStock(r);
  // The row and its details sit side by side, not one inside the other: a button cannot hold another button on the web.
  return (
    <View className="border-b border-ink/10">
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={`${r.name}, ${money(r.value)}`}
        className="py-2.5"
      >
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 min-w-0">
            <Text className="font-body-semibold text-sm text-ink" numberOfLines={2}>{open ? r.name : r.short || r.name}</Text>
            <View className="flex-row items-center gap-1.5 mt-0.5 flex-wrap">
              <Text className="font-body text-2xs text-muted-text">
                {stock ? `${r.sector || 'Stock'} · Price ${formatShortDate(r.navDate)}` : `${r.amc} · NAV ${formatShortDate(r.navDate)}`} · {r.share.toFixed(1)}%
              </Text>
              {stock ? (
                <View className="px-1.5 py-0.5 rounded bg-mustard/20">
                  <Text className="font-mono text-2xs text-mustard">price at import</Text>
                </View>
              ) : isRegularPlan(r) ? (
                <View className="px-1.5 py-0.5 rounded bg-mustard/20">
                  <Text className="font-mono text-2xs text-mustard">Regular</Text>
                </View>
              ) : null}
              {behind != null ? (
                <View className="px-1.5 py-0.5 rounded bg-stamp-red/15">
                  <Text className="font-mono text-2xs text-stamp-red">{behind.gap.toFixed(1)} pts behind {behind.index} · 1Y</Text>
                </View>
              ) : null}
              {r.estimated && !(estimateNoted && !stock) ? (
                <View className="px-1.5 py-0.5 rounded bg-mustard/20">
                  <Text className="font-mono text-2xs text-mustard">{stock ? 'incl. trades' : 'units est.'}</Text>
                </View>
              ) : null}
            </View>
          </View>
          <View className="flex-row items-start gap-2 shrink-0">
            <View className="items-end">
              <Text className="font-mono-bold text-sm text-ink">{money(r.value)}</Text>
              {stock ? null : (
                <Text className={`font-mono text-2xs ${gainClass(r.day)}`}>
                  {arrowOf(r.day)}
                  {signed(r.day)} today
                </Text>
              )}
              <Text className={`font-mono text-2xs ${gainClass(r.pnl)}`}>
                {signed(r.pnl)} ({signedPct(r.pnlPct)})
                {annual?.xirr != null ? ` · ${signedPct(annual.xirr)}/yr` : ''}
              </Text>
            </View>
            <Text className="font-mono text-xs text-muted-text pt-0.5">{open ? '⌄' : '›'}</Text>
          </View>
        </View>
      </Pressable>
      {open ? (
        <View className="mb-2.5 rounded-xl border border-ink/10 bg-paper px-3.5 py-2.5">
          {[
            [stock ? 'Shares' : 'Units', units(num(r.units))],
            ['Average Cost', money(r.avgCost)],
            [stock ? 'Price' : 'Latest NAV', stock ? `₹${Number(r.nav).toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : `₹${r.nav}`],
            ['Share of Portfolio', `${r.share.toFixed(1)}%`],
            ...(annual?.xirr != null ? [['Annual Return (XIRR)', signedPct(annual.xirr)]] : []),
            ...(drawdown ? [['Below Highest NAV', drawdown.pct > -0.05 ? 'At its high' : `${Math.abs(drawdown.pct).toFixed(1)}% since ${formatShortDate(drawdown.peakDate)}`]] : []),
            [stock ? 'Shares From' : 'Units From', `${formatShortDate(r.snapshotDate)} ${stock ? 'import' : 'snapshot'}${r.estimated ? (stock ? ' + recorded trades' : ` + ${r.sipDays} SIP days`) : ''}`],
          ].map(([k, v]) => (
            <View key={k} className="flex-row justify-between gap-3 py-0.5">
              <Text className="font-body text-xs text-muted-text">{k}</Text>
              <Text className="font-mono text-xs text-ink">{v}</Text>
            </View>
          ))}
          {onSale ? (
            <Pressable onPress={() => onSale(r.key)} accessibilityRole="button" className="self-start mt-2 min-h-9 px-3.5 rounded-lg border border-ink/15 bg-paper-card items-center justify-center">
              <Text className="font-body-semibold text-xs text-ink">Preview a Sale</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

function Group({ title, rows, total, sort, returns, drawdowns, behindOf, canSell, onSale, unfiltered }) {
  const { money } = usePortfolioPrivacy();
  const [showSmall, setShowSmall] = useState(false);
  if (rows.length === 0) return null;
  const xirrOf = (r) => returns?.find((x) => x.key === r.key)?.xirr ?? -Infinity;
  const by = sort === 'xirr' ? xirrOf : SORT_BY[sort] || SORT_BY.value;
  const ordered = [...rows].sort((a, b) => by(b) - by(a));
  const small = unfiltered ? ordered.filter((r) => r.share < SMALL_SHARE) : [];
  const folded = small.length > 1;
  const listed = folded ? ordered.filter((r) => r.share >= SMALL_SHARE) : ordered;
  // One line for the group instead of the same tag on nearly every fund in it.
  const funds = rows.filter((r) => !isStock(r));
  const estimated = funds.filter((r) => r.estimated).length;
  const noted = estimated > 1;
  const row = (r) => (
    <FundRow
      key={r.key}
      r={r}
      annual={returns?.find((x) => x.key === r.key)}
      drawdown={drawdowns?.[r.key]}
      behind={behindOf(r)}
      estimateNoted={noted}
      onSale={canSell?.(r) ? onSale : null}
    />
  );
  return (
    <View className="mb-2">
      <View className="flex-row items-center justify-between gap-3 mb-1">
        <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text">{title}</Text>
        <Text className="font-mono-bold text-xs text-ink">{money(total.value)}</Text>
      </View>
      {noted ? (
        <Text className="font-body text-2xs text-mustard">
          Units are estimated for {estimated === funds.length ? 'these funds' : `${estimated} of these ${funds.length} funds`} since the last import. Tap a fund to see.
        </Text>
      ) : null}
      {listed.map(row)}
      {folded ? (
        <>
          <Pressable onPress={() => setShowSmall((v) => !v)} accessibilityRole="button" className="flex-row items-center justify-between gap-3 py-2.5 border-b border-ink/10">
            <Text className="font-body-semibold text-sm text-muted-text flex-1">
              {small.length} Small Holdings {showSmall ? '▲' : '▼'}
            </Text>
            <Text className="font-mono-bold text-sm text-ink">{money(small.reduce((a, r) => a + r.value, 0))}</Text>
          </Pressable>
          {showSmall ? small.map(row) : null}
        </>
      ) : null}
    </View>
  );
}

// Passbook-style rows, largest first, grouped by where the units are held (and, when more than one person is in view, whose they
// are). Tap a row for units and average cost.
export default function PortfolioFundList({ portfolio, view = null, returns = [], drawdowns = {}, benchmarkTable = null, fundInfo = null, onTrade, ledgers = {}, onSale = null }) {
  const { rows } = portfolio;
  const [sort, setSort] = useState('value');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const sortPickedRef = useRef(false);
  useEffect(() => {
    let live = true;
    getJSON(SORT_KEY, 'value').then((stored) => live && !sortPickedRef.current && setSort(stored));
    return () => {
      live = false;
    };
  }, []);
  const changeSort = (next) => {
    sortPickedRef.current = true;
    setSort(next);
    setJSON(SORT_KEY, next);
  };
  const canSell = (r) => Boolean(onSale && ledgers[r.key]);
  // Each Indian equity fund is measured against its own category's index; others are not compared.
  const gaps = useMemo(() => new Map((benchmarkTable?.table || []).map((t) => [t.schemeCode, t])), [benchmarkTable]);
  const behindOf = (r) => {
    const row = gaps.get(String(r.schemeCode));
    const gap = row?.vs['1Y'];
    return indexFor(r, fundInfo) !== false && gap != null && gap <= -BEHIND_POINTS ? { gap: -gap, index: row.index } : null;
  };
  const normalizedQuery = query.trim().toLowerCase();
  const filteredRows = rows.filter((r) => {
    if (normalizedQuery && !`${r.name || ''} ${r.short || ''} ${r.amc || ''} ${r.sector || ''}`.toLowerCase().includes(normalizedQuery)) return false;
    if (filter === 'regular') return !isStock(r) && isRegularPlan(r);
    if (filter === 'behind') return behindOf(r) != null;
    if (filter === 'equity') {
      const cls = assetOf(r, fundInfo);
      return cls === 'equity' || cls === 'international';
    }
    if (filter === 'debt') return assetOf(r, fundInfo) === 'debt';
    return true;
  });
  const unfiltered = filter === 'all' && !normalizedQuery;
  const people = ownersOf(unfiltered ? rows : filteredRows);
  const multi = ownersOf(rows).length > 1;
  const sum = (list) => ({ value: list.reduce((a, r) => a + r.value, 0) });
  return (
    <Card className="p-4 mb-4">
      <View className="flex-row items-start justify-between gap-2 mb-2">
        <View className="flex-1">
          <Text className="font-display text-lg text-ink">{view ? `${view}'s Funds` : multi ? 'All Funds' : 'Your Funds'}</Text>
          <Text className="font-body text-xs text-muted-text">Tap a fund for units, cost and how far it is off its high</Text>
        </View>
        <Pressable onPress={onTrade} accessibilityRole="button" className="min-h-8 px-3 rounded-lg border border-ink/15 bg-paper items-center justify-center">
          <Text className="font-body-semibold text-xs text-ink">＋ Record a Trade</Text>
        </Pressable>
      </View>
      <View className="flex-row items-center gap-2 mb-2.5">
        <TextInput
          nativeID="portfolio-fund-search"
          value={query}
          onChangeText={setQuery}
          placeholder="Search funds, AMC or sector..."
          aria-label="Search funds"
          className="flex-1 font-body text-sm text-ink border border-ink/15 rounded-xl px-3 py-2 bg-paper"
          style={{ minWidth: 0 }}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear search" className="min-h-9 px-2.5 rounded-xl border border-ink/15 bg-paper items-center justify-center">
            <Text className="font-body-semibold text-xs text-muted-text">✕</Text>
          </Pressable>
        ) : null}
      </View>
      <View className="mb-2">
        <PortfolioPills options={FILTERS} value={filter} onChange={setFilter} />
      </View>
      <View className="mb-3">
        <PortfolioPills options={SORTS} value={sort} onChange={changeSort} />
      </View>
      {filteredRows.length === 0 ? (
        <View className="py-6 items-center">
          <Text className="font-body text-sm text-muted-text mb-2">No funds match your filter.</Text>
          <Pressable
            onPress={() => { setQuery(''); setFilter('all'); }}
            accessibilityRole="button"
            className="min-h-9 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center"
          >
            <Text className="font-body-semibold text-xs text-ink">Clear Filters</Text>
          </Pressable>
        </View>
      ) : (
        people.flatMap((who) =>
          [
            ['zerodha', false, 'Zerodha'],
            ['other', false, otherFundsLabel([who])],
            ['zerodha', true, 'Stocks · Zerodha'],
            ['other', true, 'Stocks · Other'],
          ].map(([group, stocks, label]) => {
            const list = filteredRows.filter((r) => r.owner === who && r.group === group && isStock(r) === stocks);
            return <Group key={`${who}|${group}|${stocks}`} title={multi ? `${who} · ${label}` : label} rows={list} total={sum(list)} sort={sort} returns={returns} drawdowns={drawdowns} behindOf={behindOf} canSell={canSell} onSale={onSale} unfiltered={unfiltered} />;
          }),
        )
      )}
    </Card>
  );
}
