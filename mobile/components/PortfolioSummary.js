import { View, Text, useWindowDimensions } from 'react-native';
import Card from './Card';
import { formatShortDate, otherFundsLabel } from '../lib/portfolio';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import useIndexSeries from '../lib/useIndexSeries';
import useAssetPrices from '../lib/useAssetPrices';
import { computeNetWorth } from '../lib/netWorth';
import { compareWithIndex } from '../lib/indexCompare';
import { todayISO } from '../lib/utils';

export const gainClass = (n) => (n > 0 ? 'text-ledger-green' : n < 0 ? 'text-stamp-red' : 'text-muted-text');
export const arrowOf = (n) => (n > 0 ? '▲ ' : n < 0 ? '▼ ' : '');
export const signedPct = (n) => `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;

function PnlChip({ pct }) {
  const box = pct > 0 ? 'bg-ledger-green/15' : pct < 0 ? 'bg-stamp-red/15' : 'bg-ink/5';
  return (
    <View className={`self-start px-1.5 py-0.5 rounded mt-1 ${box}`}>
      <Text className={`font-mono text-2xs ${gainClass(pct)}`}>
        {arrowOf(pct)}
        {signedPct(pct)}
      </Text>
    </View>
  );
}

// Two tiles share a row; only on a very narrow screen does each get its own, so a crore figure never wraps.
function Tile({ label, amount, pct, stacked }) {
  const { signed } = usePortfolioPrivacy();
  return (
    <View className="rounded-xl border border-ink/10 bg-paper px-3.5 py-2.5" style={{ flexGrow: 1, flexBasis: stacked ? '100%' : '47%' }}>
      <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text">{label}</Text>
      <Text className={`font-mono-bold text-base sm:text-lg ${gainClass(amount)}`} numberOfLines={1}>{signed(amount)}</Text>
      <PnlChip pct={pct} />
    </View>
  );
}

const yearly = (v) => `${signedPct(v)} a year`;

// The two yearly figures that say whether the total P&L is any good: the portfolio's own, and the equity funds against the
// same money put into the index on the same days. A line appears only once there is enough history to say it.
function YearlyFigures({ returns, funds, ledgers, rows, benchmark, partial, risk }) {
  const { series } = useIndexSeries({ funds, ledgers, rows, benchmark });
  const versus = series?.length ? compareWithIndex({ funds, ledgers, rows, series, today: todayISO(), equityOnly: true }) : null;
  const own = returns?.total?.xirr;
  const mine = versus?.mine?.xirr;
  const index = versus?.index?.xirr;
  const compared = mine != null && index != null;
  if (own == null && !compared) return null;
  return (
    <View className="mt-3 pt-3 border-t border-ink/10">
      {own != null ? (
        <View className="flex-row items-center justify-between gap-3 py-1">
          <View className="flex-1">
            <Text className="font-body text-sm text-ink">Annual Return (XIRR)</Text>
            {partial ? <Text className="font-body text-2xs text-muted-text">{partial}</Text> : null}
          </View>
          <Text className={`font-mono-bold text-sm ${gainClass(own)}`}>{yearly(own)}</Text>
        </View>
      ) : null}
      {compared ? (
        <View className="flex-row items-center justify-between gap-3 py-1">
          <View className="flex-1">
            <Text className="font-body text-sm text-ink">Equity Funds vs Index</Text>
            <Text className="font-body text-2xs text-muted-text">Same money, same days: index {yearly(index)}</Text>
          </View>
          <Text className={`font-mono-bold text-sm ${gainClass(mine - index)}`}>{yearly(mine)}</Text>
        </View>
      ) : null}
      {risk?.drawdown.pct < 0 ? (
        <View className="flex-row items-center justify-between gap-3 py-1">
          <View className="flex-1">
            <Text className="font-body text-sm text-ink">Worst Fall, Last Year</Text>
            <Text className="font-body text-2xs text-muted-text">From a high to a later low</Text>
          </View>
          <Text className="font-mono-bold text-sm text-stamp-red">{risk.drawdown.pct.toFixed(1)}%</Text>
        </View>
      ) : null}
    </View>
  );
}

// Headline numbers: what it is worth now, what you put in, and how it did overall and on the last trading day.
export default function PortfolioSummary({ portfolio, view = null, crypto = null, cryptoAll = [], netWorthDoc = null, today = null, returns = null, funds = [], ledgers = {}, benchmark = null, risk = null }) {
  const { total, byGroup, byKind, byOwner, navDate, rows } = portfolio;
  const hasStocks = byKind?.stocks?.count > 0;
  const people = Object.keys(byOwner || {});
  const { money } = usePortfolioPrivacy();
  const { width } = useWindowDimensions();
  const stacked = width < 340;
  const items = netWorthDoc?.items || [];
  const hasExtra = items.length > 0 || cryptoAll.length > 0;
  const prices = useAssetPrices({ gold: hasExtra && items.some((i) => i.kind === 'gold'), nps: hasExtra && items.some((i) => i.holdings?.length) });
  const netWorthTotal = hasExtra ? computeNetWorth({ items, rows, crypto: cryptoAll, owner: view, prices, today: today || todayISO() }).total : null;
  // A percentage for crypto only when it covers every coin listed, so one coin's gain never reads as the whole holding's.
  const cryptoPct = crypto && !crypto.unknownCost.length ? crypto.pnlPct : null;
  return (
    <Card className="p-4 mb-4">
      <View className="mb-3">
        <Text className="font-display text-lg text-ink">{view ? `${view}'s Portfolio` : 'Portfolio'}</Text>
        <Text className="font-body text-xs text-muted-text">
          NAVs as of {formatShortDate(navDate)} · {rows.length} {hasStocks ? 'holdings' : 'funds'}
        </Text>
      </View>

      <View className="rounded-xl bg-ledger-green/10 px-3.5 py-2.5 mb-2">
        <Text className="font-body-semibold text-2xs text-ledger-green uppercase tracking-wider">Current Value</Text>
        <Text className="font-mono-bold text-ledger-green text-2xl">{money(total.value)}</Text>
        <Text className="font-body text-2xs text-muted-text mt-0.5">
          Invested <Text className="font-mono-bold text-ink">{money(total.cost)}</Text>
          {netWorthTotal != null ? (
            <>
              {' · Net Worth '}
              <Text className="font-mono-bold text-ink">{money(netWorthTotal)}</Text>
            </>
          ) : null}
        </Text>
      </View>

      <View className="flex-row flex-wrap gap-2">
        <Tile label="Total P&L" amount={total.pnl} pct={total.pnlPct} stacked={stacked} />
        <Tile label="Day Change" amount={total.day} pct={total.dayPct} stacked={stacked} />
      </View>

      <YearlyFigures
        returns={returns}
        funds={funds}
        ledgers={ledgers}
        rows={rows}
        benchmark={benchmark}
        risk={risk}
        partial={[returns?.missing?.length ? 'Funds with history only' : null, hasStocks ? 'Shares not counted' : null].filter(Boolean).join(' · ')}
      />

      <View className="mt-3 pt-3 border-t border-ink/10">
        {people.length > 1
          ? people.map((who) => (
            <View key={who} className="flex-row items-center justify-between gap-2 py-1">
              <Text className="font-body-semibold text-sm text-ink flex-1" numberOfLines={1}>{who}</Text>
              <Text className="font-mono-bold text-sm text-ink shrink-0">{money(byOwner[who].value)}</Text>
              <Text className={`font-mono text-xs w-20 shrink-0 text-right ${gainClass(byOwner[who].pnlPct)}`}>{signedPct(byOwner[who].pnlPct)}</Text>
            </View>
            ))
          : null}
        {people.length > 1 ? <View className="border-t border-ink/10 my-1.5" /> : null}
        {(hasStocks
          ? [
              ['Mutual Funds', byKind.funds],
              ['Stocks', byKind.stocks],
            ]
          : [
              // Money held for different lengths of time cannot be compared by total return, so these show the yearly one.
              ['Zerodha', byGroup.zerodha, returns?.byGroup?.zerodha],
              [otherFundsLabel(portfolio.rows.filter((r) => r.group === 'other').map((r) => r.owner)), byGroup.other, returns?.byGroup?.other],
            ]
        )
          .filter(([, g]) => g.count > 0)
          .map(([label, g, annual]) => (
            <View key={label} className="flex-row items-center justify-between gap-2 py-1">
              <Text className="font-body text-sm text-ink flex-1" numberOfLines={1}>{label}</Text>
              <Text className="font-mono text-sm text-ink shrink-0">{money(g.value)}</Text>
              {annual != null ? (
                <Text className={`font-mono text-xs w-20 shrink-0 text-right ${gainClass(annual)}`}>{signedPct(annual)}/yr</Text>
              ) : (
                <Text className={`font-mono text-xs w-20 shrink-0 text-right ${gainClass(g.pnlPct)}`}>{signedPct(g.pnlPct)}</Text>
              )}
            </View>
          ))}
        {/* Crypto is shown on its own and left out of the total above; Net Worth is where everything is added together. */}
        {crypto?.value >= 1 ? (
          <View className="border-t border-ink/10 mt-1.5 pt-1.5">
            <View className="flex-row items-center justify-between gap-2 py-1">
              <Text className="font-body text-sm text-ink flex-1" numberOfLines={1}>Crypto</Text>
              <Text className="font-mono text-sm text-ink shrink-0">{money(crypto.value)}</Text>
              <Text className={`font-mono text-xs w-20 shrink-0 text-right ${gainClass(cryptoPct || 0)}`}>{cryptoPct == null ? '-' : signedPct(cryptoPct)}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </Card>
  );
}
