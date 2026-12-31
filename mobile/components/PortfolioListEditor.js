import { useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';
import PortfolioShell from './PortfolioShell';
import { savePortfolioList } from '../lib/firebase';
import { settleOrHandOff } from '../lib/saveHandoff';
import { confirmAsync, notify } from '../lib/dialogs';
import { reportError } from '../lib/errorReporting';

export const inputClass = 'font-mono text-base text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper';
export const labelClass = 'font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1';
const button = 'min-h-10 px-3.5 rounded-lg items-center justify-center';

export function Field({ title, value, onChange, placeholder, numeric = true }) {
  return (
    <View>
      <Text className={labelClass}>{title}</Text>
      <TextInput nativeID={`portfolio-list-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} value={value} onChangeText={onChange} keyboardType={numeric ? 'decimal-pad' : 'default'} placeholder={placeholder} aria-label={title} className={inputClass} />
    </View>
  );
}

// A Settings page holding one typed list (goals, policies): the entries, and a form that opens under them.
export default function PortfolioListEditor({ id, items, title, subtitle, noun, blank, draftOf, check, describe, children }) {
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);

  async function write(next) {
    setSaving(true);
    const outcome = await settleOrHandOff(savePortfolioList(id, next), (err) => reportError(err, `The ${noun.toLowerCase()} did not save`));
    setSaving(false);
    if (outcome.status === 'error') {
      notify('Could not save', outcome.error?.message || String(outcome.error));
      return false;
    }
    return true;
  }
  async function handleSave() {
    const previous = items.find((i) => i.id === draft.id) || null;
    const checked = check({ ...draft, id: draft.id || `${id}_${Date.now().toString(36)}` });
    if (!checked.ok) {
      notify('Check the entry', checked.error);
      return;
    }
    if (await write(previous ? items.map((i) => (i.id === previous.id ? checked.item : i)) : [...items, checked.item])) setDraft(null);
  }
  async function handleRemove(item) {
    if (!(await confirmAsync({ title: `Remove ${item.name}?`, message: 'It will be deleted.', confirmLabel: 'Remove' }))) return;
    if ((await write(items.filter((i) => i.id !== item.id))) && draft?.id === item.id) setDraft(null);
  }

  return (
    <PortfolioShell variant="settings" title={title} subtitle={subtitle}>
      {items.length === 0 ? <Text className="font-body text-xs text-muted-text">Nothing added yet.</Text> : null}
      {items.map((item) => (
        <View key={item.id} className="flex-row items-center gap-2 border-b border-ink/10 pb-2">
          <View className="flex-1 min-w-0">
            <Text className="font-body text-sm text-ink">{item.name}</Text>
            <Text className="font-body text-2xs text-muted-text">{describe(item)}</Text>
          </View>
          <Pressable onPress={() => setDraft(draftOf(item))} accessibilityRole="button" className={`${button} border border-ink/15`}>
            <Text className="font-body-semibold text-xs text-ink">Edit</Text>
          </Pressable>
          <Pressable onPress={() => handleRemove(item)} disabled={saving} accessibilityRole="button" className={`${button} border border-ink/15`}>
            <Text className="font-body-semibold text-xs text-stamp-red">Remove</Text>
          </Pressable>
        </View>
      ))}
      {!draft ? (
        <Pressable onPress={() => setDraft(blank())} accessibilityRole="button" className={`${button} self-start bg-ledger-green`}>
          <Text className="font-body-semibold text-xs text-white">Add a {noun}</Text>
        </Pressable>
      ) : (
        <View className="gap-2.5 pt-1">
          {children(draft, (patch) => setDraft((d) => ({ ...d, ...patch })))}
          <View className="flex-row gap-2">
            <Pressable onPress={handleSave} disabled={saving} accessibilityRole="button" className={`${button} bg-ledger-green disabled:opacity-50`}>
              {saving ? <ActivityIndicator color="white" /> : <Text className="font-body-semibold text-xs text-white">Save {noun}</Text>}
            </Pressable>
            <Pressable onPress={() => setDraft(null)} accessibilityRole="button" className={`${button} border border-ink/15`}>
              <Text className="font-body-semibold text-xs text-ink">Cancel</Text>
            </Pressable>
          </View>
        </View>
      )}
    </PortfolioShell>
  );
}
