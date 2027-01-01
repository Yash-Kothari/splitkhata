import { View, Text, Pressable } from 'react-native';
import { FoldCard, Line, Note } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate } from '../lib/portfolio';
import useGoalResults from '../lib/useGoalResults';
import PortfolioGoalChart from './PortfolioGoalChart';

const date = (iso) => `${formatShortDate(iso)} ${iso.slice(0, 4)}`;

export default function PortfolioGoals({ p, today, onEdit, collapsible = false }) {
  const { money } = usePortfolioPrivacy();
  const results = useGoalResults(p, today).sort((a, b) => a.date.localeCompare(b.date));
  const behind = results.filter((g) => !g.onTrack).length;
  const sharing = results.filter((g) => g.useInvestments || g.useSips).length;
  return (
    <FoldCard title="Goals" subtitle="Will the money be there in time?" summary={results.length ? (behind ? `${behind} behind` : 'All on track') : 'None set up yet'} collapsible={collapsible}>
      {!results.length ? <Note>Add a goal with an amount and a date.</Note> : null}
      {results.map((g) => (
        <View key={g.id} className="mb-3">
          <Line strong label={g.name} sub={`${p.owners.length > 1 ? `${g.owner || 'Shared'} · ` : ''}By ${date(g.date)} · ${g.returnPct}% a year assumed`} value={money(g.wanted)} />
          {g.inflate ? (
            <Note>
              {money(g.target)} at today’s prices, with {g.inflationPct}% inflation a year (change it in Settings, under Financial Health).
            </Note>
          ) : null}
          <View className="h-2 rounded-full bg-ink/10 mt-1.5 overflow-hidden">
            <View className={`h-2 rounded-full ${g.onTrack ? 'bg-ledger-green' : 'bg-mustard'}`} style={{ width: `${g.pct}%` }} />
          </View>
          <PortfolioGoalChart goal={g} today={today} />
          <Line label="Would Reach" sub={`${money(g.start)} now, ${money(g.monthly)} a month`} value={money(g.projected)} valueSub={`${Math.floor(g.pct)}% of the goal`} />
          {g.includeRetirement ? (
            <Note>
              Includes EPF, PPF and NPS: {money(g.locked.value)} now, {g.locked.monthly > 0 ? `${money(g.locked.monthly)} a month` : 'nothing added monthly (set it in Net Worth)'}.
            </Note>
          ) : null}
          {g.onTrack ? (
            <Note>On track.</Note>
          ) : (
            <Line
              label="Short By"
              sub={g.needed == null ? 'No months left to save' : `Needs ${money(g.needed)} a month`}
              value={money(g.short)}
              tone="text-stamp-red"
            />
          )}
        </View>
      ))}
      {results.length ? (
        <Note>
          An illustration at the return you chose, not a forecast; real returns vary and can be negative.
          {sharing ? ` Each goal counts the money of whose it is (everyone’s if shared)${sharing > 1 ? ', so goals can count the same money twice' : ''}.` : ''}
        </Note>
      ) : null}
      <Pressable onPress={onEdit} accessibilityRole="button" className="self-start mt-3 min-h-10 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center">
        <Text className="font-body-semibold text-xs text-ink">{results.length ? 'Update Goals' : 'Add a Goal'}</Text>
      </Pressable>
    </FoldCard>
  );
}
