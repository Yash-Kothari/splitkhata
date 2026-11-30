import { useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import PortfolioShell from './PortfolioShell';
import PortfolioPills from './PortfolioPills';
import { Field } from './PortfolioListEditor';
import { savePortfolioCrypto } from '../lib/firebase';
import { settleOrHandOff } from '../lib/saveHandoff';
import { notify } from '../lib/dialogs';
import { reportError } from '../lib/errorReporting';
import { checkCryptoEdit, computeCrypto } from '../lib/crypto';
import { formatCurrency, todayISO } from '../lib/utils';

// Settings page: the rupee rate and what was paid for each coin. The coins themselves come from an import.
export default function PortfolioCryptoEditor({ doc }) {
  const people = Object.keys(doc?.people || {}).filter((who) => doc.people[who]?.items?.length);
  const [chosen, setChosen] = useState(null);
  const who = people.includes(chosen) ? chosen : people[0];
  return (
    <PortfolioShell variant="settings" title="Crypto" subtitle="The rupee rate and what you paid for each coin. Coins and prices come from a file you import under Import & Export.">
      {!who ? <Text className="font-body text-xs text-muted-text">No coins imported yet.</Text> : null}
      {people.length > 1 ? <PortfolioPills options={people.map((name) => [name, name])} value={who} onChange={setChosen} /> : null}
      {who ? <PersonForm key={who} owner={who} person={doc.people[who]} /> : null}
    </PortfolioShell>
  );
}

function PersonForm({ owner, person }) {
  const [rate, setRate] = useState(String(person.usdtInr));
  const [invested, setInvested] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const coins = computeCrypto({ people: { [owner]: person } }, { today: todayISO() }).listed;
  const text = (item) => invested[item.asset] ?? (item.invested == null ? '' : String(item.invested));

  async function handleSave() {
    const checked = checkCryptoEdit(person, { rate, invested });
    if (!checked.ok) {
      notify('Check the entry', checked.error);
      return;
    }
    setSaving(true);
    const outcome = await settleOrHandOff(savePortfolioCrypto(owner, checked.data), (err) => reportError(err, 'The crypto amounts did not save'));
    setSaving(false);
    if (outcome.status === 'error') {
      notify('Could not save', outcome.error?.message || String(outcome.error));
      return;
    }
    setSaved(true);
  }

  const change = (patch) => {
    setSaved(false);
    patch();
  };

  return (
    <View className="gap-2.5">
      <Field title="Rupees for One USDT" value={rate} onChange={(v) => change(() => setRate(v))} placeholder="The rate you would get" />
      {coins.map((item) => (
        <Field
          key={item.asset}
          title={`Invested in ${item.asset} (₹, Optional)`}
          value={text(item)}
          onChange={(v) => change(() => setInvested((all) => ({ ...all, [item.asset]: v })))}
          placeholder={`Now worth ${formatCurrency(item.value)}`}
        />
      ))}
      <Pressable onPress={handleSave} disabled={saving} accessibilityRole="button" className="self-start min-h-10 px-3.5 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50">
        {saving ? <ActivityIndicator color="white" /> : <Text className="font-body-semibold text-xs text-white">Save Amounts</Text>}
      </Pressable>
      {saved ? <Text className="font-body text-xs text-ledger-green">Saved.</Text> : null}
    </View>
  );
}
