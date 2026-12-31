import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import PortfolioPills from './PortfolioPills';
import Explain from './PortfolioExplain';
import { FY_OPTIONS } from './PortfolioMoneyFlow';
import { fyDate } from '../lib/moneyFlow';
import { FoldCard, Line, Note, Heading, HISTORY_NEEDED } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate, ownerOf } from '../lib/portfolio';
import { realisedGains, computeTax, TAX } from '../lib/portfolioLedger';
import { gainClass } from './PortfolioSummary';

function Person({ name, r, slabPct, past }) {
  const { money, signed } = usePortfolioPrivacy();
  const [showAll, setShowAll] = useState(false);
  const tax = computeTax(r.buckets, slabPct);
  const rows = [
    ['Equity, Long Term', r.buckets.equityLT],
    ['Equity, Short Term', r.buckets.equityST],
    ['Other Funds, Long Term', r.buckets.otherLT],
    ['Taxed at Slab Rate', r.buckets.slab],
  ].filter(([, v]) => Math.abs(v) >= 0.5);
  const usedPct = Math.min(100, Math.max(0, (r.exemptionUsed / TAX.exemption) * 100));
  const barTone = usedPct >= 100 ? 'bg-stamp-red' : usedPct >= 80 ? 'bg-mustard' : 'bg-ledger-green';
  return (
    <View className="mb-2">
      {name ? <Heading>{name}</Heading> : null}
      <View className="flex-row items-center justify-between gap-2">
        <Text className="font-body text-sm text-ink flex-1">
          {money(r.exemptionUsed)} of the {money(TAX.exemption)} tax-free long-term gain used
        </Text>
        <Text className="font-mono-bold text-xs text-muted-text shrink-0">{Math.round(usedPct)}%</Text>
      </View>
      <View className="h-2.5 rounded-full bg-ink/10 mt-1 mb-1 overflow-hidden">
        <View className={`h-full rounded-full ${barTone}`} style={{ width: `${usedPct}%` }} />
      </View>
      <Text className="font-body text-xs text-muted-text">{past ? `${money(r.exemptionLeft)} went unused.` : `${money(r.exemptionLeft)} left until 31 March.`}</Text>
      {rows.map(([k, v]) => (
        <Line key={k} label={k} value={signed(v)} tone={gainClass(v)} />
      ))}
      <Line strong label={past ? 'Estimated Tax' : 'Estimated Tax So Far'} value={money(tax)} />
      {(showAll ? r.sales : r.sales.slice(0, 6)).map((s) => (
        <Line key={`${s.key}${s.date}${s.units}`} label={s.short} sub={`Redeemed ${formatShortDate(s.date)}`} value={money(s.amount)} valueSub={`${signed(s.gain)} gain`} />
      ))}
      {r.sales.length > 6 ? (
        <Pressable onPress={() => setShowAll((v) => !v)} accessibilityRole="button" className="self-start mt-1.5 min-h-8 px-3 rounded-lg border border-ink/15 bg-paper items-center justify-center">
          <Text className="font-body-semibold text-xs text-ink">{showAll ? 'Show Fewer' : `Show All ${r.sales.length}`}</Text>
        </Pressable>
      ) : null}
      {r.estimated ? <Note tone="text-mustard">Some figures rest on estimated entries after the statement date.</Note> : null}
      {r.oldLots ? <Note tone="text-mustard">Units bought before February 2018 are not grandfathered here, so their gain may be overstated.</Note> : null}
      {r.missing.length ? <Note tone="text-mustard">Not counted (no history): {r.missing.join(', ')}.</Note> : null}
    </View>
  );
}

// This financial year's realised gains and how much of the yearly tax-free long-term gain is used, per person (the
// exemption is each person's own).
export default function PortfolioGains({ funds, owners, ledgers, taxClassFor, slabPct, slabPctFor = null, today, collapsible = false }) {
  const { money } = usePortfolioPrivacy();
  const [which, setWhich] = useState('this');
  const on = fyDate(which, today);
  const people = owners
    .map((owner) => ({ owner, r: realisedGains({ funds, ledgers, taxClassOf: taxClassFor, owner, today: on }) }))
    .filter(({ owner }) => funds.some((f) => ownerOf(f) === owner && ledgers[f.key]));
  const first = people[0]?.r;
  return (
    <FoldCard
      title="Capital Gains"
      subtitle={first ? `Financial year ${first.fy.label}` : 'Realised gains and the tax-free limit'}
      summary={!first ? 'Needs transaction history' : which === 'last' ? `${money(first.exemptionUsed)} tax-free gain used` : `${money(first.exemptionLeft)} tax-free gain left`}
      collapsible={collapsible}
    >
      {people.length === 0 ? (
        <Note>{HISTORY_NEEDED}</Note>
      ) : (
        <View>
          <View className="mb-3">
            <PortfolioPills options={FY_OPTIONS} value={which} onChange={setWhich} />
          </View>
          {people.map(({ owner, r }) => (
            <Person key={owner} name={people.length > 1 ? owner : null} r={r} slabPct={slabPctFor ? slabPctFor(owner) : slabPct} past={which === 'last'} />
          ))}
          <Explain terms={['longTerm', 'shortTerm']} />
          <Note>Mutual funds only: gains on shares you sold directly also use this limit. Tax is an estimate with 4% cess, before surcharge.</Note>
        </View>
      )}
    </FoldCard>
  );
}
