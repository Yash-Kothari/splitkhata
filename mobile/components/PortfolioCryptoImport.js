import { useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';
import { savePortfolioCrypto } from '../lib/firebase';
import { settleOrHandOff } from '../lib/saveHandoff';
import { notify } from '../lib/dialogs';
import { reportError } from '../lib/errorReporting';
import { formatCurrency } from '../lib/utils';
import { mergeCrypto, parseRate } from '../lib/crypto';

const quantity = (n) => (n == null ? 'new' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: 8 }));

// The preview and Confirm for a crypto file. `parsed` is the result of parseCrypto; the rupee rate can be changed here.
export default function PortfolioCryptoImport({ parsed, doc, onDone }) {
  const previous = parsed.ok ? doc?.people?.[parsed.owner] : null;
  const [rate, setRate] = useState(String((parsed.ok && (parsed.usdtInr || previous?.usdtInr)) || ''));
  const [saving, setSaving] = useState(false);
  if (!parsed.ok) return <Text className="font-body text-xs text-stamp-red mt-2">{parsed.error}</Text>;
  const usdtInr = parseRate(rate);
  const { data, changes, gone } = mergeCrypto(previous, parsed, usdtInr);
  const total = data.items.reduce((a, i) => a + i.qty * i.priceUsdt, 0);
  const recheck = changes.filter((c) => c.checkInvested).map((c) => c.asset);

  async function handleConfirm() {
    setSaving(true);
    const outcome = await settleOrHandOff(savePortfolioCrypto(parsed.owner, data), (err) => reportError(err, 'The crypto import did not save'));
    setSaving(false);
    if (outcome.status === 'error') {
      notify('Could not import', outcome.error?.message || String(outcome.error));
      return;
    }
    onDone(`${data.items.length} coins for ${parsed.owner} as of ${parsed.asOf}`);
  }

  return (
    <View>
      <View className="mt-3">
        <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1">Rupees for One USDT</Text>
        <TextInput
          nativeID="crypto-usdt-inr"
          value={rate}
          onChangeText={setRate}
          keyboardType="decimal-pad"
          placeholder="The rate you would get"
          aria-label="Rupees for One USDT"
          className="font-mono text-base text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper"
          style={{ maxWidth: 220 }}
        />
      </View>
      <View className="mt-3 rounded-xl border border-ink/10 bg-paper px-3.5 py-2.5">
        <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1">
          Will save {data.items.length} coins for {parsed.owner}, as of {parsed.asOf}
        </Text>
        <Text className="font-body text-xs text-ink">
          {total.toLocaleString('en-IN', { maximumFractionDigits: 2 })} USDT{usdtInr ? `, ${formatCurrency(total * usdtInr)}` : ''}. Replaces the coins stored for {parsed.owner}.
        </Text>
        {gone.length ? <Text className="font-body text-xs text-mustard">Will be removed (not in this file): {gone.join(', ')}</Text> : null}
        {recheck.length ? <Text className="font-body text-xs text-mustard">Quantity changed, so check the invested amount: {recheck.join(', ')}</Text> : null}
        {changes.map((c) => (
          <View key={c.asset} className="flex-row items-center justify-between gap-3 py-1 border-t border-ink/10 mt-1">
            <Text className="font-body text-xs text-ink flex-1">{c.asset}</Text>
            <Text className="font-mono text-xs text-muted-text">{quantity(c.prevQty)}</Text>
            <Text className="font-mono text-xs text-muted-text">→</Text>
            <Text className="font-mono-bold text-xs text-ink">{quantity(c.qty)}</Text>
          </View>
        ))}
      </View>
      <Pressable onPress={handleConfirm} disabled={saving || !usdtInr} accessibilityRole="button" className="self-start mt-3 min-h-9 px-3.5 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50">
        {saving ? <ActivityIndicator color="white" /> : <Text className="font-body-semibold text-xs text-white">Confirm Import</Text>}
      </Pressable>
    </View>
  );
}
