import { useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import DateField from './DateField';
import { updateCreditCardInDb } from '../lib/firebase';
import { withMarkupRate } from '../lib/forex';
import { notify } from '../lib/dialogs';
import { reportError } from '../lib/errorReporting';
import { isValidISODate, parseAmountInput, todayISO } from '../lib/utils';

const label = 'font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1';
const input = 'font-body text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper';

// A card's foreign-currency markup, with the day each rate applies from. Add Entry uses the rate in force on
// the entry's date; entries already saved keep the figures they were saved with.
export default function CardMarkupRates({ card }) {
  const history = card.forexMarkupHistory || [];
  const [pct, setPct] = useState('');
  // The first rate usually applies to everything, so it has no date unless one is picked.
  const [from, setFrom] = useState(history.length ? todayISO() : '');

  const save = (next) => updateCreditCardInDb(card.id, { forexMarkupHistory: next }).catch((err) => reportError(err, 'Could not save the markup rate'));

  function add() {
    const value = parseAmountInput(pct);
    if (value == null || value > 20) {
      notify('Check the markup', 'Enter a percentage like 2 or 3.5.');
      return;
    }
    if (from && !isValidISODate(from)) {
      notify('Check the date', 'Use the format YYYY-MM-DD.');
      return;
    }
    save(withMarkupRate(history, from, value));
    setPct('');
  }

  return (
    <View className="mb-3 pb-3 border-b border-ink/10">
      <Text className={label}>International markup</Text>
      {history.length === 0 ? (
        <Text className="font-body text-2xs text-muted-text mb-2">No rate saved. Leave the date empty for a rate that has always applied.</Text>
      ) : (
        history.map((r) => (
          <View key={r.from || 'start'} className="flex-row items-center justify-between py-1">
            <Text className="font-body text-xs text-ink">
              <Text className="font-body-semibold">{r.pct}%</Text> {r.from ? `from ${r.from}` : 'from the start'} · GST is added on it
            </Text>
            <Pressable onPress={() => save(history.filter((x) => x !== r))} hitSlop={8} accessibilityLabel={`Remove the ${r.pct}% rate`}>
              <Text className="text-xs text-stamp-red/70">✕</Text>
            </Pressable>
          </View>
        ))
      )}
      <View className="flex-row items-end mt-1" style={{ gap: 8 }}>
        <View className="w-20">
          <Text className={label}>Markup %</Text>
          <TextInput value={pct} onChangeText={setPct} keyboardType="decimal-pad" accessibilityLabel="Markup percentage" className={input} />
        </View>
        <View className="flex-1">
          <Text className={label}>From date</Text>
          <DateField value={from} onChange={setFrom} className={input} />
        </View>
        <Pressable onPress={add} disabled={!pct.trim()} className={`min-h-11 px-4 rounded-xl bg-ledger-green items-center justify-center ${pct.trim() ? '' : 'opacity-40'}`}>
          <Text className="font-body-semibold text-xs text-white">Save</Text>
        </Pressable>
      </View>
    </View>
  );
}
