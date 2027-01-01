import { View, Text } from 'react-native';
import PortfolioListEditor, { Field, inputClass, labelClass } from './PortfolioListEditor';
import DateField from './DateField';
import PortfolioPills from './PortfolioPills';
import { checkGoal } from '../lib/goals';
import { formatShortDate } from '../lib/portfolio';
import { formatCurrency, todayISO } from '../lib/utils';

const text = (n) => (n == null ? '' : String(n));

export default function PortfolioGoalsEditor({ doc, people }) {
  const today = todayISO();
  return (
    <PortfolioListEditor
      id="goals"
      items={doc?.items || []}
      title="Goals"
      subtitle="An amount you want by a date. Progress shows on the Portfolio tab under Plan."
      noun="Goal"
      blank={() => ({ id: null, name: '', target: '', date: `${Number(today.slice(0, 4)) + 3}${today.slice(4, 8)}01`, returnPct: '10', saved: '', monthly: '', useInvestments: false, useSips: false, includeRetirement: false, inflate: true, owner: '' })}
      draftOf={(g) => ({ ...g, owner: g.owner || '', includeRetirement: Boolean(g.includeRetirement), inflate: Boolean(g.inflate), target: text(g.target), returnPct: text(g.returnPct), saved: text(g.saved), monthly: text(g.monthly) })}
      check={(draft) => checkGoal(draft, { today })}
      describe={(g) => `${g.owner || 'Shared'} · ${formatCurrency(g.target)}${g.inflate ? ' at today’s prices,' : ''} by ${formatShortDate(g.date)} ${g.date.slice(0, 4)}`}
    >
      {(draft, set) => (
        <>
          <Field title="Name" value={draft.name} onChange={(name) => set({ name })} numeric={false} placeholder="For example: Car" />
          <Field title="Amount Wanted (₹)" value={draft.target} onChange={(target) => set({ target })} placeholder="1000000" />
          <Text className={labelClass}>That Amount Is</Text>
          <PortfolioPills options={[[true, 'At Today’s Prices'], [false, 'A Fixed Figure']]} value={draft.inflate} onChange={(inflate) => set({ inflate })} />
          {draft.inflate ? <Text className="font-body text-xs text-muted-text">It rises with inflation until the date, at the rate set under Financial Health.</Text> : null}
          <Text className={labelClass}>Whose</Text>
          <PortfolioPills options={[['', 'Shared'], ...people.map((name) => [name, name])]} value={draft.owner} onChange={(owner) => set({ owner })} />
          <View>
            <Text className={labelClass}>By Date</Text>
            <DateField value={draft.date} onChange={(date) => set({ date })} className={inputClass} />
          </View>
          <Text className={labelClass}>Start With</Text>
          <PortfolioPills options={[[false, 'An Amount'], [true, 'All Investments']]} value={draft.useInvestments} onChange={(useInvestments) => set({ useInvestments })} />
          {!draft.useInvestments ? <Field title="Already Set Aside (₹)" value={draft.saved} onChange={(saved) => set({ saved })} placeholder="0" /> : null}
          <Text className={labelClass}>Add Each Month</Text>
          <PortfolioPills options={[[false, 'An Amount'], [true, 'Current SIPs']]} value={draft.useSips} onChange={(useSips) => set({ useSips })} />
          {!draft.useSips ? <Field title="Added Each Month (₹)" value={draft.monthly} onChange={(monthly) => set({ monthly })} placeholder="0" /> : null}
          <Text className={labelClass}>EPF, PPF & NPS</Text>
          <PortfolioPills options={[[false, 'Leave Out'], [true, 'Include']]} value={draft.includeRetirement} onChange={(includeRetirement) => set({ includeRetirement })} />
          {draft.includeRetirement ? (
            <Text className="font-body text-xs text-muted-text">
              Adds today’s balances and their monthly amounts from Net Worth, so leave them out of the figures above. Best kept to retirement goals, as this money is mostly locked.
            </Text>
          ) : null}
          <Field title="Assumed Return (% a Year)" value={draft.returnPct} onChange={(returnPct) => set({ returnPct })} placeholder="10" />
        </>
      )}
    </PortfolioListEditor>
  );
}
