import { View, Text } from 'react-native';
import PortfolioListEditor, { Field, inputClass, labelClass } from './PortfolioListEditor';
import DateField from './DateField';
import PickerField from './PickerField';
import { checkPolicy, typeLabel, POLICY_TYPES, FREQUENCIES } from '../lib/insurance';
import { formatShortDate } from '../lib/portfolio';
import { formatCurrency, todayISO } from '../lib/utils';

const text = (n) => (n == null ? '' : String(n));

export default function PortfolioInsuranceEditor({ doc, people }) {
  return (
    <PortfolioListEditor
      id="insurance"
      items={doc?.items || []}
      title="Insurance"
      subtitle="Your policies. Policy numbers are not asked for. They show on the Portfolio tab under Plan."
      noun="Policy"
      blank={() => ({ id: null, type: 'term', name: '', owner: people[0], cover: '', premium: '', frequency: 'yearly', due: todayISO() })}
      draftOf={(p) => ({ ...p, cover: text(p.cover), premium: text(p.premium) })}
      check={checkPolicy}
      describe={(p) => `${p.owner} · ${formatCurrency(p.premium)} · from ${formatShortDate(p.due)} ${p.due.slice(0, 4)}`}
    >
      {(draft, set) => (
        <>
          <PickerField label="Kind of Policy" value={draft.type} options={POLICY_TYPES.map(([value, label]) => ({ value, label }))} onChange={(type) => set({ type })} />
          <PickerField label="Whose" value={draft.owner} options={people} onChange={(owner) => set({ owner })} />
          <Field title="Name (Optional)" value={draft.name} onChange={(name) => set({ name })} numeric={false} placeholder={typeLabel(draft.type)} />
          <Field title="Cover (₹, Optional)" value={draft.cover} onChange={(cover) => set({ cover })} placeholder="10000000" />
          <Field title="Premium (₹)" value={draft.premium} onChange={(premium) => set({ premium })} placeholder="12000" />
          <PickerField label="How Often" value={draft.frequency} options={FREQUENCIES.map(([value, label]) => ({ value, label }))} onChange={(frequency) => set({ frequency })} />
          <View>
            <Text className={labelClass}>Next Premium Due</Text>
            <DateField value={draft.due} onChange={(due) => set({ due })} className={inputClass} />
          </View>
        </>
      )}
    </PortfolioListEditor>
  );
}
