import { Redirect } from 'expo-router';
import { FEATURES } from '../../lib/edition';
import { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, KeyboardAvoidingView, useWindowDimensions } from 'react-native';
import {
  subscribeToExpenses,
  subscribeToTrips,
  subscribeToCashMovements,
  subscribeToCategories,
  subscribeToMembers,
  subscribeToGuests,
  subscribeToCurrencies,
  subscribeToCreditCards,
  subscribeToCardTransactions,
  deleteExpense,
  deleteCardTransaction,
  deleteCashMovementFromDb,
} from '../../lib/firebase';
import { useAuth } from '../../lib/AuthContext';
import { useJump } from '../../lib/JumpContext';
import { useUndoDelete } from '../../lib/useUndoDelete';
import { usePaymentInstruments } from '../../lib/usePaymentInstruments';
import { tripHousehold, DEFAULT_PERSONS, DEFAULT_TRAVEL_CATEGORIES, normalizeLedger, formatCurrency, memberForUser, pickDefaultTrip, computeTripCashByCurrency, getTripCurrencies, householdShareEntries } from '../../lib/utils';
import { applyCashFunding, belongsToTrip } from '../../lib/tripCash';
import { reportError } from '../../lib/errorReporting';
import AppHeader from '../../components/AppHeader';
import TripPicker from '../../components/TripPicker';
import TripSettings from '../../components/TripSettings';
import BalanceStrip from '../../components/BalanceStrip';
import BudgetAlerts from '../../components/BudgetAlerts';
import AddEntryForm from '../../components/AddEntryForm';
import EntryList from '../../components/EntryList';
import CategoryChart from '../../components/CategoryChart';
import PaymentMethodChart from '../../components/PaymentMethodChart';
import UndoToast from '../../components/UndoToast';

function TravelScreen() {
  const { user } = useAuth();
  const { pendingJump, setPendingJump } = useJump();
  const [storedTravelEntries, setStoredTravelEntries] = useState(null);
  const [trips, setTrips] = useState([]);
  const [cashMovements, setCashMovements] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_TRAVEL_CATEGORIES);
  const [members, setMembers] = useState(DEFAULT_PERSONS);
  const [guests, setGuests] = useState([]);
  const [guestRawDocs, setGuestRawDocs] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [creditCards, setCreditCards] = useState([]);
  const [cardTransactions, setCardTransactions] = useState([]);
  // The entries as the trip reads them: purchases paid from someone's own starting cash carry what counts (tripCash.js).
  const allTravelEntries = useMemo(() => applyCashFunding(storedTravelEntries, cashMovements, trips), [storedTravelEntries, cashMovements, trips]);
  const instruments = usePaymentInstruments(creditCards);

  const [pickedTripId, setSelectedTripId] = useState('');
  const [currentCurrency, setCurrentCurrency] = useState('INR');
  const [showSettings, setShowSettings] = useState(false);

  // Mirrors household.js - deleting a linked entry also deletes the card
  // transaction it created (see AddEntryForm's handleSubmit).
  async function deleteTravelEntry(id) {
    const entry = allTravelEntries?.find((e) => e.id === id);
    await deleteExpense(id);
    if (entry?.cardTransactionId) {
      try {
        await deleteCardTransaction(entry.cardTransactionId);
      } catch (err) {
        reportError(err, 'Deleted the entry, but could not remove its linked card transaction');
      }
    }
    if (entry?.cashMovementId) {
      try {
        await deleteCashMovementFromDb(entry.cashMovementId);
      } catch (err) {
        reportError(err, 'Deleted the entry, but could not remove its linked cash movement');
      }
    }
  }

  const { pendingDeletes, handleDelete, handleUndo, pendingDeleteList } = useUndoDelete(deleteTravelEntry, (err) =>
    reportError(err, 'Could not delete entry'),
  );

  useEffect(() => subscribeToExpenses('travel', setStoredTravelEntries, (err) => reportError(err, 'Could not load travel entries')), []);
  useEffect(() => subscribeToTrips(setTrips, (err) => reportError(err, 'Could not load trips')), []);
  useEffect(() => subscribeToCashMovements(setCashMovements, (err) => reportError(err, 'Could not load cash movements')), []);
  useEffect(
    () =>
      subscribeToCategories((data) => {
        if (data.travel?.length) setCategories(data.travel);
      }, (err) => reportError(err, 'Could not load categories')),
    [],
  );
  useEffect(
    () =>
      subscribeToMembers(
        (data) => data.members?.length && setMembers(data.members),
        (err) => reportError(err, 'Could not load members'),
      ),
    [],
  );
  useEffect(
    () =>
      subscribeToGuests((data) => {
        setGuests(data.guests || []);
        setGuestRawDocs(data.rawDocs || []);
      }, (err) => reportError(err, 'Could not load guests')),
    [],
  );
  useEffect(() => subscribeToCurrencies((data) => setCurrencies(data.currencies), (err) => reportError(err, 'Could not load currencies')), []);
  useEffect(() => subscribeToCreditCards(setCreditCards, (err) => reportError(err, 'Could not load credit cards')), []);
  useEffect(() => subscribeToCardTransactions(setCardTransactions, (err) => reportError(err, 'Could not load card transactions')), []);

  // Open on the trip in progress today, so it's there without picking it. A
  // finished trip is never reopened by itself - pick it from the list when you
  // want to look back. Any trip picked explicitly (the list, a search jump, a
  // new trip) takes over from this default.
  const defaultTripId = useMemo(() => pickDefaultTrip(trips)?.id || '', [trips]);
  const selectedTripId = pickedTripId || defaultTripId;
  const selectedTripObj = trips.find((t) => t.id === selectedTripId) || null;

  const tripEntries = useMemo(
    () =>
      (allTravelEntries || []).filter(
        (e) =>
          normalizeLedger(e.ledger) === 'travel' &&
          (e.tripId ? e.tripId === selectedTripId : e.tripName === selectedTripObj?.name),
      ),
    [allTravelEntries, selectedTripId, selectedTripObj],
  );

  // Cash on the trip (local currency): shown in Trip Summary and, when
  // paying with cash, in Add Entry as what it will be after this entry.
  // Cash on hand, one pool per currency the trip handles (the main one first).
  const cashByCurrency = useMemo(
    () => (selectedTripObj ? computeTripCashByCurrency(allTravelEntries || [], cashMovements, selectedTripObj.id, selectedTripObj.name, selectedTripObj.currency) : []),
    [allTravelEntries, cashMovements, selectedTripObj],
  );
  const cashBalances = useMemo(() => Object.fromEntries(cashByCurrency.map((c) => [c.currency, c.balance])), [cashByCurrency]);
  const tripCurrencies = useMemo(() => getTripCurrencies(selectedTripObj), [selectedTripObj]);

  const tripCashRecords = useMemo(
    () => cashMovements.filter((m) => selectedTripObj && belongsToTrip(m, selectedTripObj.id, selectedTripObj.name)),
    [cashMovements, selectedTripObj],
  );

  // The household on this trip: everyone, less anyone marked as not going in Trip Settings.
  const goingMembers = useMemo(() => tripHousehold(members, selectedTripObj), [members, selectedTripObj]);
  const activeMembersList = useMemo(
    () => (selectedTripObj?.guests?.length ? [...goingMembers, ...selectedTripObj.guests] : goingMembers),
    [goingMembers, selectedTripObj],
  );

  // Lets the balance charge a guest for withdrawn cash spent on them.
  const cashPeople = useMemo(() => ({ household: goingMembers, trips: selectedTripObj ? [selectedTripObj] : [] }), [goingMembers, selectedTripObj]);

  // With guests along, the totals and charts show the household's own shares, or with the switch on everyone's.
  // Budgets always count the household's, and who owes whom always counts everyone.
  const [includeGuests, setIncludeGuests] = useState(false);
  const tripGuests = selectedTripObj?.guests;
  const hasGuests = Boolean(tripGuests?.length);
  const ourShareOnly = hasGuests && !includeGuests;
  const ownShareEntries = useMemo(() => householdShareEntries(tripEntries, goingMembers, tripGuests), [tripEntries, goingMembers, tripGuests]);
  const shownEntries = ourShareOnly ? ownShareEntries : tripEntries;
  const ourShare = useMemo(() => (ourShareOnly ? { household: goingMembers, entries: ownShareEntries } : null), [ourShareOnly, goingMembers, ownShareEntries]);

  const tripRollup = selectedTripObj?.rolledUpEntryId
    ? {
        entryId: selectedTripObj.rolledUpEntryId,
        amount: selectedTripObj.rolledUpAmount,
        debtor: selectedTripObj.rolledUpDebtor,
        creditor: selectedTripObj.rolledUpCreditor,
      }
    : null;

  const [highlightEntryId, setHighlightEntryId] = useState(null);
  useEffect(() => {
    if (pendingJump?.ledger === 'travel') {
      // tripId is the real join key (P1-4); tripName is a fallback for a
      // jump to an entry the backfill hasn't tagged yet.
      if (pendingJump.tripId) {
        setSelectedTripId(pendingJump.tripId);
      } else if (pendingJump.tripName) {
        const match = trips.find((t) => t.name === pendingJump.tripName);
        if (!match) {
          if (trips.length > 0) setPendingJump(null);
          return;
        }
        setSelectedTripId(match.id);
      }
      setHighlightEntryId(pendingJump.entryId || null);
      setPendingJump(null);
    }
  }, [pendingJump, setPendingJump, trips]);

  // Above 1024px the breakdown lives in the side rail, open. On a phone it
  // sits right under Add Entry instead, folded to a one-line summary.
  const { width } = useWindowDimensions();
  const wide = width >= 1024;
  const categoryChart = selectedTripObj && (
    <CategoryChart
      entries={shownEntries}
      shareOf={ourShareOnly ? goingMembers : null}
      selectedMonth={null}
      onMonthChange={() => {}}
      availableMonths={[]}
      ledger="travel"
      budgets={selectedTripObj.categoryBudgets || {}}
      collapsible={!wide}
    />
  );

  const budgetAlerts = selectedTripObj && (
    <BudgetAlerts entries={ownShareEntries} ledger="travel" month={null} budgets={selectedTripObj.categoryBudgets || {}} />
  );
  const paymentChart = selectedTripObj && <PaymentMethodChart entries={shownEntries} ledger="travel" collapsible={!wide} />;

  return (
    <View className="flex-1 bg-paper">
      <AppHeader badge={selectedTripObj ? `✈️ ${selectedTripObj.name}` : '✈️ Travel'} />
      <KeyboardAvoidingView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <View className="px-4">
          <TripPicker
            trips={trips}
            cashMovements={cashMovements}
            entries={allTravelEntries || []}
            dbCurrencies={currencies}
            selectedTripId={selectedTripId}
            onTripSelect={setSelectedTripId}
            currentCurrency={currentCurrency}
            onCurrencyChange={setCurrentCurrency}
            onOpenSettings={() => setShowSettings(true)}
            onSaveError={(err) => reportError(err, 'Could not save')}
          />

          {/* BalanceStrip has its own internal sm:-breakpoint layout (a
              settlement form meant to spread across a wide row) that breaks
              when squeezed into the narrow lg:w-96 rail below - Tailwind's
              sm:/lg: breakpoints key off viewport width, not this
              container's actual width, so at a wide viewport they'd still
              switch it into a wide-row layout inside a box that's nowhere
              near wide enough. Kept full-width here instead, same as
              TripPicker right above it. */}
          {hasGuests && (
            <View className="flex-row self-start rounded-full border border-ink/15 bg-paper-card p-1 mb-3" accessibilityRole="tablist">
              {[[false, 'Our share'], [true, 'With guests']].map(([value, text]) => (
                <Pressable
                  key={text}
                  onPress={() => setIncludeGuests(value)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: includeGuests === value }}
                  className={`min-h-8 px-3.5 rounded-full items-center justify-center ${includeGuests === value ? 'bg-ledger-green' : ''}`}
                >
                  <Text className={`font-body-semibold text-xs ${includeGuests === value ? 'text-white' : 'text-muted-text'}`}>{text}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {selectedTripObj && allTravelEntries && (
            <BalanceStrip
              ourShare={ourShare}
              cashPeople={cashPeople}
              entries={tripEntries}
              ledger="travel"
              dbMembers={activeMembersList}
              noRollup={hasGuests || goingMembers.length < 2}
              tripName={selectedTripObj.name}
              tripId={selectedTripObj.id}
              tripRollup={tripRollup}
              cashByCurrency={cashByCurrency}
              instruments={instruments}
            />
          )}
        </View>

        {/* Two-column shell above 1024px - see household.js; on a phone the
            ledger (Add Entry + entries) stacks first, charts below. */}
        {selectedTripObj && allTravelEntries && (
          <View className="flex-col lg:flex-row" style={{ gap: 20 }}>
            <View className="lg:flex-1">
              <View className="px-4">
                <AddEntryForm
                  deviceName={memberForUser(user, goingMembers) || undefined}
                  ledger="travel"
                  tripName={selectedTripObj.name}
                  tripId={selectedTripObj.id}
                  dbCategories={categories}
                  dbMembers={activeMembersList}
                  currentCurrency={selectedTripObj.currency}
                  tripCurrencies={tripCurrencies}
                  instruments={instruments}
                  tripEntries={tripEntries}
                  cashMovements={tripCashRecords}
                  cashBalances={cashBalances}
                  creditCards={creditCards}
                  cardTransactions={cardTransactions}
                  recentEntries={tripEntries}
                />
              </View>

              <View className="px-4">
                {!wide && (
                  <>
                    {budgetAlerts}
                    {categoryChart}
                    {paymentChart}
                  </>
                )}
              </View>

              <EntryList
                entries={tripEntries}
                ledger="travel"
                categories={categories}
                members={activeMembersList}
                instruments={instruments}
                creditCards={creditCards}
                cardTransactions={cardTransactions}
                currentCurrency={selectedTripObj.currency}
                tripCurrencies={tripCurrencies}
                highlightId={highlightEntryId}
                cashMovements={tripCashRecords}
                pendingDeletes={pendingDeletes}
                onDelete={handleDelete}
                onSaveError={(err) => reportError(err, 'Could not save changes')}
              />
            </View>

            {wide && (
              <View className="w-full lg:w-96 px-4" style={{ gap: 16 }}>
                {budgetAlerts}
                {categoryChart}
                {paymentChart}
              </View>
            )}
          </View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>

      <UndoToast
        pendingDeleteList={pendingDeleteList}
        getLabel={(entry) => `Deleted ${entry.note ? `"${entry.note}"` : entry.category} - ${formatCurrency(entry.amount)}`}
        onUndo={handleUndo}
      />

      <TripSettings
        visible={showSettings}
        onClose={() => setShowSettings(false)}
        trip={selectedTripObj}
        trips={trips}
        entries={allTravelEntries || []}
        dbCategories={categories}
        dbCurrencies={currencies}
        instruments={instruments}
        dbMembers={members}
        dbGuests={guests}
        guestRawDocs={guestRawDocs}
        currentCurrency={selectedTripObj?.currency}
        cashMovements={cashMovements}
        cashByCurrency={cashByCurrency}
        onTripDeleted={() => setSelectedTripId('')}
        onSaveError={(err) => reportError(err, 'Could not save')}
      />
    </View>
  );
}

// Not part of every edition (see lib/edition.js): where this screen is switched off, anyone who lands on its
// URL goes to Household, and none of its data subscriptions ever start.
export default function Travel() {
  if (!FEATURES.travel) return <Redirect href="/household" />;
  return <TravelScreen />;
}
