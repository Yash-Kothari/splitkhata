import { View, Text, Pressable } from 'react-native';
import { FoldCard, Line, Note, Heading } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate } from '../lib/portfolio';
import { computeNetWorth, changeSince, kindLabel, partsByOwner, GOLD_ETF } from '../lib/netWorth';
import { assetOf } from '../lib/portfolioInsights';
import useAssetPrices from '../lib/useAssetPrices';
import { gainClass } from './PortfolioSummary';
import PortfolioNetWorthHistory, { useSaveMonth } from './PortfolioNetWorthHistory';

const date = (iso) => `${formatShortDate(iso)} ${iso.slice(0, 4)}`;

// Everything owned less everything owed: funds, stocks and crypto from the Portfolio, the rest from Settings → Portfolio → Net Worth.
export default function PortfolioNetWorth({ doc, rows, crypto = [], owners, view, today, ready = false, fundInfo = null, onEdit, collapsible = false }) {
  const { money, signed, units } = usePortfolioPrivacy();
  const items = doc?.items || [];
  const prices = useAssetPrices({ gold: items.some((i) => i.kind === 'gold'), nps: items.some((i) => i.holdings?.length) });
  const n = computeNetWorth({ items, rows, crypto, owner: view, prices, today });
  const people = view ? [view] : [...new Set([...owners, ...items.map((i) => i.owner), ...crypto.map((c) => c.owner)])];
  const since = changeSince({ log: doc?.log, owners: people, total: n.total, byOwner: n.byOwner, today });
  // A month's figure is saved only from complete prices: every holding valued, and today's gold and NPS prices in hand.
  const priced = (!items.some((i) => i.kind === 'gold') || prices.gold) && (!items.some((i) => i.holdings?.length) || prices.nps);
  // What the figure is made of is kept with the month, for the history by type.
  const parts = partsByOwner({ rows: view ? rows.filter((r) => r.owner === view) : rows, crypto: view ? crypto.filter((c) => c.owner === view) : crypto, entries: n.entries, assetOfRow: (r) => assetOf(r, fundInfo) });
  useSaveMonth({ doc, totals: ready && priced ? n.byOwner : null, parts, today });
  return (
    <FoldCard title="Net Worth" subtitle="Everything you own, less what you owe" summary={money(n.total)} collapsible={collapsible}>
      <Text className="font-mono-bold text-2xl text-ink">{money(n.total)}</Text>
      {since ? (
        <View>
          <Text className={`font-mono text-xs ${gainClass(since.change)}`}>
            {signed(since.change)} since {date(since.date)}
          </Text>
          {since.addedOwners?.length ? (
            <Text className="font-body text-2xs text-mustard mt-0.5">
              Includes newly added holdings for {since.addedOwners.join(', ')}.
            </Text>
          ) : null}
        </View>
      ) : null}
      <View className="mt-2">
        {n.parts.map((part) => (
          <Line key={part.key} label={part.label} value={money(part.value)} valueSub={part.pct == null ? null : `${part.pct.toFixed(1)}%`} />
        ))}
      </View>
      {!view && Object.keys(n.byOwner).length > 1 ? (
        <View>
          <Heading>By Person</Heading>
          {Object.entries(n.byOwner).map(([who, value]) => (
            <Line key={who} label={who} value={money(value)} />
          ))}
        </View>
      ) : null}
      <PortfolioNetWorthHistory doc={doc} owners={people} today={today} />
      {n.entries.length ? (
        <View>
          <Heading>Entered by You</Heading>
          {n.entries.map((e) => (
            <Line
              key={e.id}
              label={e.name}
              sub={[
                e.name === kindLabel(e.kind) ? null : kindLabel(e.kind),
                !view && people.length > 1 ? e.owner : null,
                e.kind === 'gold' ? `${units(String(e.grams))} g` : null,
                e.live ? "At today's price" : `As of ${date(e.asOf)}`,
              ].filter(Boolean).join(' · ')}
              value={money(e.value)}
              valueSub={e.gain == null ? null : `${signed(e.gain)} (${e.gainPct > 0 ? '+' : ''}${e.gainPct.toFixed(2)}%)`}
              valueTone={e.gain == null ? undefined : gainClass(e.gain)}
            />
          ))}
        </View>
      ) : null}
      {n.stale.length ? <Note tone="text-mustard">Due for an update: {n.stale.map((e) => e.name).join(', ')}.</Note> : null}
      {n.estimated ? <Note tone="text-mustard">Monthly amounts since each entry&apos;s date are added as estimates; interest is not.</Note> : null}
      {prices.failed.length ? <Note tone="text-mustard">Today&apos;s {prices.failed.includes('gold') ? 'gold' : 'NPS'} price could not be fetched, so the saved one is used.</Note> : null}
      {n.entries.some((e) => e.kind === 'gold') ? <Note>Gold moves with the {GOLD_ETF.name} price from the rate you typed. Making charges and taxes are not included.</Note> : null}
      <Pressable onPress={onEdit} accessibilityRole="button" className="self-start mt-3 min-h-10 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center">
        <Text className="font-body-semibold text-xs text-ink">{items.length ? 'Update Balances' : 'Add EPF, NPS, Gold & More'}</Text>
      </Pressable>
    </FoldCard>
  );
}
