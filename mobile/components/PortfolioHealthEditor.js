import { useEffect, useState } from 'react';
import { Text, Pressable, ActivityIndicator } from 'react-native';
import PortfolioShell from './PortfolioShell';
import PortfolioPills from './PortfolioPills';
import { Field, labelClass } from './PortfolioListEditor';
import { savePortfolioHealth, subscribeToMembers } from '../lib/firebase';
import { settleOrHandOff } from '../lib/saveHandoff';
import { notify } from '../lib/dialogs';
import { reportError } from '../lib/errorReporting';
import { checkHealth, settingsOf } from '../lib/health';
import { DEFAULT_PERSONS } from '../lib/utils';

const text = (n) => (n == null ? '' : String(n));
const draftOf = (doc) => {
  const s = settingsOf(doc);
  return {
    income: Object.fromEntries(Object.entries(doc?.income || {}).map(([k, v]) => [k, text(v)])),
    multiple: text(s.multiple),
    returnPct: text(s.returnPct),
    inflationPct: text(s.inflationPct),
    coverYears: text(s.coverYears),
    taxPct: text(s.taxPct),
    addEmi: s.addEmi,
    includeTrips: s.includeTrips,
  };
};

// Settings page: monthly pay and the assumptions behind the Health section.
export default function PortfolioHealthEditor({ doc }) {
  const [members, setMembers] = useState(DEFAULT_PERSONS);
  const [draft, setDraft] = useState(() => draftOf(doc));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(
    () =>
      subscribeToMembers(
        (data) => data.members?.length && setMembers(data.members),
        (err) => reportError(err, 'Could not load members'),
      ),
    [],
  );
  const set = (patch) => {
    setSaved(false);
    setDraft((d) => ({ ...d, ...patch }));
  };

  async function handleSave() {
    const checked = checkHealth(draft, members);
    if (!checked.ok) {
      notify('Check the entry', checked.error);
      return;
    }
    setSaving(true);
    const outcome = await settleOrHandOff(savePortfolioHealth({ income: checked.income, settings: checked.settings }), (err) => reportError(err, 'The settings did not save'));
    setSaving(false);
    if (outcome.status === 'error') {
      notify('Could not save', outcome.error?.message || String(outcome.error));
      return;
    }
    setSaved(true);
  }

  return (
    <PortfolioShell variant="settings" title="Financial Health" subtitle="Monthly pay and the assumptions behind the Health section.">
      {members.map((m) => (
        <Field key={m} title={`${m}'s Monthly Take-Home Pay (₹)`} value={draft.income[m] || ''} onChange={(v) => set({ income: { ...draft.income, [m]: v } })} placeholder="After tax and EPF" />
      ))}
      <Text className={labelClass}>Loan Installments</Text>
      <PortfolioPills options={[[true, 'Add Them'], [false, 'Already in Spend']]} value={draft.addEmi} onChange={(addEmi) => set({ addEmi })} />
      <Text className={labelClass}>Trip Spending</Text>
      <PortfolioPills options={[[true, 'Count It'], [false, 'Leave It Out']]} value={draft.includeTrips} onChange={(includeTrips) => set({ includeTrips })} />
      <Field title="Independence Target (Times Yearly Spending)" value={draft.multiple} onChange={(multiple) => set({ multiple })} />
      <Field title="Assumed Return (% a Year)" value={draft.returnPct} onChange={(returnPct) => set({ returnPct })} />
      <Field title="Assumed Inflation (% a Year)" value={draft.inflationPct} onChange={(inflationPct) => set({ inflationPct })} />
      <Field title="Years of Spending Life Cover Should Meet" value={draft.coverYears} onChange={(coverYears) => set({ coverYears })} />
      <Field title="Tax on Investment Gains (%)" value={draft.taxPct} onChange={(taxPct) => set({ taxPct })} />
      <Pressable onPress={handleSave} disabled={saving} accessibilityRole="button" className="self-start min-h-10 px-3.5 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50">
        {saving ? <ActivityIndicator color="white" /> : <Text className="font-body-semibold text-xs text-white">Save Settings</Text>}
      </Pressable>
      {saved ? <Text className="font-body text-xs text-ledger-green">Saved.</Text> : null}
    </PortfolioShell>
  );
}
