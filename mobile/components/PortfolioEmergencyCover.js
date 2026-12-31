import { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { FoldCard, Line, Note, Heading } from './PortfolioRows';
import PortfolioPills from './PortfolioPills';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { subscribeToExpenses, subscribeToMembers } from '../lib/firebase';
import { reportError } from '../lib/errorReporting';
import { getJSON, setJSON } from '../lib/deviceStore';
import { computeEmergencyCover } from '../lib/emergencyCover';
import { MONTH_NAMES } from '../lib/portfolioPeriod';
import { DEFAULT_PERSONS } from '../lib/utils';

const CHOICE_KEY = 'portfolio_emergency';
const monthName = (m) => `${MONTH_NAMES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

// How many months the liquid funds and savings would last at the rate Household money has been going out.
export default function PortfolioEmergencyCover({ doc, rows, view, today, onEdit, collapsible = false }) {
  const { money } = usePortfolioPrivacy();
  const [entries, setEntries] = useState(null);
  const [members, setMembers] = useState(DEFAULT_PERSONS);
  const [choice, setChoice] = useState({ count: 3, withEmi: true });
  const choicePickedRef = useRef(false);
  useEffect(() => subscribeToExpenses('household', setEntries, (err) => reportError(err, 'Could not load household entries')), []);
  useEffect(
    () =>
      subscribeToMembers(
        (data) => data.members?.length && setMembers(data.members),
        (err) => reportError(err, 'Could not load members'),
      ),
    [],
  );
  useEffect(() => {
    let live = true;
    getJSON(CHOICE_KEY, null).then((stored) => live && stored && !choicePickedRef.current && setChoice((c) => ({ ...c, ...stored })));
    return () => {
      live = false;
    };
  }, []);
  const change = (part) => {
    choicePickedRef.current = true;
    const next = { ...choice, ...part };
    setChoice(next);
    setJSON(CHOICE_KEY, next);
  };

  const e = computeEmergencyCover({ rows, items: doc?.items || [], entries: entries || [], members, owner: view, today, ...choice });
  const months = e.cover == null ? null : `${e.cover >= 100 ? Math.round(e.cover) : e.cover.toFixed(1)} months`;
  return (
    <FoldCard title="Emergency Cover" subtitle="How long your ready money would last" summary={entries ? months : null} collapsible={collapsible}>
      {!entries ? (
        <Note>Loading Household entries…</Note>
      ) : (
        <View>
          {months ? <Text className="font-mono-bold text-2xl text-ink">{months}</Text> : null}
          {months ? (
            <Text className="font-body text-xs text-muted-text">
              {money(e.ready)} ready, against {money(e.monthly)} a month
            </Text>
          ) : (
            <Note>{e.months.length ? 'There is no monthly spending to measure against.' : 'This needs at least one earlier month of Household entries.'}</Note>
          )}

          <Heading>Ready Money</Heading>
          {[...e.liquid.map((x) => ({ ...x, kind: 'Liquid fund' })), ...e.savings.map((x) => ({ ...x, kind: x.stale ? 'Savings, due for an update' : 'Savings' }))].map((x) => (
            <Line key={x.key} label={x.name} sub={[x.kind, !view ? x.owner : null].filter(Boolean).join(' · ')} value={money(x.value)} />
          ))}
          <Line label="Total" value={money(e.ready)} strong />
          {!e.savings.length ? <Note tone="text-mustard">No savings balance is entered, so only liquid funds are counted.</Note> : null}
          {e.without.length ? <Note tone="text-mustard">Spending includes {e.without.join(' and ')}, who has no ready money entered, so this reads low.</Note> : null}
          <Pressable onPress={onEdit} accessibilityRole="button" className="self-start mt-2 min-h-10 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center">
            <Text className="font-body-semibold text-xs text-ink">{e.savings.length ? 'Update Savings' : 'Add Savings'}</Text>
          </Pressable>

          <Heading>{view ? `${view}'s Monthly Spend` : 'Monthly Spend'}</Heading>
          <PortfolioPills options={[[3, '3 Months'], [6, '6 Months'], [12, '12 Months']]} value={choice.count} onChange={(count) => change({ count })} />
          <View className="mt-1">
            {e.months.map((m) => (
              <Line key={m.month} label={monthName(m.month)} value={money(m.amount)} />
            ))}
            {e.months.length ? <Line label="Average" value={money(e.spend)} strong /> : null}
          </View>
          {e.emi > 0 ? (
            <View className="mt-2">
              <Line label="Loan Repayments" sub="Each month, from Net Worth" value={money(e.emi)} />
              <View className="mt-2">
                <PortfolioPills options={[['add', 'Add Them'], ['out', 'Already in Spend']]} value={choice.withEmi ? 'add' : 'out'} onChange={(v) => change({ withEmi: v === 'add' })} />
              </View>
            </View>
          ) : null}
          <Note>
            {view ? `${view}'s share of Household entries` : 'All Household entries'}, from full months only; trips are left out. Fixed deposits, EPF, NPS, gold and other funds are not counted as ready money.
          </Note>
        </View>
      )}
    </FoldCard>
  );
}
