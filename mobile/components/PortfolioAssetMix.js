import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { FoldCard, Note, Line, Heading } from './PortfolioRows';
import PortfolioPills from './PortfolioPills';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import useAssetPrices from '../lib/useAssetPrices';
import { everythingYouOwn } from '../lib/health';

const SCOPES = [
  ['funds', 'Funds Only'],
  ['all', 'Whole Net Worth'],
];

// Where the money sits by asset class, against the targets set in Settings, now and after a year of the current SIPs at
// today's prices. Can also show the whole household net worth (including EPF, NPS, Gold, and Crypto).
export default function PortfolioAssetMix({ mix, aim = null, rows = [], crypto = [], netWorthDoc = null, fundInfo = null, view = null, today = null, collapsible = false, onEdit }) {
  const { money } = usePortfolioPrivacy();
  const [scope, setScope] = useState('funds');
  const items = netWorthDoc?.items || [];
  const hasExtra = items.some((i) => i.kind !== 'loan') || crypto.length > 0;
  const prices = useAssetPrices({ gold: scope === 'all' && items.some((i) => i.kind === 'gold'), nps: scope === 'all' && items.some((i) => i.holdings?.length) });
  const whole = scope === 'all' && today
    ? everythingYouOwn({ rows, crypto, items, info: fundInfo, prices, owner: view, today })
    : null;
  const lead = mix.classes[0];
  return (
    <FoldCard
      title="Asset Mix"
      subtitle={scope === 'all' ? 'Includes EPF, NPS, Gold & Crypto' : mix.hasTargets ? 'Today against your targets' : 'Today, and after a year of SIPs'}
      summary={lead ? `${lead.label} ${Math.round(lead.pct)}%` : null}
      collapsible={collapsible}
      defaultOpen
    >
      {hasExtra ? (
        <View className="mb-3">
          <PortfolioPills options={SCOPES} value={scope} onChange={setScope} />
        </View>
      ) : null}
      {whole ? (
        <View>
          {whole.classes.map((c) => {
            const pct = whole.total > 0 ? (c.value / whole.total) * 100 : 0;
            return (
              <View key={c.key} className="mb-3">
                <View className="flex-row items-center justify-between gap-3">
                  <Text className="font-body text-sm text-ink flex-1" numberOfLines={1}>{c.label}</Text>
                  <Text className="font-mono-bold text-xs text-ink">{pct.toFixed(1)}%</Text>
                </View>
                <View className="h-2 rounded-full bg-ink/10 mt-1 overflow-hidden">
                  <View className="h-full rounded-full bg-ledger-green" style={{ width: `${Math.min(100, pct)}%` }} />
                </View>
                <Text className="font-body text-2xs text-muted-text mt-0.5">{money(c.value)}</Text>
              </View>
            );
          })}
          <Note>Total assets before loans: {money(whole.total)}. NPS is split by scheme letter (E/C/G).</Note>
        </View>
      ) : (
        <>
          {mix.classes.map((c) => (
            <View key={c.key} className="mb-3">
              <View className="flex-row items-center justify-between gap-3">
                <Text className="font-body text-sm text-ink flex-1" numberOfLines={1}>{c.label}</Text>
                <Text className="font-mono-bold text-xs text-ink">
                  {c.pct.toFixed(1)}%{c.target != null ? ` of ${c.target}%` : ''}
                </Text>
              </View>
              <View className="h-2 rounded-full bg-ink/10 mt-1 overflow-hidden">
                <View className="h-full rounded-full bg-ledger-green" style={{ width: `${Math.min(100, c.pct)}%` }} />
              </View>
              {c.target != null ? <View style={{ marginLeft: `${Math.min(99.5, c.target)}%`, marginTop: -8, width: 2, height: 8 }} className="bg-ink" /> : null}
              <Text className="font-body text-2xs text-muted-text mt-0.5">
                {money(c.value)}
                {c.gap != null && Math.abs(c.pct - c.target) >= 0.5 ? ` · ${money(Math.abs(c.gap))} ${c.gap > 0 ? 'under' : 'over'} target` : ''}
                {` · ${c.laterPct.toFixed(1)}% in a year`}
              </Text>
              {c.perDay != null && c.perDay >= 1 ? (
                <Text className="font-body text-2xs text-mustard">Reaching the target in a year takes {money(Math.ceil(c.perDay))} a day more, into this class only.</Text>
              ) : null}
            </View>
          ))}
          {aim ? (
            <View className="mb-3">
              <Heading>Same SIP, Aimed at Your Targets</Heading>
              {aim.classes.map((c) => (
                <Line
                  key={c.key}
                  label={c.label}
                  sub={`Now ${money(c.current)} a day · ${c.laterPct.toFixed(1)}% in a year, target ${Math.round(c.target)}%${c.unplaced ? ' · no SIP goes into this class yet' : ''}`}
                  value={`${money(c.aimed)} a day`}
                />
              ))}
              <Note>Arithmetic on your own targets with prices held still, not a recommendation. Fill it into SIP What-If under Plan to see it fund by fund.</Note>
            </View>
          ) : null}
          <Pressable onPress={onEdit} className="self-start min-h-9 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center">
            <Text className="font-body-semibold text-xs text-ink">{mix.hasTargets ? 'Change Targets' : 'Set Targets'}</Text>
          </Pressable>
          <Note>The year-ahead figure adds 365 days of your SIP plan at today&apos;s prices. It is arithmetic, not a forecast.</Note>
        </>
      )}
    </FoldCard>
  );
}
