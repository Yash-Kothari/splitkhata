import { useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator, ScrollView } from 'react-native';
import { notify, confirmAsync } from '../lib/dialogs';
import * as ImagePicker from 'expo-image-picker';
import Card from './Card';
import EntryFormFields from './EntryFormFields';
import { useEntryForm } from '../lib/useEntryForm';
import { FEATURES, IS_SHARED_EDITION } from '../lib/edition';
import { usePeople } from '../lib/PeopleContext';
import { addExpenseWithCard, addExpensesBatch, generateStructured, extractReceiptFromImage } from '../lib/firebase';
import { settleOrHandOff } from '../lib/saveHandoff';
import { reportError } from '../lib/errorReporting';
import {
  isStatementOnlyCard,
  parseCustomShares,
  DEFAULT_PERSONS as PERSONS,
  DEFAULT_CATEGORIES,
  DEFAULT_TRAVEL_CATEGORIES,
  todayISO,
  isValidISODate,
  addMonthsToDateISO,
  splitAmountEvenly,
  generateGroupId,
  buildQuickAddPrompt,
  buildQuickAddSchema,
  buildCategorySuggestionPrompt,
  buildCategorySuggestionSchema,
  buildReceiptExtractionPrompt,
  buildReceiptExtractionSchema,
  rankCardsForEntry,
  getRecentCombinations,
  suggestFromNote,
  inferCardRewardFields,
  buildPointsRedemptionTxn,
  resolveStrategyParamsForDate,
  formatCurrency,
  findPossibleDuplicateEntry,
  parseTagsInput,
  splitFieldsToSave,
} from '../lib/utils';
import { shadowStyle } from '../lib/shadow';

// Add Entry. The fields themselves, their defaults and their validation are the
// same ones Edit Entry uses (useEntryForm + EntryFormFields); what lives here is
// only what belongs to creating an entry: Recent chips, Quick Add / receipt
// scan, the "as before" suggestion, the card and cash hints, installments, and
// the save (which also creates the linked card transaction).
export default function AddEntryForm({
  deviceName,
  onSaveError,
  ledger = 'household',
  tripName = '',
  tripId = '',
  dbCategories,
  dbMembers = [],
  currentCurrency = 'INR',
  tripCurrencies = null,
  instruments: instrumentsProp,
  tripEntries = [],
  cashMovements = [],
  cashBalances = null,
  creditCards = [],
  cardTransactions = [],
  recentEntries = [],
}) {
  const isTravel = ledger === 'travel';
  const categories =
    dbCategories && dbCategories.length > 0 ? dbCategories : isTravel ? DEFAULT_TRAVEL_CATEGORIES : DEFAULT_CATEGORIES;
  const membersList = dbMembers && dbMembers.length > 0 ? dbMembers : PERSONS;
  const { label } = usePeople();

  const [splitAcrossMonths, setSplitAcrossMonths] = useState(false);
  const [monthsCount, setMonthsCount] = useState('6');
  const f = useEntryForm({
    ledger,
    categories,
    members: membersList,
    instruments: instrumentsProp,
    creditCards,
    cardTransactions,
    currentCurrency,
    tripCurrencies,
    tripEntries,
    cashMovements,
    recentEntries,
    deviceName,
    extraMoreOpen: splitAcrossMonths,
    noInternational: splitAcrossMonths,
  });
  const { payer, category, splitType, owedBy, splitAmong, customShares, date, note, paymentMethod, selectedInstrument } = f;

  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [aiToolsOpen, setAiToolsOpen] = useState(false);
  const [quickAddText, setQuickAddText] = useState('');
  const [quickAddStatus, setQuickAddStatus] = useState({ state: 'idle', error: '' });
  const [suggestingCategory, setSuggestingCategory] = useState(false);
  const [categorySuggestError, setCategorySuggestError] = useState('');
  const [receiptStatus, setReceiptStatus] = useState({ state: 'idle', error: '' });

  // Which tracked card would earn the most on this specific entry, right
  // where the amount/category are being typed - the reward engine already
  // models every card's real terms, this just surfaces it at the moment
  // it's actually useful instead of only in the Cards tab after the fact.
  const rankedCards = useMemo(
    () =>
      rankCardsForEntry(
        creditCards,
        cardTransactions,
        // A refund earns nothing, so no card is ranked for it.
        f.isRefund ? 0 : Math.abs(f.amountValue || 0),
        category,
        date,
        f.effectiveTravelMultiplier ? { cardId: f.selectedCardId, multiplier: f.effectiveTravelMultiplier } : null,
        { bookings: !isTravel, international: f.international },
      ),
    [creditCards, cardTransactions, f.amountValue, f.isRefund, category, date, f.effectiveTravelMultiplier, f.selectedCardId, isTravel, f.international],
  );

  // Real household spending repeats far more than a blank form assumes -
  // one tap on a recent combination fills category/payer/payment method,
  // leaving only the amount to type.
  // Shared edition: no chip for someone who is no longer in the group.
  const recentCombinations = useMemo(
    () => getRecentCombinations(recentEntries).filter((combo) => !IS_SHARED_EDITION || membersList.includes(combo.payer)),
    [recentEntries, membersList],
  );
  // "Uber" typed -> what earlier "Uber" entries used, as a tap-to-apply chip.
  // Never applied on its own: category drives card rewards and budgets.
  const noteSuggestion = useMemo(() => {
    const suggestion = suggestFromNote(recentEntries, note);
    if (!suggestion || !categories.includes(suggestion.category)) return null;
    const method = suggestion.paymentMethod && f.paymentMethodOptions.includes(suggestion.paymentMethod) ? suggestion.paymentMethod : null;
    return suggestion.category === category && (!method || method === paymentMethod) ? null : { ...suggestion, paymentMethod: method };
  }, [recentEntries, note, category, paymentMethod, categories, f.paymentMethodOptions]);
  function applyRecentCombination(combo) {
    f.setCategory(combo.category);
    f.setPayer(combo.payer);
    if (combo.paymentMethod) f.handlePaymentMethodChange(combo.paymentMethod);
    // Same people as that combination's last shared entry (a subset, or everyone).
    if (combo.splitAmong !== undefined) f.setSplitAmong(combo.splitAmong || membersList);
  }

  // Pre-fills the form from a casual sentence - never submits on its own.
  // The user still reviews every field and taps Add to Ledger themselves,
  // same as if they'd typed it all by hand.
  async function handleQuickAdd() {
    const text = quickAddText.trim();
    // The keyboard's return key also calls this - ignore it while a request is
    // already running, or repeated presses fired duplicate AI calls.
    if (!text || quickAddStatus.state === 'loading') return;
    setQuickAddStatus({ state: 'loading', error: '' });
    try {
      const schema = buildQuickAddSchema({
        categories,
        members: membersList,
        paymentMethods: f.paymentMethodOptions,
        isTravel,
      });
      const prompt = buildQuickAddPrompt(text, { members: membersList, today: todayISO() });
      const parsed = await generateStructured(prompt, schema);

      f.setAmount(String(parsed.amount ?? ''));
      if (parsed.category && categories.includes(parsed.category)) f.setCategory(parsed.category);
      if (parsed.payer && membersList.includes(parsed.payer)) f.setPayer(parsed.payer);
      if (parsed.splitType) f.setSplitType(parsed.splitType);
      if (parsed.splitType === 'custom' && Array.isArray(parsed.splitShares)) {
        f.setSplitMode('amount'); // the AI lists each person's amount
        f.setCustomShares(
          Object.fromEntries(
            parsed.splitShares.filter((s) => membersList.includes(s.person) && Number(s.amount) > 0).map((s) => [s.person, String(s.amount)]),
          ),
        );
      }
      if (parsed.splitType === 'owed' && parsed.owedBy && membersList.includes(parsed.owedBy)) {
        f.setOwedBy(parsed.owedBy);
      }
      if (parsed.note) f.setNote(parsed.note);
      if (parsed.date && isValidISODate(parsed.date)) f.setDate(parsed.date);
      if (parsed.paymentMethod && f.paymentMethodOptions.includes(parsed.paymentMethod)) {
        f.handlePaymentMethodChange(parsed.paymentMethod);
      }

      setQuickAddStatus({ state: 'done', error: '' });
      setQuickAddText('');
    } catch (err) {
      setQuickAddStatus({ state: 'error', error: err?.message || 'Could not parse that.' });
    }
  }

  // Fills in amount/category/date/note from a photo - payer and split type
  // are left alone since a receipt can't tell you who paid or how you're
  // splitting it.
  async function handleScanReceipt() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      notify('Camera access needed', 'Allow camera access to scan a receipt.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      base64: true,
      quality: 0.7,
      mediaTypes: ['images'],
    });
    if (result.canceled || !result.assets?.[0]?.base64) return;

    setReceiptStatus({ state: 'loading', error: '' });
    try {
      const asset = result.assets[0];
      const parsed = await extractReceiptFromImage(
        asset.base64,
        asset.mimeType || 'image/jpeg',
        buildReceiptExtractionPrompt(categories, todayISO()),
        buildReceiptExtractionSchema(categories),
      );

      if (parsed.amount) f.setAmount(String(parsed.amount));
      if (parsed.category && categories.includes(parsed.category)) f.setCategory(parsed.category);
      if (parsed.date && isValidISODate(parsed.date)) f.setDate(parsed.date);
      if (parsed.note) f.setNote(parsed.note);

      setReceiptStatus({ state: 'done', error: '' });
    } catch (err) {
      setReceiptStatus({ state: 'error', error: err?.message || 'Could not read that receipt.' });
    }
  }

  async function handleSuggestCategory() {
    if (!note.trim()) return;
    setSuggestingCategory(true);
    setCategorySuggestError('');
    try {
      const result = await generateStructured(
        buildCategorySuggestionPrompt(note.trim(), categories),
        buildCategorySuggestionSchema(categories),
      );
      if (result.category && categories.includes(result.category)) f.setCategory(result.category);
    } catch (err) {
      setCategorySuggestError(err?.message || 'Could not suggest a category.');
    } finally {
      setSuggestingCategory(false);
    }
  }

  async function handleSubmit() {
    const parsed = f.amountValue;
    if (parsed == null || f.inputInvalid) return;
    if (splitType === 'owed' && (!owedBy || owedBy === payer)) {
      notify('Pick who owes', 'The person who owes must be different from who paid.');
      return;
    }

    const duplicate = findPossibleDuplicateEntry(recentEntries, { category, payer, amount: f.totalValue, date });
    if (duplicate) {
      const proceed = await confirmAsync({
        title: 'Possible duplicate',
        message: `${formatCurrency(f.totalValue)} for ${category} paid by ${label(payer)} is already logged on ${date}${duplicate.note ? ` ("${duplicate.note}")` : ''}. Add this one too?`,
        confirmLabel: 'Add anyway',
        destructive: false,
      });
      if (!proceed) return;
    }

    setSaving(true);

    const resetForm = () => {
      f.setAmount('');
      f.setRefund(false);
      f.setLocalAmount('');
      f.setRewardPoints('');
      f.setPointsEarned('');
      f.setPointsRedeemed('');
      f.setNote('');
      f.setTagsText('');
      f.setTravelMultiplier('');
      f.setDate(todayISO());
      setSplitAcrossMonths(false);
      f.setMoreToggle(null);
      f.setCustomShares({});
      f.setInternational(null);
      f.setForexPct(null);
      f.setForexMarkup(null);
      f.setForexGst(null);
      f.setSplitMode('amount');
      setMonthsCount('6');
      f.setSplitAmong(null); // back to following the last shared entry
    };

    // Wait for the server's acknowledgement only briefly - see settleOrHandOff.
    const outcome = await settleOrHandOff(doSave(), (error) => {
      onSaveError?.(error);
      notify('Could not save', error?.message || String(error));
    });

    setSaving(false);
    if (outcome.status === 'error') {
      onSaveError?.(outcome.error);
      notify('Could not save', outcome.error?.message || String(outcome.error));
      return;
    }
    resetForm();
  }

  async function doSave() {
    const parsed = f.amountValue;
    const trimmedNote = note.trim();
    const tags = parseTagsInput(f.tagsText);
    const months = !isTravel && splitAcrossMonths ? Math.max(2, Math.min(36, Math.round(Number(monthsCount)) || 2)) : 1;
    const parsedLocal = isTravel && f.localAmount ? f.localValue : null;
    const parsedPoints = isTravel ? f.pointsValue : null;
    const splitFields = splitFieldsToSave(splitType, splitAmong, membersList, { pinNames: IS_SHARED_EDITION });
    const { cardSkipped, effectiveTravelMultiplier } = f;

    if (months > 1) {
      const installmentAmounts = splitAmountEvenly(parsed, months);
      const installmentGroupId = generateGroupId('inst');
      const installments = Array.from({ length: months }, (_, i) => ({
        amount: installmentAmounts[i],
        payer,
        category,
        split: splitType !== 'personal',
        splitType,
        owedBy: splitType === 'owed' ? owedBy : null,
        ...splitFields,
        splitShares: splitType === 'custom' ? parseCustomShares(customShares) : null,
        splitMode: splitType === 'custom' && f.splitMode === 'ratio' ? 'ratio' : null,
        note: trimmedNote ? `${trimmedNote} (${i + 1}/${months})` : `Installment ${i + 1}/${months}`,
        tags,
        date: addMonthsToDateISO(date, i),
        ledger,
        tripId: isTravel ? tripId : null,
        paymentMethod: paymentMethod || null,
        paymentInstrumentId: selectedInstrument?.id || null,
        paymentType: selectedInstrument?.type || null,
        deviceName: deviceName || payer,
        skipCardTracking: cardSkipped || null,
        installmentGroupId,
        installmentIndex: i + 1,
        installmentCount: months,
      }));
      // Each installment gets its own CardTransaction, dated and reward-computed
      // against its own month, not the purchase's original date (P1-14), and the
      // whole set is saved in one commit: the entries and their card transactions
      // together, instead of a server round trip per installment.
      const linkedCard = selectedInstrument?.cardId ? creditCards.find((c) => c.id === selectedInstrument.cardId) : null;
      // No card transaction for a ₹0 entry - there is no spend to earn on.
      const matchedCard = isStatementOnlyCard(linkedCard) || parsed === 0 || cardSkipped ? null : linkedCard;
      let cardTransactions = [];
      if (matchedCard) {
        try {
          cardTransactions = installments.map((inst) => ({
            cardId: matchedCard.id,
            amount: inst.amount,
            date: inst.date,
            description: inst.note || inst.category,
            ...inferCardRewardFields(
              matchedCard,
              inst.category,
              resolveStrategyParamsForDate(matchedCard.strategyParamsHistory, inst.date),
              effectiveTravelMultiplier,
              { bookings: !isTravel, date: inst.date },
            ),
          }));
        } catch (err) {
          cardTransactions = [];
          reportError(err, 'Saved the installments, but could not link them to the card');
        }
      }
      await addExpensesBatch(installments, cardTransactions);
    } else {
      const entry = {
        amount: parsed,
        payer,
        category,
        split: splitType !== 'personal',
        splitType,
        owedBy: splitType === 'owed' ? owedBy : null,
        ...splitFields,
        splitShares: splitType === 'custom' ? parseCustomShares(customShares) : null,
        splitMode: splitType === 'custom' && f.splitMode === 'ratio' ? 'ratio' : null,
        note: trimmedNote,
        tags,
        date,
        ledger,
        tripId: isTravel ? tripId : null,
        paymentMethod: paymentMethod || null,
        paymentInstrumentId: selectedInstrument?.id || null,
        paymentType: selectedInstrument?.type || null,
        localAmount: parsedLocal,
        localCurrency: parsedLocal != null ? f.localCurrency : null,
        rewardPoints: parsedPoints,
        paidWithPoints: f.asRedemption || null,
        skipCardTracking: cardSkipped || null,
        deviceName: deviceName || payer,
      };
      const { forex, ...charged } = f.forexFields(entry.splitShares);
      if (forex) Object.assign(entry, charged, { forex });

      // When the payment method names a tracked card, the card transaction is
      // created in the same commit as the expense - one form, two records,
      // joined by id, in one round trip - instead of making that a second,
      // separate act of discipline in the Cards tab. A statement-only card
      // tracks just its statement amounts - copying every entry would double-count them.
      const linkedCard = selectedInstrument?.cardId ? creditCards.find((c) => c.id === selectedInstrument.cardId) : null;
      // Paid with points: the card gets a points-out record (never a purchase), even for a ₹0 entry.
      const matchedCard = f.asRedemption ? linkedCard : isStatementOnlyCard(linkedCard) || parsed === 0 || cardSkipped ? null : linkedCard;
      let cardTransaction = null;
      if (matchedCard) {
        try {
          const params = resolveStrategyParamsForDate(matchedCard.strategyParamsHistory, date);
          cardTransaction = f.asRedemption
            ? buildPointsRedemptionTxn(matchedCard, { points: f.cardRedeemed, date, description: trimmedNote || category, category })
            : {
                cardId: matchedCard.id,
                amount: parsed,
                date,
                description: trimmedNote || category,
                ...(forex ? { forex: { pct: forex.pct, markup: forex.markup, gst: forex.gst } } : {}),
                ...inferCardRewardFields(matchedCard, category, params, effectiveTravelMultiplier, { bookings: !isTravel, date }),
                // Part paid with points: the same card line also takes the points out. Points earned stay on the entry only, because
                // the card works out its own earnings.
                ...(f.cardRedeemed ? { pointsRedeemed: f.cardRedeemed } : {}),
              };
        } catch (err) {
          // Working out the card side failed: still save the expense.
          reportError(err, 'Saved the entry, but could not link it to the card');
        }
      }
      await addExpenseWithCard(entry, cardTransaction);
    }
  }

  // The cash left in the currency being entered (each currency is its own pool of cash).
  const cashBalance = cashBalances ? cashBalances[f.localCurrency] ?? 0 : null;
  const cashHint =
    isTravel && cashBalance != null && selectedInstrument?.type === 'cash'
      ? (() => {
          const afterThis = cashBalance - (f.localValue || 0);
          return (
            <Text className={`font-mono-bold text-xs mt-2 ${afterThis < 0 ? 'text-stamp-red' : 'text-ledger-green'}`}>
              💵 Cash left: {f.localCurrency} {cashBalance.toFixed(2)}
              {f.localValue ? ` → ${afterThis.toFixed(2)} after this` : ''}
            </Text>
          );
        })()
      : null;

  const cardHint =
    rankedCards.length > 0 && !f.asRedemption
      ? (() => {
          // Caps are shown for the card actually being paid with (the top-ranked
          // one only when paying with cash/UPI), each labelled, and as they'd
          // stand after this entry is logged.
          const capCard = rankedCards.find((r) => r.card.id === f.selectedCardId) || rankedCards[0];
          const periodWord = { day: 'today', cycle: 'this cycle', month: 'this month' };
          const capText = (c) =>
            `${c.label} ${c.unit === 'points' ? `${Math.round(c.remaining).toLocaleString('en-IN')} pts` : formatCurrency(c.remaining)} left ${periodWord[c.capPeriod] || 'this month'}`;
          return (
            <Text className="font-body text-2xs text-muted-text mt-2">
              💳{' '}
              {rankedCards
                .map((r) => `${r.card.name || r.card.id} → ${r.unit === 'points' ? `${Math.round(r.earned).toLocaleString('en-IN')} pts` : formatCurrency(r.earned)}`)
                .join('. ')}
              {capCard.capStatus.length > 0
                ? `. ${capCard.card.name || capCard.card.id} after this entry: ${capCard.capStatus.map(capText).join(', ')}.`
                : ''}
            </Text>
          );
        })()
      : null;

  const noteChip = noteSuggestion ? (
    <Pressable
      onPress={() => {
        f.setCategory(noteSuggestion.category);
        if (noteSuggestion.paymentMethod) f.handlePaymentMethodChange(noteSuggestion.paymentMethod);
      }}
      className="self-start mt-1.5 min-h-8 px-3 rounded-full border border-ledger-green/40 bg-ledger-green/10 items-center justify-center"
    >
      <Text className="font-body-semibold text-xs text-ledger-green">
        💡 {noteSuggestion.category}
        {noteSuggestion.paymentMethod ? ` · ${noteSuggestion.paymentMethod}` : ''} (as before)
      </Text>
    </Pressable>
  ) : null;

  const splitAcrossMonthsBox = !isTravel ? (
    <View className="rounded-xl border border-ink/10 bg-paper/60 px-3.5 py-3 mt-3">
      <Pressable onPress={() => setSplitAcrossMonths((v) => !v)} className="flex-row items-center gap-2.5">
        <View
          className={`w-4 h-4 rounded border items-center justify-center ${
            splitAcrossMonths ? 'bg-ledger-green border-ledger-green' : 'border-ink/30 bg-paper'
          }`}
        >
          {splitAcrossMonths && <Text className="text-white text-xs">✓</Text>}
        </View>
        <Text className="font-body-semibold text-sm text-ink flex-1">Split Across Multiple Months</Text>
      </Pressable>
      <Text className="font-body text-2xs text-muted-text mt-1 ml-7">
        For lump-sum payments that cover several months - spreads the amount evenly across one entry per month.
      </Text>

      {splitAcrossMonths && (
        <View className="mt-3 ml-7 max-w-[8rem]">
          <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1">Number of Months</Text>
          <TextInput
            value={monthsCount}
            onChangeText={setMonthsCount}
            keyboardType="number-pad"
            className="font-body-medium text-sm text-ink border border-ink/15 rounded-xl px-3 py-2 bg-paper shadow-2xs"
          />
          {Math.abs(f.amountValue || 0) > 0 && (
            <Text className="font-body text-2xs text-muted-text mt-1">
              ~{(Math.abs(f.amountValue) / Math.max(2, Math.min(36, Math.round(Number(monthsCount)) || 2))).toFixed(2)} / month
            </Text>
          )}
        </View>
      )}
    </View>
  ) : null;

  return (
    <Card className="p-4 mb-4">
      <Pressable onPress={() => setExpanded((v) => !v)} className="flex-row items-center justify-between">
        <Text className="font-display text-lg text-ink">
          Add Entry{isTravel && tripName ? ` (${tripName})` : ''}
        </Text>
        <View className="px-2.5 py-1 rounded-md bg-paper border border-ink/10">
          <Text className="font-body-semibold text-xs text-muted-text">{expanded ? 'Collapse' : 'Expand'}</Text>
        </View>
      </Pressable>

      {expanded && (
        <View className="mt-3">
          {recentCombinations.length > 0 && (
            <View className="mb-3">
              <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1.5">Recent</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {recentCombinations.map((c) => (
                  <Pressable
                    key={`${c.category}|${c.payer}|${c.paymentMethod}`}
                    onPress={() => applyRecentCombination(c)}
                    className="min-h-9 px-3 rounded-full border border-ink/15 bg-paper items-center justify-center flex-row"
                  >
                    <Text className="font-body-medium text-xs text-ink">
                      {c.category} · {label(c.payer)}
                      {c.paymentMethod ? ` · ${c.paymentMethod}` : ''}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Quick Add and receipt scan are occasional tools, not core to
              every entry - collapsed by default behind one affordance
              instead of always occupying the top of the form. */}
          {!FEATURES.ai ? null : !aiToolsOpen ? (
            <Pressable
              onPress={() => setAiToolsOpen(true)}
              className="rounded-xl border border-ledger-green/20 bg-ledger-green/5 px-3.5 py-2.5 mb-3 flex-row items-center justify-center"
            >
              <Text className="font-body-semibold text-xs text-ledger-green">✨ Quick Add / 📷 Scan Receipt</Text>
            </Pressable>
          ) : (
            <>
              <View className="rounded-xl border border-ledger-green/20 bg-ledger-green/5 px-3.5 py-3 mb-3">
                <View className="flex-row items-center justify-between gap-2 mb-1">
                  <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text">
                    ✨ Quick Add - describe it in a sentence
                  </Text>
                  <Pressable onPress={() => setAiToolsOpen(false)} hitSlop={6}>
                    <Text className="font-body-semibold text-2xs text-muted-text">Hide</Text>
                  </Pressable>
                </View>
                <View className="flex-row gap-2">
                  <TextInput
                    value={quickAddText}
                    onChangeText={setQuickAddText}
                    onSubmitEditing={handleQuickAdd}
                    returnKeyType="done"
                    placeholder="e.g. 1200 dinner with Kruti last night"
                    className="flex-1 font-body-medium text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper shadow-2xs"
                  />
                  <Pressable
                    onPress={handleQuickAdd}
                    disabled={!quickAddText.trim() || quickAddStatus.state === 'loading'}
                    className="shrink-0 min-h-11 px-4 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50"
                  >
                    {quickAddStatus.state === 'loading' ? (
                      <ActivityIndicator color="white" />
                    ) : (
                      <Text className="font-body-semibold text-sm text-white">Parse</Text>
                    )}
                  </Pressable>
                </View>
                {quickAddStatus.state === 'done' && (
                  <Text className="font-body text-2xs text-ledger-green mt-1.5">Filled in below - review and Add to Ledger.</Text>
                )}
                {quickAddStatus.state === 'error' && (
                  <Text className="font-body text-2xs text-stamp-red mt-1.5">{quickAddStatus.error}</Text>
                )}
              </View>

              <View className="rounded-xl border border-ledger-green/20 bg-ledger-green/5 px-3.5 py-3 mb-3">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text flex-1">
                    📷 Scan a receipt to auto-fill
                  </Text>
                  <Pressable
                    onPress={handleScanReceipt}
                    disabled={receiptStatus.state === 'loading'}
                    className="shrink-0 min-h-9 px-3.5 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50"
                  >
                    {receiptStatus.state === 'loading' ? (
                      <ActivityIndicator color="white" size="small" />
                    ) : (
                      <Text className="font-body-semibold text-xs text-white">Take Photo</Text>
                    )}
                  </Pressable>
                </View>
                {receiptStatus.state === 'done' && (
                  <Text className="font-body text-2xs text-ledger-green mt-1.5">Filled in below - review and Add to Ledger.</Text>
                )}
                {receiptStatus.state === 'error' && (
                  <Text className="font-body text-2xs text-stamp-red mt-1.5">{receiptStatus.error}</Text>
                )}
              </View>
            </>
          )}

          <EntryFormFields
            f={f}
            categories={categories}
            members={membersList}
            currentCurrency={currentCurrency}
            categoryLabelExtra={
              FEATURES.ai && note.trim() ? (
                <Pressable onPress={handleSuggestCategory} disabled={suggestingCategory} hitSlop={6}>
                  <Text className="font-body-semibold text-2xs text-ledger-green">
                    {suggestingCategory ? 'Suggesting...' : '✨ Suggest'}
                  </Text>
                </Pressable>
              ) : null
            }
            categoryError={categorySuggestError}
            noteExtra={noteChip}
            afterFields={
              <>
                {cashHint}
                {cardHint}
              </>
            }
            moreExtra={splitAcrossMonthsBox}
          />

          <Pressable
            onPress={handleSubmit}
            disabled={saving || !f.amount || f.customSplitInvalid || f.inputInvalid}
            className={`mt-3 min-h-11 rounded-xl bg-ledger-green items-center justify-center ${!saving && (!f.amount || f.customSplitInvalid || f.inputInvalid) ? 'opacity-40' : ''}`}
            style={shadowStyle({ color: '#000000', x: 0, y: 1, blur: 2, opacity: 0.05 })}
          >
            {saving ? <ActivityIndicator color="white" /> : <Text className="font-body-semibold text-sm text-white">Add to Ledger</Text>}
          </Pressable>
        </View>
      )}
    </Card>
  );
}
