import { FEATURES, IS_SHARED_EDITION, LEDGER_NAME, SHARED_APP_URL } from '../lib/edition';
import { portfolioForBackup } from '../lib/portfolio';
import { useGroup } from '../lib/GroupContext';
import { usePathname } from 'expo-router';
import GroupPeople from './GroupPeople';
import MyName from './MyName';
import DeleteAccount from './DeleteAccount';
import HowItWorks from './HowItWorks';
import { PortfolioSettingsNetWorth, PortfolioSettingsCrypto, PortfolioSettingsHealth, PortfolioSettingsGoals, PortfolioSettingsInsurance, PortfolioSettingsSip, PortfolioSettingsLimits, PortfolioSettingsTargets, PortfolioSettingsData } from './PortfolioSettings';
import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, Modal, ScrollView, Switch, useWindowDimensions, KeyboardAvoidingView } from 'react-native';
import { notify, confirmAsync } from '../lib/dialogs';
import { randomUUID } from 'expo-crypto';
import { useColorScheme } from 'nativewind';
import PickerField from './PickerField';
import DateField from './DateField';
import CustomSplitEditor from './CustomSplitEditor';
import CardMarkupRates from './CardMarkupRates';
import {
  subscribeToExpenses,
  subscribeToCategories,
  addCategoryToDb,
  deleteCategoryFromDb,
  renameCategoryInDb,
  subscribeToCurrencies,
  addCurrencyToDb,
  deleteCurrencyFromDb,
  subscribeToMembers,
  addMemberToDb,
  deleteMemberFromDb,
  renameMemberInDb,
  subscribeToHouseholdBudgets,
  saveHouseholdBudget,
  deleteHouseholdBudget,
  subscribeToOverallBudget,
  saveOverallBudget,
  deleteOverallBudget,
  subscribeToPaymentReminderConfig,
  savePaymentReminderConfigToDb,
  subscribeToRecurringRules,
  addRecurringRule,
  deleteRecurringRule,
  updateRecurringRule,
  subscribeToPinConfig,
  savePinConfigToDb,
  subscribeToCreditCards,
  addCreditCardToDb,
  updateCreditCardInDb,
  updatePaymentMethodInDb,
  saveSortOrder,
  linkCardsToPaymentMethods,
  deleteCreditCardFromDb,
  isFirebaseConfigured,
  subscribeToTrips,
  subscribeToCashMovements,
  subscribeToCardTransactions,
  subscribeToCardBillingCycles,
  subscribeToPaymentMethods,
  addPaymentMethodToDb,
  deletePaymentMethodFromDb,
  subscribeToGuests,
  getPortfolioDocs,
  reloadAllData,
} from '../lib/firebase';
import {
  formatCurrency,
  groupByCategory,
  computeBudgetTrend,
  getMonthKey,
  getPreviousMonthKey,
  todayISO,
  DEFAULT_PAYMENT_REMINDER_THRESHOLD,
  CARD_REWARD_STRATEGIES,
  CARD_STRATEGY_DEFAULTS,
  resolveStrategyParamsForDate,
  DEFAULT_CATEGORIES,
  DEFAULT_TRAVEL_CATEGORIES,
  DEFAULT_CURRENCIES,
  DEFAULT_PERSONS,
  INSTRUMENT_TYPES,
  countUsage,
  rankByUsage,
  buildPaymentInstruments,
  resolveInstrument,
  getQuarterBounds,
  getCardYearWindow,
  getCardAnniversaryMonth,
  getAnnualStartingSpend,
  getQuarterStartingSpend,
  checkCustomSharesTotal,
  parseCustomShares,
  getUnlinkedCards,
  normalizeInstrumentType,
  toCsv,
  buildFullBackupJson,
  getStoredColorScheme,
  resolveColorScheme,
  setStoredColorScheme,
  LEDGER_CSV_COLUMNS,
  CARD_TRANSACTION_CSV_COLUMNS,
  parseAmountInput,
  isValidISODate,
} from '../lib/utils';
import { reportError } from '../lib/errorReporting';
import { hashPin, verifyPin } from '../lib/pinAuth';
import { themeColor } from '../lib/theme';
import { shadowStyle } from '../lib/shadow';


// Which of a strategy's numeric params are worth exposing as an editable
// field - exact copy of web's SettingsModal.jsx table, cross-checked
// against each bank's real terms.
const CARD_PARAM_FIELDS = {
  hdfc_diners_slab_milestone: [
    { key: 'pointsPerUnit', label: 'Points per Unit' },
    { key: 'unitAmount', label: 'Unit Amount (₹)' },
    { key: 'cycleCap', label: 'Max Points Earned per Cycle' },
    { key: 'quarterlyMilestoneTarget', label: 'Quarterly Milestone Spend (₹)' },
    { key: 'quarterlyMilestoneBonus', label: 'Quarterly Milestone Bonus Points' },
    { key: 'annualMilestoneTarget', label: 'Annual Milestone Spend (₹)' },
    { key: 'annualMilestoneLabel', label: 'Annual Milestone Reward', isText: true },
  ],
  sbi_two_channel_cashback: [
    { key: 'onlineRate', label: 'Online Rate (%)' },
    { key: 'offlineRate', label: 'Offline Rate (%)' },
    { key: 'onlineCycleCap', label: 'Max Online Cashback per Cycle (₹)' },
    { key: 'offlineCycleCap', label: 'Max Offline Cashback per Cycle (₹)' },
    { key: 'minTransaction', label: 'Minimum Transaction to Earn (₹)' },
    { key: 'annualMilestoneTarget', label: 'Annual Fee-Waiver Spend (₹)' },
    { key: 'annualMilestoneLabel', label: 'Annual Milestone Reward', isText: true },
  ],
  hsbc_tiered_cashback_aggregate: [
    { key: 'bonusRate', label: 'Bonus Category Rate (%)' },
    { key: 'bonusMonthlyCap', label: 'Max Bonus Cashback per Statement (₹)' },
    { key: 'baseRate', label: 'Base Rate (%)' },
    { key: 'annualMilestoneTarget', label: 'Annual Fee-Waiver Spend (₹)' },
    { key: 'annualMilestoneLabel', label: 'Annual Milestone Reward', isText: true },
  ],
  axis_supermoney_dual_pool: [
    { key: 'baseRate', label: 'Base Rate (%)' },
    { key: 'bonusRate', label: 'Super.money Rate (%)' },
    { key: 'minTransaction', label: 'Minimum Transaction to Earn (₹)' },
    { key: 'bonusFloor', label: 'Minimum Bonus Cashback, Even If Capped (₹)' },
  ],
  annual_milestone_only: [
    { key: 'annualMilestoneTarget', label: 'Annual Milestone Spend (₹)' },
    { key: 'annualMilestoneLabel', label: 'Annual Milestone Reward', isText: true },
  ],
  hsbc_premier_flat_capped: [
    { key: 'baseRate', label: 'Base Rate (%)' },
    { key: 'categoryMonthlyCap', label: 'Max Capped-Category Spend per Month (₹)' },
    { key: 'travelBonusMonthlyCap', label: 'Max Travel with Points Bonus per Month (pts)' },
  ],
};

function coerceStrategyParams(strategyKey, rawParams) {
  const textFieldKeys = new Set((CARD_PARAM_FIELDS[strategyKey] || []).filter((f) => f.isText).map((f) => f.key));
  return Object.fromEntries(
    Object.entries(rawParams).map(([k, v]) => [
      k,
      k === 'categories' || textFieldKeys.has(k) ? v : (v === '' || v == null ? null : Number(v)),
    ]),
  );
}

const RULE_SPLIT_TYPE_OPTIONS = [
  { value: 'shared', label: 'Split' },
  { value: 'owed', label: 'Owed in Full' },
  { value: 'personal', label: 'Personal' },
  { value: 'custom', label: 'Custom Amounts' },
];
const RULE_FREQUENCY_OPTIONS = [
  { value: 'monthly', label: 'Every Month' },
  { value: 'quarterly', label: 'Every Quarter' },
  { value: 'yearly', label: 'Every Year' },
];
const RULE_FREQUENCY_LABELS = { monthly: 'month', quarterly: 'quarter', yearly: 'year' };
const CAP_PERIOD_OPTIONS = [
  { value: '', label: 'No Cap' },
  { value: 'day', label: 'Per Day' },
  { value: 'month', label: 'Per Month' },
];

const SHARED_OWNER_LABEL = 'Shared / anyone';

const TABS = [
  { key: 'categories', label: 'Categories' },
  { key: 'budgets', label: 'Budgets' },
  { key: 'recurring', label: 'Recurring' },
  { key: 'reminders', label: 'Reminders' },
  { key: 'currencies', label: 'Currencies' },
  { key: 'paymentMethods', label: 'Payment Methods & Cards' },
  { key: 'members', label: 'Members' },
  { key: 'database', label: 'Cloud Status' },
  { key: 'export', label: 'Export' },
  { key: 'account', label: 'Account' },
  { key: 'appearance', label: 'Appearance' },
  { key: 'security', label: '🔒 Security PIN' },
  { key: 'portfolioNetWorth', label: 'Net Worth' },
  { key: 'portfolioCrypto', label: 'Crypto' },
  { key: 'portfolioHealth', label: 'Financial Health' },
  { key: 'portfolioGoals', label: 'Goals' },
  { key: 'portfolioInsurance', label: 'Insurance' },
  { key: 'portfolioSip', label: 'SIP Plan' },
  { key: 'portfolioLimits', label: 'Limits' },
  { key: 'portfolioTargets', label: 'Targets & Tax' },
  { key: 'portfolioData', label: 'Import & Export' },
];

// P1-11: 11 flat tabs crammed into one scrolling row read as cramped,
// especially on phone width - grouped into a short list of sections
// instead. Purely navigational: each group just names which of the TABS
// above it contains, none of those tabs' own content/logic changes.
const ALL_TAB_GROUPS = [
  { key: 'ledger', label: 'Ledger', icon: '📒', description: 'Categories, Budgets, Recurring Bills, Reminders', tabs: ['categories', 'budgets', 'recurring', 'reminders'] },
  { key: 'payments', label: 'Payments & Cards', icon: '💳', description: 'Currencies, Payment Methods, Credit Cards', tabs: ['currencies', 'paymentMethods'] },
  { key: 'people', label: 'People', icon: '👥', description: 'Household Members', tabs: ['members'] },
  { key: 'data', label: 'Data & Backup', icon: '☁️', description: 'Sync Status & Export', tabs: ['database', 'export'] },
  { key: 'portfolio', label: 'Portfolio', icon: '📈', description: 'Net Worth, Crypto, Financial Health, Goals, Insurance, SIP Plan, Limits, Targets & Tax, Import & Export', tabs: ['portfolioNetWorth', 'portfolioCrypto', 'portfolioHealth', 'portfolioGoals', 'portfolioInsurance', 'portfolioSip', 'portfolioLimits', 'portfolioTargets', 'portfolioData'] },
  { key: 'account', label: 'Account', icon: '👤', description: 'Your name, the tour & delete account', tabs: ['account'] },
  { key: 'general', label: 'General', icon: '⚙️', description: 'Appearance & Security PIN', tabs: ['appearance', 'security'] },
];
// The shared edition has only group ledgers: no currencies / payment methods / credit cards (all travel & card features).
const HOME_TAB = '__home__';
// Which settings tabs exist in this edition, and which of those edit a group's data (and so need one open).
const TAB_ENABLED = {
  account: IS_SHARED_EDITION, // your own name and deleting your account: shared edition only
  recurring: FEATURES.recurring,
  reminders: FEATURES.household,
  currencies: FEATURES.cards,
  paymentMethods: FEATURES.cards,
  security: FEATURES.pin,
  portfolioNetWorth: FEATURES.portfolio,
  portfolioCrypto: FEATURES.portfolio,
  portfolioHealth: FEATURES.portfolio,
  portfolioGoals: FEATURES.portfolio,
  portfolioInsurance: FEATURES.portfolio,
  portfolioSip: FEATURES.portfolio,
  portfolioLimits: FEATURES.portfolio,
  portfolioTargets: FEATURES.portfolio,
  portfolioData: FEATURES.portfolio,
};
const GROUP_DATA_TABS = new Set(['categories', 'budgets', 'recurring', 'reminders', 'currencies', 'paymentMethods', 'members', 'database', 'export']);
function settingsTabGroups(dataReady) {
  return ALL_TAB_GROUPS
    .map((g) => ({
      ...g,
      tabs: g.tabs.filter((t) => TAB_ENABLED[t] !== false && (dataReady || !GROUP_DATA_TABS.has(t))),
      // The admin app keeps its original descriptions; the shared edition describes what is actually there.
      ...(IS_SHARED_EDITION && g.key === 'ledger' ? { description: 'Categories & Budgets' } : {}),
      ...(IS_SHARED_EDITION && g.key === 'people' ? { label: 'People', description: 'Who is in this group' } : {}),
      ...(IS_SHARED_EDITION && g.key === 'general' ? { description: 'Appearance' } : {}),
    }))
    .filter((g) => g.tabs.length > 0);
}

function Tag({ label, onRemove, onEdit, removable = true, labelWeight = 'font-body-medium' }) {
  return (
    <View className="flex-row items-center gap-1.5 rounded-xl border border-ink/15 bg-paper px-3 py-1.5 mr-1.5 mb-1.5 shadow-2xs">
      <Text className={`${labelWeight} text-xs text-ink`}>{label}</Text>
      {onEdit && (
        <Pressable onPress={onEdit} hitSlop={6}>
          <Text className="font-body-semibold text-xs text-muted-text">✎</Text>
        </Pressable>
      )}
      {removable && (
        <Pressable onPress={onRemove} hitSlop={6}>
          <Text className="font-body-semibold text-xs text-muted-text">✕</Text>
        </Pressable>
      )}
    </View>
  );
}

const label = 'font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1';
const sectionLabel = 'font-body-semibold text-2xs uppercase tracking-wider text-ledger-green mb-1';
// Web sizes these "Active Database X (count)" captions at 11px (text-[11px]),
// one notch up from an ordinary field label (text-2xs/10px) - reusing `label`
// made this caption visually indistinguishable from a plain field label.
const activeListCaption = 'font-body-semibold text-[11px] uppercase tracking-wider text-muted-text mb-1';
const input = 'font-body text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 mb-3 bg-paper';

// RN full-screen Modal port of SettingsModal.jsx - self-contained (unlike
// most mobile/components, which receive data as props from a screen): this
// is opened from the global AppHeader, present on every tab, so it
// subscribes to all its own Firestore data rather than needing each of the
// 4 screens to thread half a dozen datasets down to it.
export default function SettingsModal({ visible, onClose, initialTab = null }) {
  const { height: windowHeight } = useWindowDimensions();
  // Shared edition: Settings is about the open group (categories, people, export...) only while a group is
  // open on the Groups tab; anywhere else it is just the app's own preferences.
  const { activeGroup } = useGroup();
  const pathname = usePathname();
  const dataReady = !IS_SHARED_EDITION || (Boolean(activeGroup) && pathname.startsWith('/groups'));
  const liveGroup = visible && dataReady;
  const liveTravel = liveGroup && FEATURES.travel;
  const liveReminders = liveGroup && FEATURES.household;
  const liveRecurring = liveGroup && FEATURES.recurring;
  const livePin = visible && FEATURES.pin;
  const tabGroups = settingsTabGroups(dataReady);
  const tabToGroup = Object.fromEntries(tabGroups.flatMap((g) => g.tabs.map((t) => [t, g])));
  const [activeTab, setActiveTab] = useState(HOME_TAB);
  // Land on the group picker every time Settings reopens, rather than
  // wherever the last session's activeTab happened to be - a predictable
  // entry point, same as the sub-tab bar reset it replaces.
  // (or on the tab a screen asked for, e.g. a Portfolio reminder pointing at its import page).
  useEffect(() => {
    if (visible) setActiveTab(initialTab && tabToGroup[initialTab] ? initialTab : HOME_TAB);
    // tabToGroup is rebuilt every render; only opening (or a new request) should reset the tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialTab]);
  const { colorScheme, setColorScheme } = useColorScheme();
  // NativeWind's own colorScheme only ever reports the *resolved* light/dark
  // (never the literal string 'system'), so which button reads as "selected"
  // is tracked from the stored preference instead.
  const [selectedScheme, setSelectedScheme] = useState(() => getStoredColorScheme());

  function handleSetColorScheme(scheme) {
    setColorScheme(resolveColorScheme(scheme, window.matchMedia('(prefers-color-scheme: dark)').matches));
    setStoredColorScheme(scheme);
    setSelectedScheme(scheme);
  }

  const [householdEntries, setHouseholdEntries] = useState([]);
  const [categories, setCategories] = useState({ household: DEFAULT_CATEGORIES, travel: DEFAULT_TRAVEL_CATEGORIES, rawDocs: [] });
  const [currencies, setCurrencies] = useState({ currencies: DEFAULT_CURRENCIES, rawDocs: [] });
  const [membersData, setMembersData] = useState({ members: DEFAULT_PERSONS, rawDocs: [] });
  const [householdBudgets, setHouseholdBudgetsState] = useState({});
  const [overallBudget, setOverallBudgetState] = useState(null);
  const [reminderConfig, setReminderConfigState] = useState({ enabled: true, amountThreshold: DEFAULT_PAYMENT_REMINDER_THRESHOLD });
  const [recurringRules, setRecurringRules] = useState([]);
  const [pinConfig, setPinConfigState] = useState({ enabled: false, pinHash: null, legacyPin: null });
  const [creditCards, setCreditCards] = useState([]);
  const [travelEntries, setTravelEntries] = useState([]);
  const [dbTrips, setDbTrips] = useState([]);
  const [cashMovements, setCashMovements] = useState([]);
  const [cardTransactions, setCardTransactions] = useState([]);
  const [cardBillingCycles, setCardBillingCycles] = useState([]);
  const [paymentMethodsData, setPaymentMethodsData] = useState({ methods: ['Cash'], rawDocs: [] });
  const [guests, setGuests] = useState([]);

  const dbMembers = membersData.members;
  const dbPaymentMethods = paymentMethodsData.methods;

  useEffect(() => (liveGroup ? subscribeToExpenses('household', (data) => setHouseholdEntries(data), (err) => reportError(err, 'Could not load household entries')) : undefined), [liveGroup]);
  useEffect(() => (liveTravel ? subscribeToExpenses('travel', (data) => setTravelEntries(data), (err) => reportError(err, 'Could not load travel entries')) : undefined), [liveTravel]);
  useEffect(() => (liveGroup ? subscribeToCategories((data) => setCategories(data), (err) => reportError(err, 'Could not load categories')) : undefined), [liveGroup]);
  useEffect(() => (liveTravel ? subscribeToCurrencies((data) => setCurrencies(data), (err) => reportError(err, 'Could not load currencies')) : undefined), [liveTravel]);
  useEffect(() => (liveGroup ? subscribeToMembers((data) => setMembersData(data), (err) => reportError(err, 'Could not load members')) : undefined), [liveGroup]);
  useEffect(() => (liveGroup ? subscribeToHouseholdBudgets(setHouseholdBudgetsState) : undefined), [liveGroup]);
  useEffect(() => (liveGroup ? subscribeToOverallBudget(setOverallBudgetState) : undefined), [liveGroup]);
  useEffect(() => (liveReminders ? subscribeToPaymentReminderConfig(setReminderConfigState) : undefined), [liveReminders]);
  useEffect(() => (liveRecurring ? subscribeToRecurringRules(setRecurringRules) : undefined), [liveRecurring]);
  useEffect(() => (livePin ? subscribeToPinConfig(setPinConfigState) : undefined), [livePin]);
  useEffect(() => (liveTravel ? subscribeToCreditCards(setCreditCards, (err) => reportError(err, 'Could not load credit cards')) : undefined), [liveTravel]);
  useEffect(() => (liveTravel ? subscribeToTrips((data) => setDbTrips(data), (err) => reportError(err, 'Could not load trips')) : undefined), [liveTravel]);
  useEffect(() => (liveTravel ? subscribeToCashMovements((data) => setCashMovements(data), (err) => reportError(err, 'Could not load cash movements')) : undefined), [liveTravel]);
  useEffect(() => (liveTravel ? subscribeToCardTransactions((data) => setCardTransactions(data), (err) => reportError(err, 'Could not load card transactions')) : undefined), [liveTravel]);
  useEffect(() => (liveTravel ? subscribeToCardBillingCycles((data) => setCardBillingCycles(data), (err) => reportError(err, 'Could not load billing cycles')) : undefined), [liveTravel]);
  useEffect(() => (liveTravel ? subscribeToPaymentMethods((data) => setPaymentMethodsData(data), (err) => reportError(err, 'Could not load payment methods')) : undefined), [liveTravel]);
  useEffect(() => (liveTravel ? subscribeToGuests((data) => setGuests(data.rawDocs), (err) => reportError(err, 'Could not load guests')) : undefined), [liveTravel]);

  const cardNameById = useMemo(() => Object.fromEntries(creditCards.map((c) => [c.id, c.name || c.id])), [creditCards]);

  function downloadTextFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleExportHouseholdCsv() {
    downloadTextFile(`splitkhata-${LEDGER_NAME.toLowerCase()}.csv`, toCsv(householdEntries, LEDGER_CSV_COLUMNS), 'text/csv');
  }

  function handleExportTravelCsv() {
    // tripName isn't written to new entries any more (P1-4 - tripId is the
    // real join key) - resolve the current name live, same pattern the
    // card-transactions export already uses for cardName.
    const tripsById = Object.fromEntries(dbTrips.map((t) => [t.id, t]));
    const rows = travelEntries.map((e) => (e.tripId ? { ...e, tripName: tripsById[e.tripId]?.name ?? e.tripName } : e));
    downloadTextFile('splitkhata-travel.csv', toCsv(rows, LEDGER_CSV_COLUMNS), 'text/csv');
  }

  function handleExportCardsCsv() {
    const rows = cardTransactions.map((t) => ({ ...t, cardName: cardNameById[t.cardId] || t.cardId }));
    downloadTextFile('splitkhata-card-transactions.csv', toCsv(rows, CARD_TRANSACTION_CSV_COLUMNS), 'text/csv');
  }

  const [backingUp, setBackingUp] = useState(false);
  async function handleExportFullBackup() {
    // The Portfolio is read when asked for. A backup that silently lacked it would look complete, so a failure stops it.
    let portfolio = null;
    if (FEATURES.portfolio) {
      setBackingUp(true);
      try {
        portfolio = portfolioForBackup(await getPortfolioDocs());
      } catch (err) {
        reportError(err, 'Could not read the portfolio for the backup');
        notify('Backup Not Made', 'The Portfolio could not be read. Check your connection and try again.');
        return;
      } finally {
        setBackingUp(false);
      }
    }
    const json = buildFullBackupJson({
      ...(portfolio ? { portfolio } : {}),
      householdEntries,
      travelEntries,
      trips: dbTrips,
      cashMovements,
      categories,
      currencies,
      members: membersData,
      paymentMethods: paymentMethodsData.rawDocs,
      guests,
      householdBudgets,
      recurringRules,
      reminderConfig,
      creditCards,
      cardTransactions,
      cardBillingCycles,
    });
    downloadTextFile(`splitkhata-backup-${todayISO()}.json`, json, 'application/json');
  }

  // Categories tab
  const [categoryLedger, setCategoryLedger] = useState('household');
  const [newCatName, setNewCatName] = useState('');
  const [addingCat, setAddingCat] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [savingCategoryRename, setSavingCategoryRename] = useState(false);
  const categoriesList = categoryLedger === 'travel' ? categories.travel : categories.household;

  async function handleAddCategory() {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    setAddingCat(true);
    try {
      await addCategoryToDb(categoryLedger, trimmed, categories.rawDocs);
      setNewCatName('');
    } catch (err) {
      reportError(err, 'Could not add category');
    } finally {
      setAddingCat(false);
    }
  }
  async function handleDeleteCategory(name) {
    const ok = await confirmAsync({
      title: `Delete category "${name}"?`,
      message: `Deletes the category definition. If any entries still use "${name}", this is blocked - rename it instead, or edit those entries first.`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await deleteCategoryFromDb(categoryLedger, name, categories.rawDocs);
    } catch (err) {
      reportError(err, 'Could not delete category');
    }
  }
  async function handleSaveRenamedCategory() {
    if (!editingCategory?.name.trim()) return;
    setSavingCategoryRename(true);
    try {
      await renameCategoryInDb(categoryLedger, editingCategory.oldName, editingCategory.name, categories.rawDocs);
      setEditingCategory(null);
    } catch (err) {
      reportError(err, 'Could not rename category');
    } finally {
      setSavingCategoryRename(false);
    }
  }

  // Budgets tab
  const [budgetDrafts, setBudgetDrafts] = useState({});
  const [newBudgetCategory, setNewBudgetCategory] = useState('');
  const [newBudgetAmount, setNewBudgetAmount] = useState('');
  const [budgetMessage, setBudgetMessage] = useState('');
  const [savingBudgetCat, setSavingBudgetCat] = useState(null);
  const [overallBudgetDraft, setOverallBudgetDraft] = useState('');
  const [focusedOverallBudget, setFocusedOverallBudget] = useState(false);
  // Which category's amount field (if any) the user is actively typing in -
  // budgetDrafts doubles as that live-typing buffer, so a live update (from
  // another device, or from this same session - e.g. a category rename
  // migrating a budget key) must not overwrite an unsaved keystroke there.
  const [focusedBudgetCategory, setFocusedBudgetCategory] = useState(null);

  // Re-syncs on every live householdBudgets change, not just when the modal
  // opens - previously a rename or another device's edit only showed up
  // after closing and reopening Settings. The field currently being typed
  // into keeps its in-progress value; every other field takes the live one.
  useEffect(() => {
    if (!visible) return;
    setBudgetDrafts((prev) => {
      const next = { ...householdBudgets };
      if (focusedBudgetCategory != null && Object.prototype.hasOwnProperty.call(prev, focusedBudgetCategory)) {
        next[focusedBudgetCategory] = prev[focusedBudgetCategory];
      }
      return next;
    });
  }, [householdBudgets, visible, focusedBudgetCategory]);

  // Same "don't clobber an in-progress keystroke" rule as the per-category
  // drafts above, for the single overall-budget field.
  useEffect(() => {
    if (!visible || focusedOverallBudget) return;
    setOverallBudgetDraft(overallBudget != null ? String(overallBudget) : '');
  }, [overallBudget, visible, focusedOverallBudget]);

  async function persistOverallBudget() {
    const amount = parseAmountInput(overallBudgetDraft);
    setBudgetMessage('');
    try {
      if (amount > 0) {
        await saveOverallBudget(amount);
      } else if (overallBudget != null) {
        await deleteOverallBudget();
      }
    } catch (err) {
      setBudgetMessage(`Failed to save: ${err?.message || err}`);
    }
  }

  const householdBudgetStatus = useMemo(() => {
    const currentMonth = getMonthKey(todayISO());
    const totals = groupByCategory(householdEntries, currentMonth, 'household');
    const prevTotals = groupByCategory(householdEntries, getPreviousMonthKey(currentMonth), 'household');
    return computeBudgetTrend(totals, prevTotals, budgetDrafts);
  }, [householdEntries, budgetDrafts]);
  const budgetedNames = new Set(householdBudgetStatus.map((s) => s.category));
  const unbudgetedCategories = categories.household.filter((c) => !budgetedNames.has(c));

  async function persistBudget(category, amount) {
    setBudgetMessage('');
    try {
      await saveHouseholdBudget(category, amount);
      setBudgetDrafts((prev) => ({ ...prev, [category]: amount }));
    } catch (err) {
      setBudgetMessage(`Failed to save: ${err?.message || err}`);
    }
  }
  async function handleAddBudget() {
    const amount = parseAmountInput(newBudgetAmount);
    if (!newBudgetCategory) return;
    if (!(amount > 0)) {
      notify('Check the Amount', 'Enter a budget like 15000 or 15,000.');
      return;
    }
    setSavingBudgetCat(newBudgetCategory);
    try {
      await persistBudget(newBudgetCategory, amount);
      setNewBudgetCategory('');
      setNewBudgetAmount('');
    } finally {
      setSavingBudgetCat(null);
    }
  }
  async function handleRemoveBudget(category) {
    const ok = await confirmAsync({ title: `Remove the ${category} budget?`, message: 'Your entries are not affected.', confirmLabel: 'Remove' });
    if (!ok) return;
    setBudgetMessage('');
    try {
      await deleteHouseholdBudget(category);
      setBudgetDrafts((prev) => {
        const next = { ...prev };
        delete next[category];
        return next;
      });
    } catch (err) {
      setBudgetMessage(`Failed to save: ${err?.message || err}`);
    }
  }

  // Recurring tab
  const [newRuleCategory, setNewRuleCategory] = useState('');
  const [newRuleAmount, setNewRuleAmount] = useState('');
  const [newRuleDay, setNewRuleDay] = useState('1');
  const [newRulePayer, setNewRulePayer] = useState('');
  const [newRuleSplitType, setNewRuleSplitType] = useState('shared');
  const [newRuleOwedBy, setNewRuleOwedBy] = useState('');
  const [newRuleShares, setNewRuleShares] = useState({});
  const newRuleSharesInvalid = newRuleSplitType === 'custom' && !checkCustomSharesTotal(newRuleShares, parseAmountInput(newRuleAmount) || 0).ok;
  const [newRuleNote, setNewRuleNote] = useState('');
  const [newRulePaymentMethod, setNewRulePaymentMethod] = useState('');
  const [newRuleFrequency, setNewRuleFrequency] = useState('monthly');
  const [newRuleEndDate, setNewRuleEndDate] = useState('');
  const ruleInstruments = useMemo(() => buildPaymentInstruments(paymentMethodsData.rawDocs, creditCards), [paymentMethodsData.rawDocs, creditCards]);
  const rulePaymentMethodOptions = ['None', ...ruleInstruments.map((i) => i.label)];
  const [editingRule, setEditingRule] = useState(null);
  const [savingRuleEdit, setSavingRuleEdit] = useState(false);
  const editingRuleSharesInvalid =
    editingRule?.splitType === 'custom' && !checkCustomSharesTotal(editingRule.splitShares || {}, parseAmountInput(editingRule?.amount) || 0).ok;
  const [addingRule, setAddingRule] = useState(false);
  const [ruleMessage, setRuleMessage] = useState('');

  useEffect(() => {
    if (!newRulePayer && dbMembers.length) setNewRulePayer(dbMembers[0]);
  }, [dbMembers.join('|')]);

  // "Owed" rules need someone other than the payer - an empty or same-person
  // owedBy made every generated entry either a 50/50 split or no debt at all.
  useEffect(() => {
    if (newRuleOwedBy && newRuleOwedBy === newRulePayer) setNewRuleOwedBy(dbMembers.find((m) => m !== newRulePayer) || '');
  }, [newRulePayer]);
  const newRuleDayNumber = Number(newRuleDay);
  const newRuleEndDateInvalid = Boolean(newRuleEndDate) && !isValidISODate(newRuleEndDate);
  const newRuleInvalid =
    !(newRuleDayNumber >= 1 && newRuleDayNumber <= 31 && Number.isInteger(newRuleDayNumber)) ||
    (newRuleSplitType === 'owed' && (!newRuleOwedBy || newRuleOwedBy === newRulePayer)) ||
    newRuleEndDateInvalid;

  function resolveRuleInstrumentFields(label) {
    if (!label || label === 'None') return { paymentMethod: null, paymentInstrumentId: null, paymentType: null };
    const instrument = ruleInstruments.find((i) => i.label === label);
    return { paymentMethod: label, paymentInstrumentId: instrument?.id || null, paymentType: instrument?.type || null };
  }

  async function handleAddRule() {
    const amount = parseAmountInput(newRuleAmount);
    if (!newRuleCategory) return;
    if (!(amount > 0)) {
      notify('Check the Amount', 'Enter an amount like 25000 or 25,000.');
      return;
    }
    if (newRuleInvalid) {
      notify(
        'Check the Rule',
        'Day of month must be 1-31, an "Owed" rule needs someone other than the payer, and the end date (if set) must be YYYY-MM-DD.',
      );
      return;
    }
    setAddingRule(true);
    setRuleMessage('');
    try {
      const rule = {
        id: 'rule_' + randomUUID(),
        category: newRuleCategory,
        amount,
        payer: newRulePayer || dbMembers[0] || '',
        splitType: newRuleSplitType,
        owedBy: newRuleSplitType === 'owed' ? newRuleOwedBy : null,
        splitShares: newRuleSplitType === 'custom' ? parseCustomShares(newRuleShares) : null,
        note: newRuleNote.trim(),
        dayOfMonth: Math.min(Math.max(1, Math.round(Number(newRuleDay)) || 1), 31),
        frequency: newRuleFrequency,
        endDate: newRuleEndDate || null,
        ...resolveRuleInstrumentFields(newRulePaymentMethod),
        active: true,
        lastGeneratedMonth: null,
        createdAt: new Date().toISOString(),
      };
      await addRecurringRule(rule);
      setNewRuleCategory('');
      setNewRuleAmount('');
      setNewRuleDay('1');
      setNewRuleNote('');
      setNewRuleShares({});
      setNewRulePaymentMethod('');
      setNewRuleFrequency('monthly');
      setNewRuleEndDate('');
      setRuleMessage(`Added - this month's ${rule.category} entry will be created automatically.`);
    } catch (err) {
      setRuleMessage(`Failed to save: ${err?.message || err}`);
    } finally {
      setAddingRule(false);
    }
  }
  function handleStartEditRule(rule) {
    setEditingRule({
      id: rule.id,
      category: rule.category,
      amount: String(rule.amount ?? ''),
      payer: rule.payer,
      splitType: rule.splitType,
      owedBy: rule.owedBy || '',
      splitShares: rule.splitShares || {},
      note: rule.note || '',
      dayOfMonth: String(rule.dayOfMonth ?? '1'),
      frequency: rule.frequency || 'monthly',
      endDate: rule.endDate || '',
      paymentMethod: rule.paymentMethod || 'None',
    });
  }
  async function handleSaveEditedRule() {
    if (!editingRule) return;
    const amount = parseAmountInput(editingRule.amount);
    const dayNumber = Number(editingRule.dayOfMonth);
    const endDateInvalid = Boolean(editingRule.endDate) && !isValidISODate(editingRule.endDate);
    if (!editingRule.category || !(amount > 0)) {
      notify('Check the Rule', 'Category and amount are required.');
      return;
    }
    if (!(dayNumber >= 1 && dayNumber <= 31 && Number.isInteger(dayNumber)) || endDateInvalid || editingRuleSharesInvalid) {
      notify('Check the Rule', 'Day of month must be 1-31, and the end date (if set) must be YYYY-MM-DD.');
      return;
    }
    if (editingRule.splitType === 'owed' && (!editingRule.owedBy || editingRule.owedBy === editingRule.payer)) {
      notify('Check the Rule', 'An "Owed" rule needs someone other than the payer.');
      return;
    }
    setSavingRuleEdit(true);
    try {
      await updateRecurringRule(editingRule.id, {
        category: editingRule.category,
        amount,
        payer: editingRule.payer,
        splitType: editingRule.splitType,
        owedBy: editingRule.splitType === 'owed' ? editingRule.owedBy : null,
        splitShares: editingRule.splitType === 'custom' ? parseCustomShares(editingRule.splitShares) : null,
        note: editingRule.note.trim(),
        dayOfMonth: Math.min(Math.max(1, Math.round(dayNumber) || 1), 31),
        frequency: editingRule.frequency,
        endDate: editingRule.endDate || null,
        ...resolveRuleInstrumentFields(editingRule.paymentMethod),
      });
      setEditingRule(null);
    } catch (err) {
      reportError(err, 'Could not save the recurring rule');
    } finally {
      setSavingRuleEdit(false);
    }
  }
  async function handleTogglePauseRule(rule) {
    try {
      await updateRecurringRule(rule.id, { active: !rule.active });
    } catch (err) {
      reportError(err, `Could not ${rule.active ? 'pause' : 'resume'} the recurring bill`);
    }
  }
  async function handleRemoveRule(id) {
    const ok = await confirmAsync({
      title: 'Delete this recurring bill?',
      message: 'Entries it already created stay. No new ones will be made.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await deleteRecurringRule(id);
    } catch (err) {
      reportError(err, 'Could not delete recurring bill');
    }
  }

  // Reminders tab
  const [reminderDraft, setReminderDraft] = useState({ enabled: true, amountThreshold: DEFAULT_PAYMENT_REMINDER_THRESHOLD });
  const [reminderMessage, setReminderMessage] = useState('');

  useEffect(() => {
    if (visible) setReminderDraft({ ...reminderConfig });
  }, [visible, reminderConfig]);

  async function handleReminderToggle(enabled) {
    setReminderDraft((prev) => ({ ...prev, enabled }));
    setReminderMessage('');
    try {
      await savePaymentReminderConfigToDb({ enabled });
    } catch (err) {
      setReminderMessage(`Failed to save: ${err?.message || err}`);
    }
  }
  async function handleReminderThresholdBlur() {
    const parsed = parseAmountInput(String(reminderDraft.amountThreshold ?? ''));
    const amountThreshold = Math.max(1, Math.round(parsed || 0) || DEFAULT_PAYMENT_REMINDER_THRESHOLD);
    setReminderDraft((prev) => ({ ...prev, amountThreshold }));
    setReminderMessage('');
    try {
      await savePaymentReminderConfigToDb({ amountThreshold });
    } catch (err) {
      setReminderMessage(`Failed to save: ${err?.message || err}`);
    }
  }

  // Currencies tab
  const [newCurrencyName, setNewCurrencyName] = useState('');
  const [addingCurr, setAddingCurr] = useState(false);
  async function handleAddCurrency() {
    const trimmed = newCurrencyName.trim();
    if (!trimmed) return;
    setAddingCurr(true);
    try {
      await addCurrencyToDb(trimmed, currencies.rawDocs);
      setNewCurrencyName('');
    } catch (err) {
      reportError(err, 'Could not add currency');
    } finally {
      setAddingCurr(false);
    }
  }
  async function handleDeleteCurrency(name) {
    const ok = await confirmAsync({
      title: `Remove currency ${name}?`,
      message: 'Trips already using it keep it; it just leaves the picker for new trips.',
      confirmLabel: 'Remove',
    });
    if (!ok) return;
    try {
      await deleteCurrencyFromDb(name, currencies.rawDocs);
    } catch (err) {
      reportError(err, 'Could not delete currency');
    }
  }

  // Payment Methods tab - moved here from the trip settings sheet, since a
  // payment method (a card, forex account, "Cash") is reused across every
  // trip, not scoped to one - the same reasoning that already put
  // currencies and members here instead of in the trip sheet.
  const [newPaymentMethodName, setNewPaymentMethodName] = useState('');
  const [showAddMethodForm, setShowAddMethodForm] = useState(false);
  const [editingMethod, setEditingMethod] = useState(null);
  async function handleSaveEditedMethod() {
    if (!editingMethod?.name.trim()) return;
    try {
      await updatePaymentMethodInDb(editingMethod.id, {
        name: editingMethod.name,
        type: editingMethod.type,
        owner: editingMethod.owner === SHARED_OWNER_LABEL ? '' : editingMethod.owner,
      });
      const linkedCard = creditCards.find((c) => c.paymentMethodId === editingMethod.id);
      if (linkedCard) {
        await updateCreditCardInDb(linkedCard.id, {
          name: editingMethod.name.trim(),
          owner: editingMethod.owner === SHARED_OWNER_LABEL ? '' : editingMethod.owner,
        });
      }
      setEditingMethod(null);
    } catch (err) {
      reportError(err, 'Could not update payment method');
    }
  }
  const [newPaymentMethodType, setNewPaymentMethodType] = useState('upi');
  const [newPaymentMethodOwner, setNewPaymentMethodOwner] = useState(SHARED_OWNER_LABEL);
  const [addingPaymentMethod, setAddingPaymentMethod] = useState(false);
  async function handleAddPaymentMethod() {
    const trimmed = newPaymentMethodName.trim();
    if (!trimmed) return;
    setAddingPaymentMethod(true);
    try {
      await addPaymentMethodToDb(trimmed, paymentMethodsData.rawDocs, {
        type: newPaymentMethodType,
        owner: newPaymentMethodOwner === SHARED_OWNER_LABEL ? '' : newPaymentMethodOwner,
      });
      setNewPaymentMethodName('');
    } catch (err) {
      reportError(err, 'Could not add payment method');
    } finally {
      setAddingPaymentMethod(false);
    }
  }
  async function handleDeletePaymentMethod(id, name) {
    if (creditCards.some((c) => c.paymentMethodId === id)) {
      notify('Linked to a Card', `"${name}" is linked to a tracked card - delete the card first.`);
      return;
    }
    const ok = await confirmAsync({
      title: `Remove payment method "${name}"?`,
      message: 'Existing entries keep showing it, but it leaves the picker.',
      confirmLabel: 'Remove',
    });
    if (!ok) return;
    try {
      await deletePaymentMethodFromDb(id);
    } catch (err) {
      reportError(err, 'Could not delete payment method');
    }
  }

  // One-time "most used first": count real entries, show the ranking, and only
  // then save it as the display order (see saveSortOrder).
  const [orderPreview, setOrderPreview] = useState(null);
  const [applyingOrder, setApplyingOrder] = useState(false);
  function previewCategoryOrder() {
    const isTravel = categoryLedger === 'travel';
    const docs = categories.rawDocs.filter((d) => d.name && (d.ledger === 'travel') === isTravel);
    const counts = countUsage(isTravel ? travelEntries : householdEntries, (e) => (e.category || '').trim().toLowerCase());
    const rows = rankByUsage(docs.map((d) => ({ id: d.id, name: d.name })), counts, (r) => r.name.trim().toLowerCase());
    setOrderPreview({ collection: 'categories', title: `${isTravel ? 'Travel' : LEDGER_NAME} categories`, rows });
  }
  function previewMethodOrder() {
    const instruments = buildPaymentInstruments(paymentMethodsData.rawDocs, creditCards);
    const counts = countUsage([...householdEntries, ...travelEntries], (e) => resolveInstrument(instruments, e)?.id || null);
    const rows = rankByUsage(
      paymentMethodsData.rawDocs.filter((d) => d.name).map((d) => ({ id: d.id, name: d.name })),
      counts,
      (r) => `method:${r.id}`,
    );
    setOrderPreview({ collection: 'paymentMethods', title: 'Payment methods', rows });
  }
  // A half-finished preview shouldn't follow you to another tab or ledger.
  useEffect(() => {
    setOrderPreview(null);
  }, [activeTab, categoryLedger]);
  async function applyOrder() {
    if (!orderPreview) return;
    setApplyingOrder(true);
    try {
      await saveSortOrder(orderPreview.collection, orderPreview.rows.map((r) => r.id));
      setOrderPreview(null);
    } catch (err) {
      reportError(err, 'Could not save the new order');
    } finally {
      setApplyingOrder(false);
    }
  }
  function renderOrderPreview(collection) {
    if (!orderPreview || orderPreview.collection !== collection) return null;
    return (
      <View className="rounded-xl border border-ink/15 bg-paper-card p-3 mb-3">
        <Text className="font-body-semibold text-sm text-ink mb-2">Most Used First - {orderPreview.title}</Text>
        {orderPreview.rows.map((r, i) => (
          <View key={r.id} className="flex-row items-center justify-between py-0.5">
            <Text className="font-body text-xs text-ink">{i + 1}. {r.name}</Text>
            <Text className="font-mono text-xs text-muted-text">{r.count} {r.count === 1 ? 'entry' : 'entries'}</Text>
          </View>
        ))}
        <Text className="font-body text-2xs text-muted-text mt-2">
          Unused ones keep their current order at the end. This is the order every picker will show; anything you add later goes to the end.
        </Text>
        <View className="flex-row gap-2 mt-3">
          <Pressable onPress={() => setOrderPreview(null)} className="flex-1 h-11 rounded-xl border border-ink/15 items-center justify-center">
            <Text className="font-body-semibold text-sm text-ink">Cancel</Text>
          </Pressable>
          <Pressable onPress={applyOrder} disabled={applyingOrder} className={`flex-1 h-11 rounded-xl bg-ledger-green items-center justify-center ${applyingOrder ? 'opacity-40' : ''}`}>
            <Text className="font-body-semibold text-sm text-white">{applyingOrder ? 'Saving...' : 'Use This Order'}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // Members tab
  const [newMemberName, setNewMemberName] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [savingMemberRename, setSavingMemberRename] = useState(false);
  async function handleAddMember() {
    const trimmed = newMemberName.trim();
    if (!trimmed) return;
    setAddingMember(true);
    try {
      await addMemberToDb(trimmed, membersData.rawDocs);
      setNewMemberName('');
    } catch (err) {
      reportError(err, 'Could not add member');
    } finally {
      setAddingMember(false);
    }
  }
  function handleDeleteMember(name) {
    if (dbMembers.length <= 1) {
      notify('At least one member is required.');
      return;
    }
    confirmAsync({
      title: `Delete member "${name}"?`,
      message: `Deletes the member. If any entries, cards, or payment methods still reference "${name}", this is blocked - rename them instead.`,
      confirmLabel: 'Delete',
    }).then((ok) => {
      if (ok) deleteMemberFromDb(name, membersData.rawDocs).catch((err) => reportError(err, 'Could not delete member'));
    });
  }
  async function handleSaveRenamedMember() {
    if (!editingMember?.name.trim()) return;
    setSavingMemberRename(true);
    try {
      await renameMemberInDb(editingMember.oldName, editingMember.name, membersData.rawDocs);
      setEditingMember(null);
    } catch (err) {
      reportError(err, 'Could not rename member');
    } finally {
      setSavingMemberRename(false);
    }
  }

  // Cards tab
  const [showAddCardForm, setShowAddCardForm] = useState(false);
  const [newCardMethodName, setNewCardMethodName] = useState('');
  const [newCardOwner, setNewCardOwner] = useState('');
  const [newCardStrategy, setNewCardStrategy] = useState(CARD_REWARD_STRATEGIES[0].key);
  const [newCardParams, setNewCardParams] = useState(() => ({ ...CARD_STRATEGY_DEFAULTS[CARD_REWARD_STRATEGIES[0].key] }));
  const [newCardBillingDay, setNewCardBillingDay] = useState('1');
  const [newCardDueOffset, setNewCardDueOffset] = useState('20');
  const [newCardAnnualFee, setNewCardAnnualFee] = useState('');
  const [newCardRenewalDate, setNewCardRenewalDate] = useState('');
  const [newCardAnnualStartingSpend, setNewCardAnnualStartingSpend] = useState('0');
  const [newCardQuarterlyStartingSpend, setNewCardQuarterlyStartingSpend] = useState('0');
  const [newCardStartingPoints, setNewCardStartingPoints] = useState('0');
  const [addingCard, setAddingCard] = useState(false);
  const [cardMessage, setCardMessage] = useState('');
  const [editingCardId, setEditingCardId] = useState(null);
  const [editCardDrafts, setEditCardDrafts] = useState({});
  const [editingRulesCardId, setEditingRulesCardId] = useState(null);
  const [newVersionEffectiveFrom, setNewVersionEffectiveFrom] = useState(todayISO());
  const [newVersionParams, setNewVersionParams] = useState({});
  const [savingRuleVersion, setSavingRuleVersion] = useState(false);

  useEffect(() => {
    if (!newCardOwner && dbMembers.length) setNewCardOwner(dbMembers[0]);
  }, [dbMembers.join('|')]);
  useEffect(() => {
    if (visible) setShowAddCardForm(creditCards.length === 0);
  }, [visible]);

  function handleNewCardStrategyChange(strategyKey) {
    setNewCardStrategy(strategyKey);
    setNewCardParams({ ...CARD_STRATEGY_DEFAULTS[strategyKey] });
  }

  const unlinkedCards = getUnlinkedCards(paymentMethodsData.rawDocs, creditCards);
  const linkedMethodIds = new Set(creditCards.map((c) => c.paymentMethodId).filter(Boolean));
  const linkableMethods = paymentMethodsData.rawDocs.filter(
    (d) => !linkedMethodIds.has(d.id) && normalizeInstrumentType(d.type, d.name) === 'credit',
  );
  const selectedCardMethod = linkableMethods.find((d) => d.name === newCardMethodName) || null;
  const [linkingCards, setLinkingCards] = useState(false);
  async function handleLinkExistingCards() {
    setLinkingCards(true);
    try {
      await linkCardsToPaymentMethods(unlinkedCards, paymentMethodsData.rawDocs);
    } catch (err) {
      reportError(err, 'Could not link cards to payment methods');
    } finally {
      setLinkingCards(false);
    }
  }

  async function handleAddCard() {
    if (!selectedCardMethod) return;
    const trimmed = selectedCardMethod.name.trim();
    setAddingCard(true);
    setCardMessage('');
    try {
      const coercedParams = coerceStrategyParams(newCardStrategy, newCardParams);
      await addCreditCardToDb({
        name: trimmed,
        owner: selectedCardMethod.owner || newCardOwner,
        paymentMethodId: selectedCardMethod.id,
        rewardStrategy: newCardStrategy,
        strategyParamsHistory: [{ effectiveFrom: todayISO(), params: coercedParams }],
        billingCycleDay: Math.min(31, Math.max(1, Math.round(Number(newCardBillingDay)) || 1)),
        dueDateOffsetDays: Math.max(0, Math.round(Number(newCardDueOffset)) || 0),
        annualFee: newCardAnnualFee ? Math.max(0, parseAmountInput(newCardAnnualFee) || 0) : null,
        renewalDate: newCardRenewalDate || null,
        annualMilestoneAnchorMonth: getCardAnniversaryMonth({ renewalDate: newCardRenewalDate }),
        // Keyed by period (quarterlyStartingSpend / annualStartingSpend), not
        // one shared field per card - see getQuarterStartingSpend.
        annualStartingSpend: {
          [getCardYearWindow({ renewalDate: newCardRenewalDate, billingCycleDay: Math.min(31, Math.max(1, Math.round(Number(newCardBillingDay)) || 1)) }, todayISO()).periodStart]:
            Math.max(0, parseAmountInput(newCardAnnualStartingSpend) || 0),
        },
        ...(CARD_STRATEGY_DEFAULTS[newCardStrategy]?.quarterlyMilestoneTarget
          ? { quarterlyStartingSpend: { [getQuarterBounds(todayISO()).quarterStart]: Math.max(0, parseAmountInput(newCardQuarterlyStartingSpend) || 0) } }
          : {}),
        startingRewardPoints: CARD_REWARD_STRATEGIES.find((s) => s.key === newCardStrategy)?.unit === 'points'
          ? Math.max(0, parseAmountInput(newCardStartingPoints) || 0)
          : 0,
        active: true,
      });
      setNewCardMethodName('');
      setNewCardAnnualStartingSpend('0');
      setNewCardQuarterlyStartingSpend('0');
      setNewCardStartingPoints('0');
      setNewCardBillingDay('1');
      setNewCardDueOffset('20');
      setNewCardAnnualFee('');
      setNewCardRenewalDate('');
      setNewCardParams({ ...CARD_STRATEGY_DEFAULTS[newCardStrategy] });
      setCardMessage(`${trimmed} added.`);
      setShowAddCardForm(false);
    } catch (err) {
      reportError(err, 'Could not add card');
      setCardMessage(`Failed to save: ${err?.message || err}`);
    } finally {
      setAddingCard(false);
    }
  }

  function startEditCard(card) {
    setEditingCardId(card.id);
    setEditCardDrafts({
      name: card.name,
      owner: card.owner || '',
      billingCycleDay: String(card.billingCycleDay ?? 1),
      dueDateOffsetDays: String(card.dueDateOffsetDays ?? 20),
      annualFee: card.annualFee ? String(card.annualFee) : '',
      // Cards set up before the anniversary date existed only have its month: show that
      // month's start so the field is not blank, and saving makes it the card's date.
      renewalDate:
        card.renewalDate ||
        (card.annualMilestoneAnchorMonth ? getCardYearWindow(card, todayISO()).periodStart : ''),
      // Opening balances for the CURRENT card year / quarter, so a wrong figure typed when the
      // card was added can be amended in place (stored under that period's key on save).
      annualStartingSpend: String(getAnnualStartingSpend(card, getCardYearWindow(card, todayISO()).periodStart) || ''),
      quarterlyStartingSpend: String(getQuarterStartingSpend(card, getQuarterBounds(todayISO()).quarterStart) || ''),
      startingRewardPoints: card.startingRewardPoints ? String(card.startingRewardPoints) : '',
    });
  }
  async function saveEditCard(cardId) {
    try {
      const card = creditCards.find((c) => c.id === cardId);
      // The card's year starts in its anniversary date's month; the old stored month follows it.
      const oldAnchorMonth = getCardAnniversaryMonth(card);
      const newAnchorMonth = editCardDrafts.renewalDate ? getCardAnniversaryMonth({ renewalDate: editCardDrafts.renewalDate }) : oldAnchorMonth;
      const newBillingDay = Math.min(31, Math.max(1, Math.round(Number(editCardDrafts.billingCycleDay)) || 1));
      const newPeriodStart = getCardYearWindow({ ...card, renewalDate: editCardDrafts.renewalDate || card?.renewalDate, annualMilestoneAnchorMonth: newAnchorMonth, billingCycleDay: newBillingDay }, todayISO()).periodStart;
      // The draft already holds the figure for the card year being viewed (carried over if the
      // anniversary month moved it), so store it under the new period's key. Any older key for the
      // same year-month is dropped so there is only one figure for that card year.
      const annualStartingSpend = { ...(card?.annualStartingSpend || {}) };
      Object.keys(annualStartingSpend).forEach((k) => {
        if (k !== newPeriodStart && k.slice(0, 7) === newPeriodStart.slice(0, 7)) delete annualStartingSpend[k];
      });
      annualStartingSpend[newPeriodStart] = Math.max(0, parseAmountInput(editCardDrafts.annualStartingSpend) || 0);
      const hasQuarterly = !!CARD_STRATEGY_DEFAULTS[card?.rewardStrategy]?.quarterlyMilestoneTarget;
      const isPoints = CARD_REWARD_STRATEGIES.find((s) => s.key === card?.rewardStrategy)?.unit === 'points';
      await updateCreditCardInDb(cardId, {
        billingCycleDay: Math.min(31, Math.max(1, Math.round(Number(editCardDrafts.billingCycleDay)) || 1)),
        dueDateOffsetDays: Math.max(0, Math.round(Number(editCardDrafts.dueDateOffsetDays)) || 0),
        annualFee: editCardDrafts.annualFee ? Math.max(0, parseAmountInput(editCardDrafts.annualFee) || 0) : null,
        renewalDate: editCardDrafts.renewalDate || null,
        annualMilestoneAnchorMonth: newAnchorMonth,
        annualStartingSpend,
        ...(hasQuarterly
          ? { quarterlyStartingSpend: { ...(card?.quarterlyStartingSpend || {}), [getQuarterBounds(todayISO()).quarterStart]: Math.max(0, parseAmountInput(editCardDrafts.quarterlyStartingSpend) || 0) } }
          : {}),
        ...(isPoints ? { startingRewardPoints: Math.max(0, parseAmountInput(editCardDrafts.startingRewardPoints) || 0) } : {}),
      });
      setEditingCardId(null);
    } catch (err) {
      reportError(err, 'Could not save card');
      setCardMessage(`Failed to save: ${err?.message || err}`);
    }
  }
  function handleDeleteCard(card) {
    confirmAsync({
      title: `Delete "${card.name}"?`,
      message: "Its transactions and billing cycle history will stay in storage but won't be reachable from the app anymore.",
      confirmLabel: 'Delete',
    }).then((ok) => {
      if (ok) deleteCreditCardFromDb(card.id).catch((err) => {
        reportError(err, 'Could not delete card');
        setCardMessage(`Failed to delete: ${err?.message || err}`);
      });
    });
  }

  function startEditRules(card) {
    setEditingRulesCardId(card.id);
    setNewVersionEffectiveFrom(todayISO());
    setNewVersionParams({ ...resolveStrategyParamsForDate(card.strategyParamsHistory, todayISO()) });
  }
  function updateCategoryField(index, field, value) {
    setNewVersionParams((prev) => {
      const cats = [...(prev.categories || [])];
      const current = cats[index];
      const next = { ...current, [field]: value };
      if (field === 'label' && !current.key) {
        next.key = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
      }
      cats[index] = next;
      return { ...prev, categories: cats };
    });
  }
  function addCategoryRow() {
    setNewVersionParams((prev) => ({
      ...prev,
      categories: [...(prev.categories || []), { key: '', label: '', multiplier: 1, capAmount: null, capPeriod: null }],
    }));
  }
  function removeCategoryRow(index) {
    setNewVersionParams((prev) => ({ ...prev, categories: (prev.categories || []).filter((_, i) => i !== index) }));
  }
  async function saveNewRuleVersion(card) {
    if (!newVersionEffectiveFrom) return;
    setSavingRuleVersion(true);
    try {
      const coercedParams = coerceStrategyParams(card.rewardStrategy, newVersionParams);
      if (coercedParams.categories) {
        coercedParams.categories = coercedParams.categories.filter((c) => c.key && c.label);
      }
      const history = card.strategyParamsHistory || [];
      const withoutSameDate = history.filter((v) => v.effectiveFrom !== newVersionEffectiveFrom);
      const updatedHistory = [...withoutSameDate, { effectiveFrom: newVersionEffectiveFrom, params: coercedParams }]
        .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
      await updateCreditCardInDb(card.id, { strategyParamsHistory: updatedHistory });
      setEditingRulesCardId(null);
    } catch (err) {
      reportError(err, 'Could not save rule version');
      setCardMessage(`Failed to save rule version: ${err?.message || err}`);
    } finally {
      setSavingRuleVersion(false);
    }
  }

  // PIN tab
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinMessage, setPinMessage] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const pinCurrentlyEnabled = Boolean(pinConfig.enabled && (pinConfig.pinHash || pinConfig.legacyPin));

  useEffect(() => {
    if (visible) {
      setNewPin('');
      setCurrentPinInput('');
      setPinMessage('');
    }
  }, [visible]);

  // Changing or turning off an already-enabled PIN needs the CURRENT PIN
  // first - anyone holding an unlocked phone used to be able to switch the
  // PIN off, or set a new one, with no proof they knew the old one.
  async function handleSavePinConfig(enabledOverride = null) {
    const enabled = enabledOverride !== null ? enabledOverride : pinConfig.enabled;
    if (pinCurrentlyEnabled) {
      if (currentPinInput.length !== 4) {
        setPinMessage('Enter the current PIN first.');
        return;
      }
      if (!(await verifyPin(currentPinInput, pinConfig))) {
        setPinMessage('That current PIN is wrong.');
        return;
      }
    }
    setSavingPin(true);
    try {
      if (enabled) {
        const cleanPin = newPin.trim();
        if (cleanPin.length !== 4) {
          setPinMessage('PIN must be exactly 4 digits.');
          return;
        }
        await savePinConfigToDb({ pinHash: await hashPin(cleanPin), enabled: true });
        setPinMessage('Security PIN saved & synced to cloud!');
      } else {
        await savePinConfigToDb({ pinHash: pinConfig.pinHash, enabled: false });
        setPinMessage('Security PIN disabled.');
      }
      setNewPin('');
      setCurrentPinInput('');
    } catch (err) {
      reportError(err, 'Could not save security PIN settings');
      setPinMessage(`Could not save: ${err?.message || err}`);
    } finally {
      setSavingPin(false);
    }
  }

  const hasFirebase = isFirebaseConfigured();

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }}>
      <View className="flex-1 bg-black/40 items-center justify-center px-2.5">
        <View
          className="w-full rounded-2xl bg-paper-card border border-ink/15 overflow-hidden"
          style={{ maxWidth: 576, height: Math.round(windowHeight * 0.92), ...shadowStyle({ color: '#000000', x: 0, y: 20, blur: 30, opacity: 0.25 }) }}
        >
        <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-ink/10 bg-paper/60">
          <View className="flex-row items-center gap-2 flex-1">
            <Text className="font-display text-base text-ink" numberOfLines={1}>
              Settings & Configuration
            </Text>
            <View className={`px-2 py-0.5 rounded-full ${hasFirebase ? 'bg-ledger-green/15' : 'bg-mustard/20'}`}>
              <Text className={`font-body-semibold text-[10px] ${hasFirebase ? 'text-ledger-green' : 'text-mustard'}`}>
                {hasFirebase ? 'Synced' : 'Not Synced'}
              </Text>
            </View>
          </View>
          <Pressable onPress={onClose} className="w-8 h-8 rounded-full border border-ink/15 bg-paper items-center justify-center">
            <Text className="font-body-semibold text-ink">✕</Text>
          </Pressable>
        </View>

        {activeTab !== HOME_TAB && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="border-b border-ink/10 bg-paper/30"
            contentContainerStyle={{ paddingHorizontal: 12, alignItems: 'center', gap: 4 }}
            style={{ flexGrow: 0, flexShrink: 0, height: 44 }}
            keyboardShouldPersistTaps="handled"
          >
            <Pressable onPress={() => setActiveTab(HOME_TAB)} className="px-2 py-3 mr-1">
              <Text className="font-body-semibold text-xs text-muted-text">← All Settings</Text>
            </Pressable>
            {(tabToGroup[activeTab]?.tabs || [activeTab]).map((key) => {
              const t = TABS.find((tab) => tab.key === key);
              if (!t) return null;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setActiveTab(t.key)}
                  className={`px-3 py-3 border-b-2 ${activeTab === t.key ? 'border-ledger-green' : 'border-transparent'}`}
                >
                  <Text className={`font-body-semibold text-xs ${activeTab === t.key ? 'text-ledger-green' : 'text-muted-text'}`}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {activeTab === HOME_TAB && (
            <View className="flex-row flex-wrap" style={{ gap: 10 }}>
              {tabGroups.map((g) => (
                <Pressable
                  key={g.key}
                  onPress={() => setActiveTab(g.tabs[0])}
                  className="w-full sm:w-[calc(50%-5px)] rounded-xl border border-ink/15 bg-paper p-4"
                >
                  <Text className="font-display text-base text-ink mb-0.5">{g.icon} {g.label}</Text>
                  <Text className="font-body text-xs text-muted-text">{g.description}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {activeTab === 'categories' && (
            <View>
              <Text className="font-body-semibold text-sm text-ink mb-0.5">Manage Categories Database</Text>
              <Text className="font-body text-xs text-muted-text mb-3">Categories stored here are synchronized in real-time across devices.</Text>

              {FEATURES.travel ? (
                <View className="flex-row gap-2 mb-3">
                  <Pressable
                    onPress={() => setCategoryLedger('household')}
                    className={`flex-1 min-h-9 rounded-lg items-center justify-center border ${categoryLedger === 'household' ? 'bg-ledger-green border-ledger-green' : 'border-ink/15 bg-paper'}`}
                  >
                    <Text className={`font-body-semibold text-xs ${categoryLedger === 'household' ? 'text-white' : 'text-ink'}`}>🏠 Household</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setCategoryLedger('travel')}
                    className={`flex-1 min-h-9 rounded-lg items-center justify-center border ${categoryLedger === 'travel' ? 'bg-ledger-green border-ledger-green' : 'border-ink/15 bg-paper'}`}
                  >
                    <Text className={`font-body-semibold text-xs ${categoryLedger === 'travel' ? 'text-white' : 'text-ink'}`}>✈️ Travel</Text>
                  </Pressable>
                </View>
              ) : null}

              <View className="flex-row gap-2 mb-3">
                <TextInput
                  value={newCatName}
                  onChangeText={setNewCatName}
                  placeholder={`New ${categoryLedger === 'travel' ? 'travel' : LEDGER_NAME.toLowerCase()} category name...`}
                  className={`${input} flex-1 mb-0 h-11`}
                />
                <Pressable onPress={handleAddCategory} disabled={addingCat || !newCatName.trim()} className="h-11 px-5 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50">
                  <Text className="font-body-semibold text-white text-sm">{addingCat ? 'Saving...' : 'Add'}</Text>
                </Pressable>
              </View>

              {renderOrderPreview('categories')}
              {orderPreview?.collection !== 'categories' && (
                <Pressable onPress={previewCategoryOrder} className="self-start mb-3">
                  <Text className="font-body-semibold text-xs text-ledger-green">↕ Sort by Most Used (one-time)</Text>
                </Pressable>
              )}
              <Text className={activeListCaption}>Active Database Categories ({categoriesList.length})</Text>
              <View className="flex-row flex-wrap mt-1">
                {categoriesList.map((cat) =>
                  editingCategory?.oldName === cat ? (
                    <View key={cat} className="w-full rounded-xl border border-ink/15 bg-paper-card p-3 mb-2" style={{ gap: 8 }}>
                      <TextInput
                        value={editingCategory.name}
                        onChangeText={(v) => setEditingCategory((p) => ({ ...p, name: v }))}
                        className={`${input} mb-0`}
                      />
                      <Text className="font-body text-2xs text-muted-text">
                        Renames every entry, budget, and recurring rule that already used "{cat}" too.
                      </Text>
                      <View className="flex-row gap-2">
                        <Pressable onPress={() => setEditingCategory(null)} className="flex-1 min-h-10 rounded-lg border border-ink/15 items-center justify-center">
                          <Text className="font-body-semibold text-xs text-ink">Cancel</Text>
                        </Pressable>
                        <Pressable
                          onPress={handleSaveRenamedCategory}
                          disabled={savingCategoryRename || !editingCategory.name.trim()}
                          className="flex-1 min-h-10 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50"
                        >
                          <Text className="font-body-semibold text-xs text-white">{savingCategoryRename ? 'Renaming...' : 'Save'}</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <Tag key={cat} label={cat} onRemove={() => handleDeleteCategory(cat)} onEdit={() => setEditingCategory({ oldName: cat, name: cat })} />
                  ),
                )}
              </View>
            </View>
          )}

          {activeTab === 'budgets' && (
            <View>
              <Text className="font-body-semibold text-sm text-ink mb-0.5">Overall Monthly Budget</Text>
              <Text className="font-body text-xs text-muted-text mb-3">
                Optional - a single whole-month cap across every category, on top of (not instead of) the per-category limits below. Feeds This Month's Forecast {IS_SHARED_EDITION ? 'in the group' : 'on the Household tab'}.
              </Text>
              <View className="flex-row gap-2 mb-5">
                <TextInput
                  value={overallBudgetDraft}
                  onChangeText={setOverallBudgetDraft}
                  onFocus={() => setFocusedOverallBudget(true)}
                  onBlur={() => {
                    setFocusedOverallBudget(false);
                    persistOverallBudget();
                  }}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 60000"
                  className={`${input} flex-1 mb-0 h-11`}
                />
                {overallBudget != null && (
                  <Pressable
                    onPress={() => {
                      setOverallBudgetDraft('');
                      deleteOverallBudget().catch((err) => setBudgetMessage(`Failed to save: ${err?.message || err}`));
                    }}
                    className="h-11 px-4 rounded-xl border border-ink/15 items-center justify-center"
                  >
                    <Text className="font-body-semibold text-ink text-sm">Clear</Text>
                  </Pressable>
                )}
              </View>

              <Text className="font-body-semibold text-sm text-ink mb-0.5">{LEDGER_NAME} Category Budgets</Text>
              <Text className="font-body text-xs text-muted-text mb-3">
                Pick a category and set a monthly limit - it applies every month, not just this one. Nothing is flagged until you set one. Warns at 80% of the limit, alerts once it's exceeded.
              </Text>
              {budgetMessage ? <Text className="font-body text-xs text-stamp-red mb-3">{budgetMessage}</Text> : null}

              {unbudgetedCategories.length > 0 && (
                <>
                  <View className="mb-3">
                    <PickerField label="Category" value={newBudgetCategory || 'Select a Category...'} options={unbudgetedCategories} onChange={setNewBudgetCategory} />
                  </View>
                  <View className="flex-row gap-2 mb-3">
                    <TextInput
                      value={newBudgetAmount}
                      onChangeText={setNewBudgetAmount}
                      keyboardType="decimal-pad"
                      placeholder="Limit (₹)"
                      className={`${input} flex-1 mb-0 h-11`}
                    />
                    <Pressable
                      onPress={handleAddBudget}
                      disabled={!newBudgetCategory || !newBudgetAmount || savingBudgetCat === newBudgetCategory}
                      className="h-11 px-5 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50"
                    >
                      <Text className="font-body-semibold text-white text-sm">Add</Text>
                    </Pressable>
                  </View>
                </>
              )}
              {categories.household.length === 0 && (
                <Text className="font-body text-xs text-muted-text mb-3">No {LEDGER_NAME.toLowerCase()} categories yet - add some in the Categories tab first.</Text>
              )}
              {categories.household.length > 0 && unbudgetedCategories.length === 0 && (
                <Text className="font-body text-xs text-muted-text mb-3">Every category already has a budget set.</Text>
              )}

              {householdBudgetStatus.map((s) => (
                <View key={s.category} className="mb-4">
                  <View className="flex-row items-center justify-between mb-1">
                    <Text className="font-body-medium text-sm text-ink">{s.category}</Text>
                    <View className="flex-row items-center gap-1.5">
                      <TextInput
                        value={String(budgetDrafts[s.category] ?? '')}
                        onChangeText={(v) => setBudgetDrafts((prev) => ({ ...prev, [s.category]: v }))}
                        onFocus={() => setFocusedBudgetCategory(s.category)}
                        onBlur={() => {
                          setFocusedBudgetCategory(null);
                          const amount = parseAmountInput(budgetDrafts[s.category]);
                          if (amount > 0) persistBudget(s.category, amount);
                        }}
                        keyboardType="decimal-pad"
                        className="w-24 min-h-8 font-body text-sm text-ink border border-ink/15 rounded-lg px-2 py-1 bg-paper text-right"
                      />
                      <Pressable onPress={() => handleRemoveBudget(s.category)}>
                        <Text className="font-body-semibold text-xs text-muted-text">✕</Text>
                      </Pressable>
                    </View>
                  </View>
                  <View className="w-full h-1.5 rounded-full bg-ink/10 overflow-hidden">
                    <View
                      className={`h-full rounded-full ${s.pctUsed >= 1 ? 'bg-stamp-red' : s.pctUsed >= 0.8 ? 'bg-mustard' : 'bg-ledger-green'}`}
                      style={{ width: `${Math.min(s.pctUsed * 100, 100)}%` }}
                    />
                  </View>
                  <Text className="font-body text-2xs text-muted-text mt-1">
                    {formatCurrency(s.spent)} of {formatCurrency(s.limit)} this month ({Math.round(s.pctUsed * 100)}%)
                  </Text>
                  {s.previous && (
                    <View className="flex-row items-center gap-1 mt-0.5">
                      <View
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          s.previous.pctUsed >= 1 ? 'bg-stamp-red' : s.previous.pctUsed >= 0.8 ? 'bg-mustard' : 'bg-ledger-green'
                        }`}
                      />
                      <Text className="font-body text-2xs text-muted-text">
                        Last month: {formatCurrency(s.previous.spent)} ({Math.round(s.previous.pctUsed * 100)}%{s.previous.pctUsed >= 1 ? ' - over' : ''})
                      </Text>
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}

          {activeTab === 'recurring' && (
            <View>
              <Text className="font-body-semibold text-sm text-ink mb-0.5">Recurring Household Expenses</Text>
              <Text className="font-body text-xs text-muted-text mb-3">
                Rent, subscriptions, utilities - bills that repeat every month. Each rule auto-creates this month's entry the next time the app is opened; nothing is added before you save the rule.
              </Text>

              <View className="rounded-xl border border-ink/10 bg-paper/60 p-3.5 mb-3">
                <View className="flex-row flex-wrap" style={{ gap: 12 }}>
                  <View className="w-full sm:w-[calc(50%-6px)]">
                    <PickerField label="Category" value={newRuleCategory || 'Select a Category...'} options={categories.household} onChange={setNewRuleCategory} />
                  </View>
                  <View className="w-full sm:w-[calc(50%-6px)]">
                    <PickerField label="Who Pays" value={newRulePayer} options={dbMembers} onChange={setNewRulePayer} />
                  </View>
                </View>
                <View className="flex-row flex-wrap mt-3" style={{ gap: 12 }}>
                  <View className="w-full sm:w-[calc(50%-6px)]">
                    <Text className={label}>Amount (₹)</Text>
                    <TextInput value={newRuleAmount} onChangeText={setNewRuleAmount} keyboardType="decimal-pad" placeholder="0.00" className={input} />
                  </View>
                  <View className="w-full sm:w-[calc(50%-6px)]">
                    <Text className={label}>Day of Month</Text>
                    <TextInput value={newRuleDay} onChangeText={setNewRuleDay} keyboardType="number-pad" className={input} />
                  </View>
                </View>
                <View className="mt-3">
                  <PickerField label="Split Type" value={newRuleSplitType} options={RULE_SPLIT_TYPE_OPTIONS} onChange={setNewRuleSplitType} />
                </View>
                {newRuleSplitType === 'owed' && (
                  <View className="mt-3">
                    <PickerField label="Owed by" value={newRuleOwedBy || 'Owed by...'} options={dbMembers.filter((m) => m !== newRulePayer)} onChange={setNewRuleOwedBy} />
                  </View>
                )}
                {newRuleSplitType === 'custom' && (
                  <CustomSplitEditor members={dbMembers} total={parseAmountInput(newRuleAmount) || 0} shares={newRuleShares} onChange={setNewRuleShares} />
                )}
                <View className="flex-row flex-wrap mt-3" style={{ gap: 12 }}>
                  <View className="w-full sm:w-[calc(50%-6px)]">
                    <PickerField label="Payment Method" value={newRulePaymentMethod || 'None'} options={rulePaymentMethodOptions} onChange={setNewRulePaymentMethod} />
                  </View>
                  <View className="w-full sm:w-[calc(50%-6px)]">
                    <PickerField label="Repeats" value={newRuleFrequency} options={RULE_FREQUENCY_OPTIONS} onChange={setNewRuleFrequency} />
                  </View>
                </View>
                <View className="mt-3">
                  <Text className={label}>Ends on (optional)</Text>
                  <DateField value={newRuleEndDate} onChange={setNewRuleEndDate} placeholder="YYYY-MM-DD" className={input} />
                  <Text className="font-body text-2xs text-muted-text -mt-2 mb-3">Leave blank to repeat indefinitely - e.g. set this for a 12-month EMI.</Text>
                </View>
                <View className="mt-0">
                  <Text className={label}>Note (optional)</Text>
                  <TextInput value={newRuleNote} onChangeText={setNewRuleNote} placeholder="e.g. Rent" className={input} />
                </View>

                <Pressable
                  onPress={handleAddRule}
                  disabled={addingRule || !newRuleCategory || !newRuleAmount || newRuleSharesInvalid || newRuleInvalid}
                  className={`mt-3 min-h-10 rounded-xl bg-ledger-green items-center justify-center ${addingRule || !newRuleCategory || !newRuleAmount || newRuleSharesInvalid || newRuleInvalid ? 'opacity-50' : ''}`}
                >
                  <Text className="font-body-semibold text-white text-sm">{addingRule ? 'Saving...' : 'Add Recurring Rule'}</Text>
                </Pressable>
                {ruleMessage ? <Text className="font-body text-xs text-muted-text mt-3">{ruleMessage}</Text> : null}
              </View>

              {recurringRules.length === 0 ? (
                <Text className="font-body text-xs text-muted-text">No recurring rules yet.</Text>
              ) : (
                recurringRules.map((rule) =>
                  editingRule?.id === rule.id ? (
                    <View key={rule.id} className="rounded-xl border border-ledger-green/40 bg-paper-card p-3.5 mb-2" style={{ gap: 10 }}>
                      <View className="flex-row flex-wrap" style={{ gap: 12 }}>
                        <View className="w-full sm:w-[calc(50%-6px)]">
                          <PickerField label="Category" value={editingRule.category} options={categories.household} onChange={(v) => setEditingRule((p) => ({ ...p, category: v }))} />
                        </View>
                        <View className="w-full sm:w-[calc(50%-6px)]">
                          <PickerField label="Who Pays" value={editingRule.payer} options={dbMembers} onChange={(v) => setEditingRule((p) => ({ ...p, payer: v }))} />
                        </View>
                      </View>
                      <View className="flex-row flex-wrap" style={{ gap: 12 }}>
                        <View className="w-full sm:w-[calc(50%-6px)]">
                          <Text className={label}>Amount (₹)</Text>
                          <TextInput
                            value={editingRule.amount}
                            onChangeText={(v) => setEditingRule((p) => ({ ...p, amount: v }))}
                            keyboardType="decimal-pad"
                            className={`${input} mb-0`}
                          />
                        </View>
                        <View className="w-full sm:w-[calc(50%-6px)]">
                          <Text className={label}>Day of Month</Text>
                          <TextInput
                            value={editingRule.dayOfMonth}
                            onChangeText={(v) => setEditingRule((p) => ({ ...p, dayOfMonth: v }))}
                            keyboardType="number-pad"
                            className={`${input} mb-0`}
                          />
                        </View>
                      </View>
                      <PickerField label="Split Type" value={editingRule.splitType} options={RULE_SPLIT_TYPE_OPTIONS} onChange={(v) => setEditingRule((p) => ({ ...p, splitType: v }))} />
                      {editingRule.splitType === 'owed' && (
                        <PickerField
                          label="Owed by"
                          value={editingRule.owedBy || 'Owed by...'}
                          options={dbMembers.filter((m) => m !== editingRule.payer)}
                          onChange={(v) => setEditingRule((p) => ({ ...p, owedBy: v }))}
                        />
                      )}
                      {editingRule.splitType === 'custom' && (
                        <CustomSplitEditor
                          members={dbMembers}
                          total={parseAmountInput(editingRule.amount) || 0}
                          shares={editingRule.splitShares}
                          onChange={(v) => setEditingRule((p) => ({ ...p, splitShares: v }))}
                        />
                      )}
                      <View className="flex-row flex-wrap" style={{ gap: 12 }}>
                        <View className="w-full sm:w-[calc(50%-6px)]">
                          <PickerField
                            label="Payment Method"
                            value={editingRule.paymentMethod || 'None'}
                            options={rulePaymentMethodOptions}
                            onChange={(v) => setEditingRule((p) => ({ ...p, paymentMethod: v }))}
                          />
                        </View>
                        <View className="w-full sm:w-[calc(50%-6px)]">
                          <PickerField label="Repeats" value={editingRule.frequency} options={RULE_FREQUENCY_OPTIONS} onChange={(v) => setEditingRule((p) => ({ ...p, frequency: v }))} />
                        </View>
                      </View>
                      <View>
                        <Text className={label}>Ends on (optional)</Text>
                        <DateField value={editingRule.endDate} onChange={(v) => setEditingRule((p) => ({ ...p, endDate: v }))} placeholder="YYYY-MM-DD" className={input} />
                      </View>
                      <View>
                        <Text className={label}>Note (optional)</Text>
                        <TextInput value={editingRule.note} onChangeText={(v) => setEditingRule((p) => ({ ...p, note: v }))} placeholder="e.g. Rent" className={`${input} mb-0`} />
                      </View>
                      <Text className="font-body text-2xs text-muted-text">
                        Changes only affect entries this rule creates from now on - anything already generated stays as it is.
                      </Text>
                      <View className="flex-row gap-2">
                        <Pressable onPress={() => setEditingRule(null)} className="flex-1 min-h-10 rounded-lg border border-ink/15 items-center justify-center">
                          <Text className="font-body-semibold text-xs text-ink">Cancel</Text>
                        </Pressable>
                        <Pressable
                          onPress={handleSaveEditedRule}
                          disabled={savingRuleEdit}
                          className="flex-1 min-h-10 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50"
                        >
                          <Text className="font-body-semibold text-xs text-white">{savingRuleEdit ? 'Saving...' : 'Save'}</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <View key={rule.id} className={`rounded-xl border border-ink/10 bg-paper-card px-3.5 py-3 mb-2 ${rule.active === false ? 'opacity-60' : ''}`}>
                      <View className="flex-row items-start justify-between gap-2">
                        <Text className="font-body-medium text-sm text-ink flex-1">
                          {rule.category} - {formatCurrency(rule.amount)}
                          {rule.active === false ? ' (paused)' : ''}
                        </Text>
                        <View className="flex-row items-center gap-2">
                          <Pressable onPress={() => handleStartEditRule(rule)} hitSlop={6}>
                            <Text className="font-body-semibold text-xs text-muted-text">✎</Text>
                          </Pressable>
                          <Pressable onPress={() => handleTogglePauseRule(rule)} hitSlop={6}>
                            <Text className="font-body-semibold text-xs text-muted-text">{rule.active === false ? '▶' : '⏸'}</Text>
                          </Pressable>
                          <Pressable onPress={() => handleRemoveRule(rule.id)} hitSlop={6}>
                            <Text className="font-body-semibold text-xs text-muted-text">✕</Text>
                          </Pressable>
                        </View>
                      </View>
                      <Text className="font-body text-2xs text-muted-text mt-0.5">
                        Every {RULE_FREQUENCY_LABELS[rule.frequency] || 'month'} on day {rule.dayOfMonth} · {rule.payer} pays
                        {rule.paymentMethod ? ` via ${rule.paymentMethod}` : ''}
                        {rule.endDate ? ` · ends ${rule.endDate}` : ''}
                        {rule.note ? ` · ${rule.note}` : ''}
                      </Text>
                    </View>
                  ),
                )
              )}
            </View>
          )}

          {activeTab === 'reminders' && (
            <View>
              <Text className="font-body-semibold text-sm text-ink mb-0.5">Payment Reminders</Text>
              <Text className="font-body text-xs text-muted-text mb-3">
                A nudge when the household balance owed crosses an amount you set - in-app only, there's no push notification without a backend.
              </Text>

              <Pressable
                onPress={() => handleReminderToggle(!reminderDraft.enabled)}
                className="flex-row items-center justify-between rounded-xl border border-ink/10 bg-paper/60 px-3.5 py-3 mb-3"
              >
                <Text className="font-body-medium text-sm text-ink flex-1 mr-2">Remind us about unsettled balances</Text>
                {/* Web uses a plain OS checkbox here, not a pill toggle - the
                    pill Switch look is reserved for Security PIN below, which
                    web also renders as a hand-rolled pill. */}
                <View
                  className={`w-5 h-5 rounded border items-center justify-center ${
                    reminderDraft.enabled ? 'bg-ledger-green border-ledger-green' : 'border-ink/30 bg-paper'
                  }`}
                >
                  {reminderDraft.enabled && <Text className="text-white text-xs">✓</Text>}
                </View>
              </Pressable>

              <View className="flex-row items-center gap-2.5">
                <Text className="font-body text-sm text-ink">Remind When Balance Exceeds</Text>
                <TextInput
                  value={String(reminderDraft.amountThreshold)}
                  onChangeText={(v) => setReminderDraft((prev) => ({ ...prev, amountThreshold: v }))}
                  onBlur={handleReminderThresholdBlur}
                  editable={reminderDraft.enabled}
                  keyboardType="decimal-pad"
                  placeholder="₹"
                  className={`w-24 min-h-10 font-body text-sm text-ink border border-ink/15 rounded-xl px-3 bg-paper text-center ${!reminderDraft.enabled ? 'opacity-50' : ''}`}
                />
              </View>
              {reminderMessage ? <Text className="font-body text-xs text-muted-text mt-2">{reminderMessage}</Text> : null}
            </View>
          )}

          {activeTab === 'currencies' && (
            <View>
              <Text className="font-body-semibold text-sm text-ink mb-0.5">Manage Currencies Database</Text>
              <Text className="font-body text-xs text-muted-text mb-3">Currencies stored in the database are selectable for entries and trips.</Text>
              <View className="flex-row gap-2 mb-3">
                <TextInput
                  value={newCurrencyName}
                  onChangeText={(v) => setNewCurrencyName(v.toUpperCase())}
                  placeholder="New Currency Code (e.g. CAD, AUD, CHF)..."
                  className={`${input} flex-1 mb-0 h-11 uppercase`}
                  autoCapitalize="characters"
                />
                <Pressable onPress={handleAddCurrency} disabled={addingCurr || !newCurrencyName.trim()} className="h-11 px-5 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50">
                  <Text className="font-body-semibold text-white text-sm">{addingCurr ? 'Saving...' : 'Add Currency'}</Text>
                </Pressable>
              </View>
              <Text className={activeListCaption}>Active Database Currencies ({currencies.currencies.length})</Text>
              <View className="flex-row flex-wrap">
                {currencies.currencies.map((c) => (
                  <Tag key={c} label={c} onRemove={() => handleDeleteCurrency(c)} labelWeight="font-body-semibold" />
                ))}
              </View>
            </View>
          )}

          {activeTab === 'paymentMethods' && (
            <View>
              <Text className="font-body-semibold text-sm text-ink mb-0.5">Cash, UPI & Accounts</Text>
              <Text className="font-body text-xs text-muted-text mb-3">
                Everything an expense can be paid with, shared across Household and every trip - so it only needs adding once. Credit cards are added below and appear in the same picker.
              </Text>
              <Pressable onPress={() => setShowAddMethodForm((v) => !v)} className="self-start mb-3">
                <Text className="font-body-semibold text-xs text-ledger-green">{showAddMethodForm ? 'Hide' : '+ Add Another Method (UPI, forex account...)'}</Text>
              </Pressable>
              {showAddMethodForm && (
                <View>
              <View className="flex-row gap-2 mb-2">
                <TextInput
                  value={newPaymentMethodName}
                  onChangeText={setNewPaymentMethodName}
                  placeholder="e.g. UPI, Yash Forex"
                  className={`${input} flex-1 mb-0 h-11`}
                />
                <Pressable
                  onPress={handleAddPaymentMethod}
                  disabled={addingPaymentMethod || !newPaymentMethodName.trim()}
                  className="h-11 px-5 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50"
                >
                  <Text className="font-body-semibold text-white text-sm">{addingPaymentMethod ? 'Saving...' : 'Add'}</Text>
                </Pressable>
              </View>
              <View className="flex-row flex-wrap mb-3" style={{ gap: 8 }}>
                <View className="w-full sm:w-[calc(50%-4px)]">
                  <PickerField
                    label="Type"
                    value={INSTRUMENT_TYPES.find((t) => t.key === newPaymentMethodType)?.label || 'Select Type'}
                    options={INSTRUMENT_TYPES.map((t) => t.label)}
                    onChange={(label) => setNewPaymentMethodType(INSTRUMENT_TYPES.find((t) => t.label === label)?.key || '')}
                  />
                </View>
                <View className="w-full sm:w-[calc(50%-4px)]">
                  <PickerField label="Owner" value={newPaymentMethodOwner} options={[SHARED_OWNER_LABEL, ...dbMembers]} onChange={setNewPaymentMethodOwner} />
                </View>
              </View>
                </View>
              )}
              {renderOrderPreview('paymentMethods')}
              {orderPreview?.collection !== 'paymentMethods' && (
                <Pressable onPress={previewMethodOrder} className="self-start mb-3">
                  <Text className="font-body-semibold text-xs text-ledger-green">↕ Sort by Most Used (one-time)</Text>
                </Pressable>
              )}
              <Text className={activeListCaption}>Active Payment Methods ({paymentMethodsData.rawDocs.length || dbPaymentMethods.length})</Text>
              <View className="flex-row flex-wrap mt-1 mb-5">
                {(paymentMethodsData.rawDocs.length ? paymentMethodsData.rawDocs : dbPaymentMethods.map((name) => ({ id: name, name }))).map((d, _i, all) => {
                  // The built-in Cash method: can be renamed, never deleted or re-typed -
                  // travel cash maths keys off its type (see isCashPaid).
                  const builtInCashId = all.find((m) => normalizeInstrumentType(m.type, m.name) === 'cash')?.id;
                  const rawTypeLabel = INSTRUMENT_TYPES.find((t) => t.key === normalizeInstrumentType(d.type, d.name))?.label;
                  const typeLabel = rawTypeLabel && rawTypeLabel.toLowerCase() !== d.name.toLowerCase() ? rawTypeLabel : null;
                  const detail = [typeLabel, d.owner].filter(Boolean).join(' · ');
                  if (editingMethod?.id === d.id) {
                    return (
                      <View key={d.id} className="w-full rounded-xl border border-ink/15 bg-paper-card p-3 mb-2" style={{ gap: 8 }}>
                        <TextInput
                          value={editingMethod.name}
                          onChangeText={(v) => setEditingMethod((p) => ({ ...p, name: v }))}
                          className={`${input} mb-0`}
                        />
                        <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                          <View className="w-full sm:w-[calc(50%-4px)]">
                            {editingMethod.id === builtInCashId ? (
                              <Text className="font-body text-xs text-muted-text">Type: Cash (built in - used for trip cash maths)</Text>
                            ) : (
                              <PickerField
                                label="Type"
                                value={INSTRUMENT_TYPES.find((t) => t.key === editingMethod.type)?.label || 'Select Type'}
                                options={INSTRUMENT_TYPES.map((t) => t.label)}
                                onChange={(label) => setEditingMethod((p) => ({ ...p, type: INSTRUMENT_TYPES.find((t) => t.label === label)?.key || '' }))}
                              />
                            )}
                          </View>
                          <View className="w-full sm:w-[calc(50%-4px)]">
                            <PickerField label="Owner" value={editingMethod.owner} options={[SHARED_OWNER_LABEL, ...dbMembers]} onChange={(v) => setEditingMethod((p) => ({ ...p, owner: v }))} />
                          </View>
                        </View>
                        <Text className="font-body text-2xs text-muted-text">
                          Renaming only affects new entries - older ones keep the name they were saved with.
                        </Text>
                        <View className="flex-row gap-2">
                          <Pressable onPress={() => setEditingMethod(null)} className="flex-1 min-h-10 rounded-lg border border-ink/15 items-center justify-center">
                            <Text className="font-body-semibold text-xs text-ink">Cancel</Text>
                          </Pressable>
                          <Pressable onPress={handleSaveEditedMethod} className="flex-1 min-h-10 rounded-lg bg-ledger-green items-center justify-center">
                            <Text className="font-body-semibold text-xs text-white">Save</Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  }
                  return (
                    <Tag
                      key={d.id}
                      label={`${creditCards.some((c) => c.paymentMethodId === d.id) ? '💳 ' : ''}${detail ? `${d.name} (${detail})` : d.name}`}
                      removable={d.id !== builtInCashId}
                      onRemove={() => handleDeletePaymentMethod(d.id, d.name)}
                      onEdit={
                        paymentMethodsData.rawDocs.length
                          ? () => setEditingMethod({
                              id: d.id,
                              name: d.name,
                              type: normalizeInstrumentType(d.type, d.name),
                              owner: d.owner || SHARED_OWNER_LABEL,
                            })
                          : undefined
                      }
                    />
                  );
                })}
              </View>
            </View>
          )}

          {activeTab === 'paymentMethods' && (
            <View>
              <Text className="font-body-semibold text-sm text-ink mb-0.5">Credit Cards</Text>
              <Text className="font-body text-xs text-muted-text mb-3">
                Every reward rule below was cross-checked against each bank's current terms, not guessed from a spreadsheet formula - tune the numbers here if a card's real terms change.
              </Text>

              {unlinkedCards.length > 0 && (
                <View className="rounded-xl border border-mustard/40 bg-mustard/10 p-3 mb-3">
                  <Text className="font-body-semibold text-xs text-ink mb-1">
                    {unlinkedCards.length} card{unlinkedCards.length > 1 ? 's' : ''} not linked to a payment method
                  </Text>
                  <Text className="font-body text-2xs text-muted-text mb-2">
                    {unlinkedCards.map((c) => c.name).join(', ')} won't show in the entry pickers until linked. Linking matches by name, or creates the missing Credit payment method.
                  </Text>
                  <Pressable
                    onPress={handleLinkExistingCards}
                    disabled={linkingCards}
                    className="self-start min-h-10 px-3.5 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50"
                  >
                    <Text className="font-body-semibold text-xs text-white">{linkingCards ? 'Linking...' : 'Link Now'}</Text>
                  </Pressable>
                </View>
              )}

              <View className="rounded-xl border border-ink/10 bg-paper-card mb-3 overflow-hidden">
                <Pressable onPress={() => setShowAddCardForm((v) => !v)} className="flex-row items-center justify-between px-3.5 py-3">
                  <Text className="font-body-semibold text-sm text-ink">💳 Add a Card</Text>
                  <Text className="font-body-semibold text-xs text-ledger-green">{showAddCardForm ? 'Collapse' : 'Expand'}</Text>
                </Pressable>

                {showAddCardForm && (
                  <View className="px-3.5 pb-4 pt-1 border-t border-ink/10">
                    <Text className={sectionLabel}>Card Details</Text>
                    {linkableMethods.length === 0 ? (
                      <Text className="font-body text-xs text-stamp-red mb-3">
                        A card is linked to a payment method - first add one above with type Credit (its name becomes the card's name), then come back here.
                      </Text>
                    ) : (
                      <PickerField
                        label="Payment Method (Credit)"
                        value={newCardMethodName || 'Select a Payment Method...'}
                        options={linkableMethods.map((d) => d.name)}
                        onChange={setNewCardMethodName}
                      />
                    )}
                    <View className="flex-row flex-wrap" style={{ gap: 12 }}>
                      {!selectedCardMethod?.owner && (
                        <View className="w-full sm:w-[calc(50%-6px)]">
                          <PickerField label="Owner" value={newCardOwner} options={dbMembers} onChange={setNewCardOwner} />
                        </View>
                      )}
                      <View className="w-full sm:w-[calc(50%-6px)]">
                        <PickerField
                          label="Reward Strategy"
                          value={newCardStrategy}
                          options={CARD_REWARD_STRATEGIES.map((s) => ({ value: s.key, label: s.label }))}
                          onChange={handleNewCardStrategyChange}
                        />
                      </View>
                    </View>

                    <Text className={`${sectionLabel} mt-3 pt-3 border-t border-ink/10`}>Billing Cycle</Text>
                    <View className="flex-row flex-wrap mt-2" style={{ gap: 12 }}>
                      <View className="w-full sm:w-[calc(50%-6px)]">
                        <Text className={label}>Billing Cycle Day</Text>
                        <TextInput value={newCardBillingDay} onChangeText={setNewCardBillingDay} keyboardType="number-pad" className={input} />
                      </View>
                      <View className="w-full sm:w-[calc(50%-6px)]">
                        <Text className={label}>Due Date Offset (days)</Text>
                        <TextInput value={newCardDueOffset} onChangeText={setNewCardDueOffset} keyboardType="number-pad" className={input} />
                      </View>
                    </View>

                    <Text className={`${sectionLabel} mt-3 pt-3 border-t border-ink/10`}>Annual Fee (optional)</Text>
                    <Text className="font-body text-2xs text-muted-text mb-2">
                      Leave blank if this card has no fee, or you don't want to track it - powers the fee-vs-rewards view and
                      renewal reminders.
                    </Text>
                    <View className="flex-row flex-wrap" style={{ gap: 12 }}>
                      <View className="w-full sm:w-[calc(50%-6px)]">
                        <Text className={label}>Fee (₹)</Text>
                        <TextInput value={newCardAnnualFee} onChangeText={setNewCardAnnualFee} keyboardType="decimal-pad" placeholder="e.g. 12500" className={input} />
                      </View>
                      <View className="w-full sm:w-[calc(50%-6px)]">
                        <Text className={label}>Anniversary Date</Text>
                        <DateField value={newCardRenewalDate} onChange={setNewCardRenewalDate} className={input} />
                      </View>
                    </View>

                    <Text className={`${sectionLabel} mt-3 pt-3 border-t border-ink/10`}>Milestone Tracking</Text>
                    <Text className="font-body text-2xs text-muted-text mb-2">
                      The card year, the annual milestone (fee waiver / bonus) and the fee year all run on the card's own 12 months,
                      starting in the anniversary date's month - not the calendar year. Adding this card partway through that
                      period? Use the spend/points fields to carry over what already happened before you started tracking here.
                    </Text>
                    <View className="flex-row flex-wrap" style={{ gap: 12 }}>
                      <View className="w-full sm:w-[calc(50%-6px)]">
                        <Text className={label}>Spend Already Counted This Period (₹)</Text>
                        <TextInput value={newCardAnnualStartingSpend} onChangeText={setNewCardAnnualStartingSpend} keyboardType="decimal-pad" placeholder="0" className={input} />
                      </View>
                      {CARD_STRATEGY_DEFAULTS[newCardStrategy]?.quarterlyMilestoneTarget ? (
                        <View className="w-full sm:w-[calc(50%-6px)]">
                          <Text className={label}>Spend Already Counted This Quarter (₹)</Text>
                          <TextInput value={newCardQuarterlyStartingSpend} onChangeText={setNewCardQuarterlyStartingSpend} keyboardType="decimal-pad" placeholder="0" className={input} />
                        </View>
                      ) : null}
                      {CARD_REWARD_STRATEGIES.find((s) => s.key === newCardStrategy)?.unit === 'points' && (
                        <View className="w-full sm:w-[calc(50%-6px)]">
                          <Text className={label}>Starting Reward Points Balance</Text>
                          <TextInput value={newCardStartingPoints} onChangeText={setNewCardStartingPoints} keyboardType="decimal-pad" placeholder="0" className={input} />
                        </View>
                      )}
                    </View>

                    <Text className={`${sectionLabel} mt-3 pt-3 border-t border-ink/10`}>Reward Rules</Text>
                    <View className="flex-row flex-wrap mt-2" style={{ gap: 12 }}>
                      {(CARD_PARAM_FIELDS[newCardStrategy] || []).map((field) => (
                        <View key={field.key} className="w-full sm:w-[calc(50%-6px)]">
                          <Text className={label}>{field.label}</Text>
                          <TextInput
                            value={String(newCardParams[field.key] ?? '')}
                            onChangeText={(v) => setNewCardParams((prev) => ({ ...prev, [field.key]: v }))}
                            keyboardType={field.isText ? 'default' : 'decimal-pad'}
                            className={input}
                          />
                        </View>
                      ))}
                    </View>
                    {newCardStrategy === 'hdfc_diners_slab_milestone' && (
                      <View className="flex-row flex-wrap mb-2">
                        {(newCardParams.categories || []).map((c) => (
                          <View key={c.key} className="rounded-full border border-ink/10 bg-paper px-2 py-1 mr-1.5 mb-1.5">
                            <Text className="font-body text-2xs text-muted-text">
                              {c.label}: {c.multiplier}× {c.capAmount ? `(cap ${c.capAmount}/${c.capPeriod})` : ''}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}

                    <Pressable onPress={handleAddCard} disabled={addingCard || !selectedCardMethod} className="min-h-10 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50">
                      <Text className="font-body-semibold text-white text-sm">{addingCard ? 'Saving...' : 'Add Card'}</Text>
                    </Pressable>
                    {cardMessage ? <Text className="font-body text-xs text-muted-text mt-2">{cardMessage}</Text> : null}
                  </View>
                )}
                {!showAddCardForm && cardMessage ? <Text className="font-body text-xs text-muted-text mt-2">{cardMessage}</Text> : null}
              </View>

              {creditCards.length === 0 ? (
                <Text className="font-body text-xs text-muted-text">No cards yet - add your first one above.</Text>
              ) : (
                creditCards.map((card) => {
                  const strategyMeta = CARD_REWARD_STRATEGIES.find((s) => s.key === card.rewardStrategy);
                  const strategyLabel = strategyMeta?.label || card.rewardStrategy;
                  const strategyIcon = strategyMeta?.unit === 'points' ? '🎫' : '💰';
                  const isEditing = editingCardId === card.id;
                  return (
                    <View key={card.id} className="rounded-xl border border-ink/10 bg-paper-card px-3.5 py-3 mb-2">
                      {isEditing ? (
                        <View>
                          <Text className="font-body text-2xs text-muted-text mb-2">
                            Name and owner are edited on this card's payment method, above.
                          </Text>
                          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                            <View className="w-full sm:w-[calc(33.333%-5.333px)]">
                              <Text className={label}>Billing Day</Text>
                              <TextInput value={editCardDrafts.billingCycleDay} onChangeText={(v) => setEditCardDrafts((p) => ({ ...p, billingCycleDay: v }))} keyboardType="number-pad" className={input} />
                            </View>
                            <View className="w-full sm:w-[calc(33.333%-5.333px)]">
                              <Text className={label}>Due Offset (days)</Text>
                              <TextInput value={editCardDrafts.dueDateOffsetDays} onChangeText={(v) => setEditCardDrafts((p) => ({ ...p, dueDateOffsetDays: v }))} keyboardType="number-pad" className={input} />
                            </View>
                          </View>
                          <View className="flex-row flex-wrap mt-3" style={{ gap: 8 }}>
                            <View className="w-full sm:w-[calc(50%-4px)]">
                              <Text className={label}>Annual Fee (₹, optional)</Text>
                              <TextInput value={editCardDrafts.annualFee} onChangeText={(v) => setEditCardDrafts((p) => ({ ...p, annualFee: v }))} keyboardType="decimal-pad" placeholder="e.g. 12500" className={input} />
                            </View>
                            <View className="w-full sm:w-[calc(50%-4px)]">
                              <Text className={label}>Anniversary Date (optional)</Text>
                              <DateField value={editCardDrafts.renewalDate} onChange={(v) => setEditCardDrafts((p) => ({ ...p, renewalDate: v }))} className={input} />
                            </View>
                          </View>
                          <Text className="font-body text-2xs text-muted-text mt-2">
                            The card year, the annual milestone and the fee year start in this date's month, on your statement day.
                          </Text>
                          <Text className={`${sectionLabel} mt-3 pt-3 border-t border-ink/10`}>Opening Balances</Text>
                          <Text className="font-body text-2xs text-muted-text mb-2">
                            What was already counted before you started tracking this card here. Fix a figure you entered wrongly
                            when adding the card - only the current card year / quarter can be amended.
                          </Text>
                          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                            <View className="w-full sm:w-[calc(50%-4px)]">
                              <Text className={label}>Spend Already Counted This Period (₹)</Text>
                              <TextInput value={editCardDrafts.annualStartingSpend} onChangeText={(v) => setEditCardDrafts((p) => ({ ...p, annualStartingSpend: v }))} keyboardType="decimal-pad" placeholder="0" className={input} />
                            </View>
                            {CARD_STRATEGY_DEFAULTS[card.rewardStrategy]?.quarterlyMilestoneTarget ? (
                              <View className="w-full sm:w-[calc(50%-4px)]">
                                <Text className={label}>Spend Already Counted This Quarter (₹)</Text>
                                <TextInput value={editCardDrafts.quarterlyStartingSpend} onChangeText={(v) => setEditCardDrafts((p) => ({ ...p, quarterlyStartingSpend: v }))} keyboardType="decimal-pad" placeholder="0" className={input} />
                              </View>
                            ) : null}
                            {strategyMeta?.unit === 'points' ? (
                              <View className="w-full sm:w-[calc(50%-4px)]">
                                <Text className={label}>Starting Reward Points Balance</Text>
                                <TextInput value={editCardDrafts.startingRewardPoints} onChangeText={(v) => setEditCardDrafts((p) => ({ ...p, startingRewardPoints: v }))} keyboardType="decimal-pad" placeholder="0" className={input} />
                              </View>
                            ) : null}
                          </View>
                          <View className="flex-row gap-2 mt-3">
                            <Pressable onPress={() => saveEditCard(card.id)} className="px-3 py-2 rounded-lg bg-ledger-green">
                              <Text className="font-body-semibold text-xs text-white">Save</Text>
                            </Pressable>
                            <Pressable onPress={() => setEditingCardId(null)} className="px-3 py-2 rounded-lg border border-ink/15">
                              <Text className="font-body-semibold text-xs text-muted-text">Cancel</Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : (
                        <View className="flex-row items-center justify-between gap-2">
                          <View className="flex-1 min-w-0">
                            <Text className="font-body-semibold text-sm text-ink" numberOfLines={1}>{strategyIcon} {card.name}</Text>
                            <View className="flex-row flex-wrap gap-1.5 mt-1">
                              <View className="rounded-md border border-ink/10 bg-paper px-2 py-0.5"><Text className="font-body-medium text-2xs text-muted-text">{card.owner}</Text></View>
                              <View className="rounded-md border border-ink/10 bg-paper px-2 py-0.5"><Text className="font-body-medium text-2xs text-muted-text">{strategyLabel}</Text></View>
                              <View className="rounded-md border border-ink/10 bg-paper px-2 py-0.5"><Text className="font-body-medium text-2xs text-muted-text">Billing Day {card.billingCycleDay}</Text></View>
                              {card.annualFee ? (
                                <View className="rounded-md border border-ink/10 bg-paper px-2 py-0.5">
                                  <Text className="font-body-medium text-2xs text-muted-text">
                                    {formatCurrency(card.annualFee)}/yr{card.renewalDate ? ` · anniversary ${card.renewalDate}` : ''}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          </View>
                          <View className="flex-row items-center gap-1 shrink-0">
                            <Pressable
                              onPress={() => (editingRulesCardId === card.id ? setEditingRulesCardId(null) : startEditRules(card))}
                              className={`px-2.5 py-1 rounded-full ${editingRulesCardId === card.id ? 'bg-ledger-green' : 'bg-ledger-green/10'}`}
                            >
                              <Text className={`font-body-semibold text-2xs ${editingRulesCardId === card.id ? 'text-white' : 'text-ledger-green'}`}>🗓 Rules</Text>
                            </Pressable>
                            <Pressable onPress={() => startEditCard(card)} hitSlop={6} className="min-w-8 min-h-8 items-center justify-center">
                              <Text className="text-xs text-muted-text">✎</Text>
                            </Pressable>
                            <Pressable onPress={() => handleDeleteCard(card)} hitSlop={6} className="min-w-8 min-h-8 items-center justify-center">
                              <Text className="text-xs text-stamp-red/70">✕</Text>
                            </Pressable>
                          </View>
                        </View>
                      )}

                      {editingRulesCardId === card.id && (
                        <View className="rounded-lg border border-ink/10 bg-paper px-3 py-3 mt-2.5">
                          <CardMarkupRates key={card.id} card={card} />
                          <Text className={sectionLabel}>Rule History (oldest to newest)</Text>
                          {[...(card.strategyParamsHistory || [])].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)).map((version) => (
                            <View key={version.effectiveFrom} className="rounded-lg border border-ink/10 bg-paper-card px-2.5 py-2 mb-1.5">
                              <Text className="font-body-semibold text-xs text-ink mb-0.5">{version.effectiveFrom}</Text>
                              {(CARD_PARAM_FIELDS[card.rewardStrategy] || []).filter((f) => !f.isText).map((f) => (
                                <Text key={f.key} className="font-body text-2xs text-muted-text">
                                  {f.label}: <Text className="font-body-semibold text-ink">{version.params[f.key] ?? '-'}</Text>
                                </Text>
                              ))}
                            </View>
                          ))}

                          <Text className={`${sectionLabel} mt-2`}>Add a New Rule Version</Text>
                          <Text className={label}>Effective from</Text>
                          <DateField value={newVersionEffectiveFrom} onChange={setNewVersionEffectiveFrom} className={input} />
                          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                            {(CARD_PARAM_FIELDS[card.rewardStrategy] || []).map((field) => (
                              <View key={field.key} className="w-full sm:w-[calc(50%-4px)]">
                                <Text className={label}>{field.label}</Text>
                                <TextInput
                                  value={String(newVersionParams[field.key] ?? '')}
                                  onChangeText={(v) => setNewVersionParams((prev) => ({ ...prev, [field.key]: v }))}
                                  keyboardType={field.isText ? 'default' : 'decimal-pad'}
                                  className={input}
                                />
                              </View>
                            ))}
                          </View>

                          {card.rewardStrategy === 'hdfc_diners_slab_milestone' && (
                            <View className="pt-2 border-t border-ink/10 mb-3">
                              <Text className={sectionLabel}>Categories</Text>
                              <Text className="font-body text-2xs text-muted-text mb-2">
                                Renaming a category is safe - it doesn't touch past transactions. Removing one that past
                                transactions still use falls back to the base 1x rate for them, same as an unrecognized category.
                              </Text>
                              {(newVersionParams.categories || []).map((cat, i) => (
                                <View key={i} className="rounded-lg border border-ink/10 bg-paper-card px-2.5 py-2.5 mb-2">
                                  <View className="flex-row items-center gap-2 mb-2">
                                    <TextInput
                                      value={cat.label}
                                      onChangeText={(v) => updateCategoryField(i, 'label', v)}
                                      placeholder="Category name"
                                      className={`${input} flex-1 mb-0 font-body-semibold`}
                                    />
                                    <Pressable onPress={() => removeCategoryRow(i)} hitSlop={6}>
                                      <Text className="text-xs text-stamp-red/70">✕</Text>
                                    </Pressable>
                                  </View>
                                  <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                                    <View className="w-[calc(33.333%-5.333px)]">
                                      <Text className={label}>Multiplier</Text>
                                      <TextInput
                                        value={String(cat.multiplier ?? '')}
                                        onChangeText={(v) => updateCategoryField(i, 'multiplier', v === '' ? '' : Number(v))}
                                        keyboardType="decimal-pad"
                                        className={input}
                                      />
                                    </View>
                                    <View className="w-[calc(33.333%-5.333px)]">
                                      <Text className={label}>Cap Amount</Text>
                                      <TextInput
                                        value={cat.capAmount == null ? '' : String(cat.capAmount)}
                                        onChangeText={(v) => updateCategoryField(i, 'capAmount', v === '' ? null : Number(v))}
                                        keyboardType="decimal-pad"
                                        placeholder="None"
                                        className={input}
                                      />
                                    </View>
                                    <View className="w-[calc(33.333%-5.333px)]">
                                      <PickerField label="Cap Period" value={cat.capPeriod ?? ''} options={CAP_PERIOD_OPTIONS} onChange={(v) => updateCategoryField(i, 'capPeriod', v === '' ? null : v)} />
                                    </View>
                                  </View>
                                </View>
                              ))}
                              <Pressable onPress={addCategoryRow} className="min-h-9 rounded-lg border border-dashed border-ink/20 items-center justify-center">
                                <Text className="font-body-semibold text-xs text-muted-text">+ Add Category</Text>
                              </Pressable>
                            </View>
                          )}

                          <Text className="font-body text-2xs text-muted-text mb-2">
                            Transactions on or after this date use these rules; earlier transactions keep using whichever rule was active on their own date.
                          </Text>
                          <View className="flex-row gap-2">
                            <Pressable onPress={() => saveNewRuleVersion(card)} disabled={savingRuleVersion || !newVersionEffectiveFrom} className="px-3 py-2 rounded-lg bg-ledger-green disabled:opacity-50">
                              <Text className="font-body-semibold text-xs text-white">{savingRuleVersion ? 'Saving...' : 'Save New Version'}</Text>
                            </Pressable>
                            <Pressable onPress={() => setEditingRulesCardId(null)} className="px-3 py-2 rounded-lg border border-ink/15">
                              <Text className="font-body-semibold text-xs text-muted-text">Cancel</Text>
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          )}

          {activeTab === 'members' && (
            <View>
              {IS_SHARED_EDITION ? <GroupPeople onClosed={onClose} /> : null}
              {!IS_SHARED_EDITION && (
              <View>
              <Text className="font-body-semibold text-sm text-ink mb-0.5">Manage Members Database</Text>
              <Text className="font-body text-xs text-muted-text mb-3">Persons/Partners in your household ledger. Stored dynamically in database.</Text>
              <View className="flex-row gap-2 mb-3">
                <TextInput value={newMemberName} onChangeText={setNewMemberName} placeholder="New Member Name..." className={`${input} flex-1 mb-0 h-11`} />
                <Pressable onPress={handleAddMember} disabled={addingMember || !newMemberName.trim()} className="h-11 px-5 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50">
                  <Text className="font-body-semibold text-white text-sm">{addingMember ? 'Saving...' : 'Add Member'}</Text>
                </Pressable>
              </View>
              <Text className={activeListCaption}>Active Database Members ({dbMembers.length})</Text>
              <View className="flex-row flex-wrap">
                {dbMembers.map((m) =>
                  editingMember?.oldName === m ? (
                    <View key={m} className="w-full rounded-xl border border-ink/15 bg-paper-card p-3 mb-2" style={{ gap: 8 }}>
                      <TextInput
                        value={editingMember.name}
                        onChangeText={(v) => setEditingMember((p) => ({ ...p, name: v }))}
                        className={`${input} mb-0`}
                      />
                      <Text className="font-body text-2xs text-muted-text">
                        Renames every entry, card, payment method, and recurring rule that already named "{m}" too.
                      </Text>
                      <View className="flex-row gap-2">
                        <Pressable onPress={() => setEditingMember(null)} className="flex-1 min-h-10 rounded-lg border border-ink/15 items-center justify-center">
                          <Text className="font-body-semibold text-xs text-ink">Cancel</Text>
                        </Pressable>
                        <Pressable
                          onPress={handleSaveRenamedMember}
                          disabled={savingMemberRename || !editingMember.name.trim()}
                          className="flex-1 min-h-10 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50"
                        >
                          <Text className="font-body-semibold text-xs text-white">{savingMemberRename ? 'Renaming...' : 'Save'}</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <Tag
                      key={m}
                      label={m}
                      onRemove={() => handleDeleteMember(m)}
                      onEdit={() => setEditingMember({ oldName: m, name: m })}
                      labelWeight="font-body-semibold"
                    />
                  ),
                )}
              </View>
              </View>
              )}
            </View>
          )}

          {activeTab === 'database' && (
            <View>
              <View className="p-4 rounded-xl border border-ink/15 bg-paper">
                <View className="flex-row items-center justify-between gap-2 mb-2">
                  <Text className="font-body-semibold text-sm text-ink">Sync Status</Text>
                  <View className={`px-2.5 py-0.5 rounded-full border ${hasFirebase ? 'bg-ledger-green/15 border-ledger-green/30' : 'bg-mustard/20 border-mustard/40'}`}>
                    <Text className={`font-body-semibold text-xs ${hasFirebase ? 'text-ledger-green' : 'text-mustard'}`}>
                      {hasFirebase ? 'Synced' : 'Not Synced'}
                    </Text>
                  </View>
                </View>
                <Text className="font-body text-xs text-muted-text">
                  {hasFirebase
                    ? `Your expense entries, categories, ${IS_SHARED_EDITION ? '' : 'currencies, '}and members are synchronized live across all active devices.`
                    : 'Your entries, categories, currencies, and members are only saved on this device. Ask whoever set up the app to help connect it to shared cloud storage so everyone sees the same data.'}
                </Text>
              </View>
              <View className="p-4 rounded-xl border border-ink/15 bg-paper gap-2.5 mt-3">
                <Text className="font-body-semibold text-sm text-ink">Reload All Data</Text>
                <Text className="font-body text-xs text-muted-text">
                  Only changes are fetched as you go, and everything once a week. If a figure looks wrong or an edit from another device is missing,
                  load every {FEATURES.cards ? 'entry and card transaction' : 'entry'} again now.
                </Text>
                <Pressable
                  onPress={reloadAllData}
                  accessibilityRole="button"
                  className="self-start min-h-10 px-3.5 rounded-lg border border-ledger-green/40 bg-ledger-green/10 items-center justify-center"
                >
                  <Text className="font-body-semibold text-xs text-ledger-green">Reload All Data</Text>
                </Pressable>
              </View>
            </View>
          )}

          {activeTab === 'portfolioNetWorth' && <PortfolioSettingsNetWorth />}
          {activeTab === 'portfolioCrypto' && <PortfolioSettingsCrypto />}
          {activeTab === 'portfolioHealth' && <PortfolioSettingsHealth />}
          {activeTab === 'portfolioGoals' && <PortfolioSettingsGoals />}
          {activeTab === 'portfolioInsurance' && <PortfolioSettingsInsurance />}
          {activeTab === 'portfolioSip' && <PortfolioSettingsSip />}
          {activeTab === 'portfolioLimits' && <PortfolioSettingsLimits />}
          {activeTab === 'portfolioTargets' && <PortfolioSettingsTargets />}
          {activeTab === 'portfolioData' && <PortfolioSettingsData />}
          {activeTab === 'export' && (
            <View className="gap-3">
              <View>
                <Text className="font-body-semibold text-sm text-ink mb-0.5">Export & Backup</Text>
                <Text className="font-body text-xs text-muted-text">
                  This is the only copy of this data. Download it periodically, and definitely before making any
                  large change - a CSV {FEATURES.travel ? 'per ledger ' : ''}for spreadsheets, or a full JSON backup of everything{IS_SHARED_EDITION ? ' in this group' : ''}.
                </Text>
              </View>
              <View className="p-4 rounded-xl border border-ink/15 bg-paper gap-2.5">
                <Text className="font-body-semibold text-sm text-ink">Ledger CSVs</Text>
                <View className="flex-row flex-wrap gap-2">
                  <Pressable
                    onPress={handleExportHouseholdCsv}
                    disabled={householdEntries.length === 0}
                    className="min-h-10 px-3.5 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50"
                  >
                    <Text className="font-body-semibold text-xs text-white">{LEDGER_NAME} CSV ({householdEntries.length})</Text>
                  </Pressable>
                  {FEATURES.travel ? (
                    <Pressable
                      onPress={handleExportTravelCsv}
                      disabled={travelEntries.length === 0}
                      className="min-h-10 px-3.5 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50"
                    >
                      <Text className="font-body-semibold text-xs text-white">Travel CSV ({travelEntries.length})</Text>
                    </Pressable>
                  ) : null}
                  {FEATURES.cards ? (
                    <Pressable
                      onPress={handleExportCardsCsv}
                      disabled={cardTransactions.length === 0}
                      className="min-h-10 px-3.5 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50"
                    >
                      <Text className="font-body-semibold text-xs text-white">Card Transactions CSV ({cardTransactions.length})</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
              <View className="p-4 rounded-xl border border-ink/15 bg-paper gap-2.5">
                <Text className="font-body-semibold text-sm text-ink">Full Backup</Text>
                <Text className="font-body text-xs text-muted-text">
                  {IS_SHARED_EDITION
                    ? "This group's entries, categories, people and budgets"
                    : `Every entry, trip, card, transaction, category, currency, member, payment method, guest, budget, and recurring rule${FEATURES.portfolio ? ', and the Portfolio (fund prices aside),' : ''}`}{' '}
                  as one JSON file.
                </Text>
                <Pressable
                  onPress={handleExportFullBackup}
                  disabled={backingUp}
                  className="self-start min-h-10 px-3.5 rounded-lg border border-ledger-green/40 bg-ledger-green/10 items-center justify-center"
                >
                  <Text className="font-body-semibold text-xs text-ledger-green">{backingUp ? 'Preparing…' : 'Download Full Backup (JSON)'}</Text>
                </Pressable>
              </View>
            </View>
          )}

          {activeTab === 'account' && IS_SHARED_EDITION && (
            <View style={{ gap: 12 }}>
              <MyName />
              <HowItWorks onOpen={onClose} />
              <DeleteAccount />
            </View>
          )}

          {activeTab === 'appearance' && (
            <View>
              <Text className="font-body-semibold text-sm text-ink mb-0.5">Appearance</Text>
              <Text className="font-body text-xs text-muted-text mb-3">
                A per-device preference, not synced to the other person's phone - pick whichever suits this
                screen's lighting.
              </Text>
              <View className="flex-row gap-2">
                <Pressable
                  onPress={() => handleSetColorScheme('light')}
                  className={`flex-1 min-h-9 rounded-lg items-center justify-center border ${selectedScheme === 'light' ? 'bg-ledger-green border-ledger-green' : 'border-ink/15 bg-paper'}`}
                >
                  <Text className={`font-body-semibold text-xs ${selectedScheme === 'light' ? 'text-white' : 'text-ink'}`}>☀️ Light</Text>
                </Pressable>
                <Pressable
                  onPress={() => handleSetColorScheme('dark')}
                  className={`flex-1 min-h-9 rounded-lg items-center justify-center border ${selectedScheme === 'dark' ? 'bg-ledger-green border-ledger-green' : 'border-ink/15 bg-paper'}`}
                >
                  <Text className={`font-body-semibold text-xs ${selectedScheme === 'dark' ? 'text-white' : 'text-ink'}`}>🌙 Dark</Text>
                </Pressable>
                <Pressable
                  onPress={() => handleSetColorScheme('system')}
                  className={`flex-1 min-h-9 rounded-lg items-center justify-center border ${selectedScheme === 'system' ? 'bg-ledger-green border-ledger-green' : 'border-ink/15 bg-paper'}`}
                >
                  <Text className={`font-body-semibold text-xs ${selectedScheme === 'system' ? 'text-white' : 'text-ink'}`}>💻 System</Text>
                </Pressable>
              </View>
            </View>
          )}

          {activeTab === 'appearance' && FEATURES.portfolio && (
            <View className="mt-5 pt-4 border-t border-ink/10">
              <Text className="font-body-semibold text-sm text-ink mb-0.5">Shared App</Text>
              <Text className="font-body text-xs text-muted-text">
                The shared app for other people is a separate app with its own sign-in. On a phone, open {SHARED_APP_URL.replace('https://', '').replace('/personal', '')} in Safari, tap Share, then Add to Home Screen, so it has its own icon next to this one.
              </Text>
            </View>
          )}

          {activeTab === 'security' && (
            <View>
              <Text className="font-body-semibold text-sm text-ink mb-0.5">Security PIN</Text>
              <Text className="font-body text-xs text-muted-text mb-3">
                One shared PIN for both of you, on every device - not a per-device passcode.
              </Text>
              {pinMessage ? (
                <View className="p-3 rounded-xl bg-ledger-green/10 border border-ledger-green/30 mb-3">
                  <Text className="font-body-semibold text-xs text-ledger-green">{pinMessage}</Text>
                </View>
              ) : null}

              <View className="p-4 rounded-xl border border-ink/15 bg-paper">
                <View className="flex-row items-center justify-between gap-3 mb-4">
                  <View className="flex-1">
                    <Text className="font-body-semibold text-sm text-ink">Require PIN Protection</Text>
                    <Text className="font-body text-xs text-muted-text">Prompt for the PIN when opening Splitkhata</Text>
                  </View>
                  <Switch
                    value={pinConfig.enabled}
                    disabled={savingPin}
                    onValueChange={(v) => handleSavePinConfig(v)}
                    trackColor={{
                      false: colorScheme === 'dark' ? '#5A6885' : '#C9C5B8',
                      true: themeColor('ledgerGreen', colorScheme === 'dark'),
                    }}
                    thumbColor={colorScheme === 'dark' ? themeColor('ink', true) : '#FFFFFF'}
                    ios_backgroundColor={colorScheme === 'dark' ? '#5A6885' : '#C9C5B8'}
                  />
                </View>

                <View className="pt-3 border-t border-ink/10">
                  {pinCurrentlyEnabled && (
                    <View className="mb-3">
                      <Text className="font-body-semibold text-xs text-ink mb-2">Current PIN (to confirm it's you)</Text>
                      <TextInput
                        value={currentPinInput}
                        onChangeText={(v) => setCurrentPinInput(v.replace(/\D/g, '').slice(0, 4))}
                        placeholder="e.g. 1234"
                        keyboardType="number-pad"
                        secureTextEntry
                        maxLength={4}
                        className="font-mono-bold text-base text-ink border border-ink/15 rounded-xl px-3.5 py-2.5 bg-paper tracking-widest"
                      />
                    </View>
                  )}
                  <Text className="font-body-semibold text-xs text-ink mb-2">Set / Change 4-Digit Security PIN</Text>
                  <View className="flex-row gap-2">
                    <TextInput
                      value={newPin}
                      onChangeText={(v) => setNewPin(v.replace(/\D/g, '').slice(0, 4))}
                      placeholder="e.g. 1234"
                      keyboardType="number-pad"
                      secureTextEntry
                      maxLength={4}
                      className="flex-1 min-w-0 font-mono-bold text-base text-ink border border-ink/15 rounded-xl px-3.5 py-2.5 bg-paper tracking-widest"
                      style={{ minWidth: 0 }}
                    />
                    <Pressable
                      onPress={() => handleSavePinConfig()}
                      disabled={newPin.length !== 4 || savingPin || (pinCurrentlyEnabled && currentPinInput.length !== 4)}
                      className={`min-h-11 px-5 shrink-0 rounded-xl bg-ledger-green items-center justify-center ${newPin.length !== 4 || savingPin || (pinCurrentlyEnabled && currentPinInput.length !== 4) ? 'opacity-50' : ''}`}
                    >
                      <Text className="font-body-semibold text-white text-sm">Save PIN</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>
          )}
        </ScrollView>

        <View className="px-4 py-3 border-t border-ink/10 bg-paper/80">
          <Pressable onPress={onClose} className="min-h-11 rounded-xl bg-ledger-green items-center justify-center">
            <Text className="font-body-semibold text-white">Done</Text>
          </Pressable>
        </View>
        </View>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
