import { View, Text, Pressable } from 'react-native';
import { FoldCard, Line, Note } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate } from '../lib/portfolio';
import { goalProgress, SIP_DAYS_A_MONTH } from '../lib/goals';

const date = (iso) => `${formatShortDate(iso)} ${iso.slice(0, 4)}`;

export default function PortfolioGoals({ doc, investments, sipPerDay, view, today, onEdit, collapsible = false }) {
  const { money } = usePortfolioPrivacy();
  const goals = [...(doc?.items || [])].sort((a, b) => a.date.localeCompare(b.date));
  const sipMonthly = sipPerDay * SIP_DAYS_A_MONTH;
  const results = goals.map((g) => ({ ...g, ...goalProgress(g, { investments, sipMonthly, today }) }));
  const behind = results.filter((g) => !g.onTrack).length;
  const sharing = results.filter((g) => g.useInvestments || g.useSips).length;
  return (
    <FoldCard title="Goals" subtitle="Will the money be there in time?" summary={results.length ? (behind ? `${behind} behind` : 'All on track') : 'None set up yet'} collapsible={collapsible}>
      {!results.length ? <Note>Add a goal with an amount and a date.</Note> : null}
      {results.map((g) => (
        <View key={g.id} className="mb-3">
          <Line strong label={g.name} sub={`By ${date(g.date)} · ${g.returnPct}% a year assumed`} value={money(g.target)} />
          <View className="h-2 rounded-full bg-ink/10 mt-1.5 overflow-hidden">
            <View className={`h-2 rounded-full ${g.onTrack ? 'bg-ledger-green' : 'bg-mustard'}`} style={{ width: `${g.pct}%` }} />
          </View>
          <Line label="Would Reach" sub={`${money(g.start)} now, ${money(g.monthly)} a month`} value={money(g.projected)} valueSub={`${Math.floor(g.pct)}% of the goal`} />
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
          {sharing ? ` Investments and SIPs are ${view ? `${view}’s` : 'everyone’s'}${sharing > 1 ? ', and each goal using them counts the same money' : ''}.` : ''}
        </Note>
      ) : null}
      <Pressable onPress={onEdit} accessibilityRole="button" className="self-start mt-3 min-h-10 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center">
        <Text className="font-body-semibold text-xs text-ink">{results.length ? 'Update Goals' : 'Add a Goal'}</Text>
      </Pressable>
    </FoldCard>
  );
}
