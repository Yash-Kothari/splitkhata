import { useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';
import PortfolioShell from './PortfolioShell';
import PickerField from './PickerField';
import DateField from './DateField';
import PortfolioPills from './PortfolioPills';
import { savePortfolioNetWorth } from '../lib/firebase';
import { settleOrHandOff } from '../lib/saveHandoff';
import { confirmAsync, notify } from '../lib/dialogs';
import { reportError } from '../lib/errorReporting';
import { formatCurrency, todayISO } from '../lib/utils';
import { formatShortDate } from '../lib/portfolio';
import { KINDS, MONTHLY_KINDS, kindLabel, checkItem, itemValue, computeNetWorth, findSchemes, latestMonthly, monthlyOn } from '../lib/netWorth';
import useAssetPrices from '../lib/useAssetPrices';

const input = 'font-mono text-base text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper';
const label = 'font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1';
const button = 'min-h-10 px-3.5 rounded-lg items-center justify-center';

function Field({ title, value, onChange, placeholder, numeric = true }) {
  return (
    <View>
      <Text className={label}>{title}</Text>
      <TextInput nativeID={`networth-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} value={value} onChangeText={onChange} keyboardType={numeric ? 'decimal-pad' : 'default'} placeholder={placeholder} aria-label={title} className={input} />
    </View>
  );
}

const newId = () => `nw_${Date.now().toString(36)}`;
const text = (n) => (n == null ? '' : String(n));
const draftOf = (item) => ({
  ...item,
  amount: text(item.amount),
  monthly: latestMonthly(item) || item.changes?.length ? text(latestMonthly(item)) : '',
  monthlyFrom: todayISO(),
  grams: text(item.grams),
  rate: text(item.rate),
  paid: text(item.paid),
  interest: text(item.interest),
  emi: text(item.emi),
  holdings: (item.holdings || []).map((h) => ({ ...h, units: String(h.units) })),
});
const blank = (owner) => ({ id: null, kind: 'epf', name: '', owner, asOf: todayISO(), amount: '', monthly: '', grams: '', rate: '', paid: '', interest: '', emi: '', maturity: '', holdings: [] });

// NPS: units per scheme from the CRA statement, each found by typing part of its name.
function Holdings({ holdings, schemes, navs, onChange }) {
  const [search, setSearch] = useState('');
  const found = findSchemes(schemes, search);
  const price = (scheme) => (navs?.[scheme] ? ` · ₹${navs[scheme]} a unit` : '');
  const set = (i, patch) => onChange(holdings.map((h, n) => (n === i ? { ...h, ...patch } : h)));
  return (
    <View className="gap-2">
      {holdings.map((h, i) => (
        <View key={h.scheme} className="gap-1">
          <Text className="font-body text-xs text-ink">{h.name}</Text>
          <View className="flex-row items-center gap-2">
            <TextInput nativeID={`nps-units-${h.scheme}`} value={h.units} onChangeText={(units) => set(i, { units })} keyboardType="decimal-pad" placeholder="Units" aria-label={`Units of ${h.name}`} className={`${input} flex-1`} />
            <Pressable onPress={() => onChange(holdings.filter((_, n) => n !== i))} accessibilityRole="button" className={`${button} border border-ink/15`}>
              <Text className="font-body-semibold text-xs text-stamp-red">Remove</Text>
            </Pressable>
          </View>
        </View>
      ))}
      <Field title="Find a Scheme" value={search} onChange={setSearch} numeric={false} placeholder="For example: HDFC E Tier I" />
      {found.slice(0, 8).map(([scheme, name]) => (
        <Pressable
          key={scheme}
          onPress={() => {
            if (!holdings.some((h) => h.scheme === scheme)) onChange([...holdings, { scheme, name, units: '' }]);
            setSearch('');
          }}
          accessibilityRole="button"
          className="px-3 py-2 rounded-lg border border-ink/15 bg-paper-card"
        >
          <Text className="font-body text-xs text-ink">{name}{price(scheme)}</Text>
        </Pressable>
      ))}
      {found.length > 8 ? <Text className="font-body text-2xs text-muted-text">{found.length - 8} more: add another word to narrow it down.</Text> : null}
      {search.trim() && schemes && !found.length ? <Text className="font-body text-2xs text-muted-text">No scheme matches that.</Text> : null}
      {!schemes ? <Text className="font-body text-2xs text-muted-text">Loading the scheme list…</Text> : null}
    </View>
  );
}

// Settings page: the balances Net Worth cannot work out by itself. The form opens under the list, where it was asked for.
export default function PortfolioNetWorthEditor({ doc, rows, crypto = [], people }) {
  const [draft, setDraft] = useState(null);
  const [byUnits, setByUnits] = useState(true);
  const [saving, setSaving] = useState(false);
  const items = doc?.items || [];
  const isNps = draft?.kind === 'nps';
  const prices = useAssetPrices({ gold: draft?.kind === 'gold' || items.some((i) => i.kind === 'gold'), nps: isNps || items.some((i) => i.holdings?.length), schemes: isNps && byUnits });
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const today = todayISO();

  // The whole list is written, with today's totals per person so the card can say how far it has moved.
  async function write(next) {
    const n = computeNetWorth({ items: next, rows, crypto, prices, today });
    const totals = Object.fromEntries(people.map((p) => [p, Math.round(n.byOwner[p] || 0)]));
    setSaving(true);
    const outcome = await settleOrHandOff(savePortfolioNetWorth({ items: next, log: { ...(doc?.log || {}), [today]: totals } }), (err) => reportError(err, 'Net worth did not save'));
    setSaving(false);
    if (outcome.status === 'error') {
      notify('Could not save', outcome.error?.message || String(outcome.error));
      return false;
    }
    return true;
  }

  // The entry being edited, for what its monthly amount was.
  const editing = draft ? items.find((i) => i.id === draft.id && i.kind === draft.kind) || null : null;
  const amountChanged = editing && Number(String(draft.monthly || '').replace(/[\s,]/g, '') || 0) !== latestMonthly(editing);
  const date = (iso) => `${formatShortDate(iso)} ${iso.slice(0, 4)}`;

  async function handleSave() {
    const previous = items.find((i) => i.id === draft.id) || null;
    if (draft.kind === 'gold' && !prices.gold && !prices.failed.includes('gold') && Number(previous?.rate) !== Number(draft.rate)) {
      notify('One moment', "Today's gold price is still loading. Save again in a few seconds.");
      return;
    }
    if (isNps && byUnits && !draft.holdings?.length) {
      notify('Check the entry', 'Find and add at least one scheme, or switch to Balance.');
      return;
    }
    const checked = checkItem(
      { ...draft, id: draft.id || newId(), holdings: isNps && byUnits ? draft.holdings : [] },
      { prices, previous, today },
    );
    if (!checked.ok) {
      notify('Check the entry', checked.error);
      return;
    }
    const next = previous ? items.map((i) => (i.id === previous.id ? checked.item : i)) : [...items, checked.item];
    if (await write(next)) setDraft(null);
  }

  async function handleRemove(item) {
    if (!(await confirmAsync({ title: `Remove ${item.name}?`, message: 'It leaves your net worth.', confirmLabel: 'Remove' }))) return;
    if ((await write(items.filter((i) => i.id !== item.id))) && draft?.id === item.id) setDraft(null);
  }

  const open = (item) => {
    setByUnits(item ? Boolean(item.holdings?.length) || item.kind !== 'nps' : true);
    setDraft(item ? draftOf(item) : blank(people[0]));
  };

  return (
    <PortfolioShell variant="settings" title="Net Worth" subtitle="Balances outside your funds, stocks and crypto. Update them when a statement arrives.">
      {items.length === 0 ? <Text className="font-body text-xs text-muted-text">Nothing added yet.</Text> : null}
      {items.map((item) => (
        <View key={item.id} className="flex-row items-center gap-2 border-b border-ink/10 pb-2">
          <View className="flex-1 min-w-0">
            <Text className="font-body text-sm text-ink">{item.name}</Text>
            <Text className="font-body text-2xs text-muted-text">
              {[item.owner, formatCurrency(itemValue(item, prices, today).value), `${formatShortDate(item.asOf)} ${item.asOf.slice(0, 4)}`].join(' · ')}
            </Text>
          </View>
          <Pressable onPress={() => open(item)} accessibilityRole="button" className={`${button} border border-ink/15`}>
            <Text className="font-body-semibold text-xs text-ink">Edit</Text>
          </Pressable>
          <Pressable onPress={() => handleRemove(item)} disabled={saving} accessibilityRole="button" className={`${button} border border-ink/15`}>
            <Text className="font-body-semibold text-xs text-stamp-red">Remove</Text>
          </Pressable>
        </View>
      ))}
      {!draft ? (
        <Pressable onPress={() => open(null)} accessibilityRole="button" className={`${button} self-start bg-ledger-green`}>
          <Text className="font-body-semibold text-xs text-white">Add an Entry</Text>
        </Pressable>
      ) : (
        <View className="gap-2.5 pt-1">
          <PickerField label="What It Is" value={draft.kind} options={KINDS.map(([value, l]) => ({ value, label: l }))} onChange={(kind) => set({ kind })} />
          <PickerField label="Whose" value={draft.owner} options={people} onChange={(owner) => set({ owner })} />
          <Field title="Name (Optional)" value={draft.name} onChange={(name) => set({ name })} numeric={false} placeholder={kindLabel(draft.kind)} />
          {draft.kind === 'gold' ? (
            <>
              <Field title="Grams" value={draft.grams} onChange={(grams) => set({ grams })} placeholder="20" />
              <Field title="Price of One Gram Today (₹)" value={draft.rate} onChange={(rate) => set({ rate })} placeholder="Your jeweller's or bank's rate" />
              <Text className="font-body text-2xs text-muted-text">From then on the value follows the gold price. Use the rate for your purity (22K or 24K).</Text>
              <Field title="Amount Paid (₹, Optional)" value={draft.paid} onChange={(paid) => set({ paid })} placeholder="Including taxes" />
              <Text className="font-body text-2xs text-muted-text">The total for all the grams above, to show profit and loss. Add to it when you buy more.</Text>
            </>
          ) : (
            <>
              {isNps ? <PortfolioPills options={[[true, 'Units by Scheme'], [false, 'Balance']]} value={byUnits} onChange={setByUnits} /> : null}
              {isNps && byUnits ? (
                <Holdings holdings={draft.holdings || []} schemes={prices.schemes} navs={prices.nps} onChange={(holdings) => set({ holdings })} />
              ) : (
                <Field title={draft.kind === 'loan' ? 'Amount Still Owed (₹)' : 'Balance (₹)'} value={draft.amount} onChange={(amount) => set({ amount })} placeholder="0" />
              )}
              {draft.kind === 'loan' ? (
                <>
                  <Field title="Monthly Installment (EMI) (₹, Optional)" value={draft.emi} onChange={(emi) => set({ emi })} placeholder="The whole amount paid each month" />
                  <Field title="Interest Rate (% a Year, Optional)" value={draft.interest} onChange={(interest) => set({ interest })} placeholder="7.9" />
                  <Text className="font-body text-2xs text-muted-text">With both, the balance comes down by itself and the Loan Planner can work.</Text>
                </>
              ) : null}
              {draft.kind === 'fd' || draft.kind === 'ppf' ? (
                <Field title="Matures On (Optional, YYYY-MM-DD)" value={draft.maturity || ''} onChange={(maturity) => set({ maturity })} numeric={false} placeholder="2028-03-31" />
              ) : null}
              {MONTHLY_KINDS.includes(draft.kind) && !(draft.kind === 'loan' && String(draft.emi || '').trim() && String(draft.interest || '').trim()) ? (
                <Field
                  title={draft.kind === 'loan' ? 'Principal Repaid Each Month (₹, Optional)' : 'Added Each Month (₹, Optional)'}
                  value={draft.monthly}
                  onChange={(monthly) => set({ monthly })}
                  placeholder={draft.kind === 'epf' ? 'Your share plus your employer’s' : '0'}
                />
              ) : null}
              {editing?.changes?.length ? (
                <Text className="font-body text-2xs text-muted-text">
                  Now {formatCurrency(monthlyOn(editing, today))} a month. {editing.changes.map((c) => `${formatCurrency(c.amount)} from ${date(c.from)}`).join(', ')}.
                </Text>
              ) : null}
              {amountChanged && MONTHLY_KINDS.includes(draft.kind) ? (
                <View>
                  <Text className={label}>New Amount Applies From</Text>
                  <DateField value={draft.monthlyFrom} onChange={(monthlyFrom) => set({ monthlyFrom })} className={input} />
                  <Text className="font-body text-2xs text-muted-text mt-1">Months before this keep the old amount. A later date is fine: it takes over by itself.</Text>
                </View>
              ) : null}
              <View>
                <Text className={label}>Correct as Of</Text>
                <DateField value={draft.asOf} onChange={(asOf) => set({ asOf })} className={input} />
              </View>
            </>
          )}
          {prices.failed.length ? <Text className="font-body text-2xs text-mustard">A price could not be fetched. Check your connection and reopen this page.</Text> : null}
          <View className="flex-row gap-2">
            <Pressable onPress={handleSave} disabled={saving} accessibilityRole="button" className={`${button} bg-ledger-green disabled:opacity-50`}>
              {saving ? <ActivityIndicator color="white" /> : <Text className="font-body-semibold text-xs text-white">Save Entry</Text>}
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
