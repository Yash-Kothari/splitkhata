import { View, Text } from 'react-native';
import PortfolioListEditor, { Field, inputClass, labelClass } from './PortfolioListEditor';
import DateField from './DateField';
import PortfolioPills from './PortfolioPills';
import { checkGoal } from '../lib/goals';
import { formatShortDate } from '../lib/portfolio';
import { formatCurrency, todayISO } from '../lib/utils';

const text = (n) => (n == null ? '' : String(n));

export default function PortfolioGoalsEditor({ doc }) {
  const today = todayISO();
  return (
    <PortfolioListEditor
      id="goals"
      items={doc?.items || []}
      title="Goals"
      subtitle="An amount you want by a date. Progress shows on the Portfolio tab under Plan."
      noun="Goal"
      blank={() => ({ id: null, name: '', target: '', date: `${Number(today.slice(0, 4)) + 3}${today.slice(4, 8)}01`, returnPct: '10', saved: '', monthly: '', useInvestments: false, useSips: false })}
      draftOf={(g) => ({ ...g, target: text(g.target), returnPct: text(g.returnPct), saved: text(g.saved), monthly: text(g.monthly) })}
      check={(draft) => checkGoal(draft, { today })}
      describe={(g) => `${formatCurrency(g.target)} by ${formatShortDate(g.date)} ${g.date.slice(0, 4)}`}
    >
      {(draft, set) => (
        <>
          <Field title="Name" value={draft.name} onChange={(name) => set({ name })} numeric={false} placeholder="For example: Car" />
          <Field title="Amount Wanted (₹)" value={draft.target} onChange={(target) => set({ target })} placeholder="1000000" />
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
          <Field title="Assumed Return (% a Year)" value={draft.returnPct} onChange={(returnPct) => set({ returnPct })} placeholder="10" />
        </>
      )}
    </PortfolioListEditor>
  );
}
