import { useState } from 'react';
import { Text, Pressable } from 'react-native';
import { savePortfolioList } from '../lib/firebase';
import { settleOrHandOff } from '../lib/saveHandoff';
import { confirmAsync, notify } from '../lib/dialogs';
import { reportError } from '../lib/errorReporting';
import { markPaid, undoPaid } from '../lib/insurance';
import { formatShortDate } from '../lib/portfolio';

// Records that a premium has been paid (or takes that back). It only notes it here; nothing is paid by the app.
export default function PortfolioPaidButton({ items, id, date, undo = false }) {
  const [saving, setSaving] = useState(false);
  const name = items.find((p) => p.id === id)?.name || 'This policy';
  const when = `${formatShortDate(date)} ${date.slice(0, 4)}`;

  async function press() {
    const ok = await confirmAsync({
      destructive: false,
      ...(undo
        ? { title: 'Undo Paid?', message: `${name}: the premium of ${when} will count as unpaid again.`, confirmLabel: 'Undo' }
        : { title: 'Mark as Paid?', message: `${name}: the premium due ${when}. This only records it; no money moves.`, confirmLabel: 'Yes, Paid' }),
    });
    if (!ok) return;
    setSaving(true);
    const next = undo ? undoPaid(items, id) : markPaid(items, id, date);
    const outcome = await settleOrHandOff(savePortfolioList('insurance', next), (err) => reportError(err, 'The premium did not save'));
    setSaving(false);
    if (outcome.status === 'error') notify('Could not save', outcome.error?.message || String(outcome.error));
  }

  return (
    <Pressable onPress={press} disabled={saving} accessibilityRole="button" className="self-start min-h-9 px-3.5 rounded-lg border border-ink/15 bg-paper-card items-center justify-center disabled:opacity-50">
      <Text className="font-body-semibold text-xs text-ink">{undo ? `Undo Paid (${when})` : 'Mark as Paid'}</Text>
    </Pressable>
  );
}
