import { IS_SHARED_EDITION } from './edition.js';
import { DUE_NOTICE_DAYS } from './dueNotice.js';
import { chargedOf, feesOf } from './forex.js';

// Initial default seeds used only when seeding a fresh empty database/storage
// The admin edition's two people. The shared edition has no built-in people: a new household's own
// member list comes from the group's own member docs (see createGroup), and this single
// placeholder only ever shows for the instant before that list arrives.
export const DEFAULT_PERSONS = IS_SHARED_EDITION ? ['Me'] : ['Yash', 'Kruti'];

// What a new household (admin edition) or a new group or one-to-one tab (shared edition) starts with. The first
// is the one Add Entry preselects. A list already saved is never changed by editing these.
export const DEFAULT_CATEGORIES = IS_SHARED_EDITION
  ? [
      'Grocery & Home Essentials',
      'Shopping',
      'Entertainment',
      'Eating Out',
      'Ordering In',
      'Fuel',
      'Bike & Car',
      'Cook & Maid',
      'EMI',
      'Utilities',
      'Subscriptions',
      'Misc',
    ]
  : ['Groceries', 'Utilities', 'Rent', 'Eating Out', 'Transport', 'Household', 'Health', 'Entertainment'];

export const DEFAULT_TRAVEL_CATEGORIES = [
  'Flight',
  'Hotel',
  'Food',
  'Commute',
  'Attraction',
  'Souvenir',
  'Insurance',
  'Misc',
];

export const DEFAULT_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'TWD', 'JPY', 'AED', 'SGD'];

export const DEFAULT_PAYMENT_METHODS = ['Cash'];

export const INSTRUMENT_TYPES = [
  { key: 'cash', label: 'Cash' },
  { key: 'upi', label: 'UPI' },
  { key: 'credit', label: 'Credit' },
  { key: 'debit', label: 'Debit' },
  { key: 'forex', label: 'Forex' },
];

// Cash and credit cards live in different collections (paymentMethods,
// creditCards) but are one idea to the person paying: "what did I pay with".
// This merges them into a single list of instruments with unique display
// labels - two cards with the same name ("HDFC Diners" for both of you) are
// told apart by their owner, so the picker never shows two
// identical rows and never links an entry to the wrong card.
export function inferInstrumentType(name) {
  const n = String(name || '').trim().toLowerCase();
  if (n === 'cash') return 'cash';
  if (n.includes('upi')) return 'upi';
  if (n.includes('forex')) return 'forex';
  if (n.includes('debit')) return 'debit';
  if (n.includes('credit')) return 'credit';
  return '';
}

// Types saved before the list was Cash/UPI/Credit/Debit/Forex.
export function normalizeInstrumentType(type, name) {
  if (INSTRUMENT_TYPES.some((t) => t.key === type)) return type;
  if (type === 'bank') return 'debit';
  return inferInstrumentType(name);
}

export function buildPaymentInstruments(paymentMethodDocs = [], creditCards = []) {
  const cardByMethodId = new Map();
  creditCards.forEach((c) => {
    if (c?.paymentMethodId) cardByMethodId.set(c.paymentMethodId, c);
  });

  const drafts = [];
  paymentMethodDocs.forEach((d) => {
    if (!d?.name) return;
    const card = d.id ? cardByMethodId.get(d.id) : null;
    drafts.push({
      id: `method:${d.id || d.name}`,
      name: d.name,
      type: normalizeInstrumentType(d.type, d.name),
      owner: d.owner || '',
      cardId: card?.id || null,
    });
  });

  const nameCounts = new Map();
  drafts.forEach((i) => {
    const key = i.name.trim().toLowerCase();
    nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
  });

  const usedLabels = new Set();
  return drafts.map((i) => {
    const collides = nameCounts.get(i.name.trim().toLowerCase()) > 1;
    let label = collides && i.owner ? `${i.name} · ${i.owner}` : i.name;
    let n = 2;
    const base = label;
    while (usedLabels.has(label.toLowerCase())) label = `${base} (${n++})`;
    usedLabels.add(label.toLowerCase());
    return { ...i, label };
  });
}

// A tracked card only shows up as a payment option through a payment method
// entry pointing at it (its paymentMethodId) - cards without one are hidden
// from the entry pickers until linked.
export function getUnlinkedCards(paymentMethodDocs = [], creditCards = []) {
  const methodIds = new Set(paymentMethodDocs.map((d) => d.id));
  return creditCards.filter((c) => !c.paymentMethodId || !methodIds.has(c.paymentMethodId));
}

/** @typedef {import('./types').Entry} Entry */
/** @typedef {import('./types').Card} Card */
/** @typedef {import('./types').CardTransaction} CardTransaction */

// Entries saved before instruments existed only carry a name string, so
// resolve by id first, then by exact label, then by bare name (first match -
// the same thing the old name lookup did).
/**
 * @param {Array<{id?: string, cardId?: string, label?: string, name?: string}>} instruments
 * @param {Pick<Entry, 'paymentInstrumentId' | 'paymentMethod'>} [entry]
 */
export function resolveInstrument(instruments, { paymentInstrumentId, paymentMethod } = {}) {
  if (paymentInstrumentId) {
    const byId = instruments.find((i) => i.id === paymentInstrumentId);
    if (byId) return byId;
    // Entries saved when cards were their own instruments ("card:<id>").
    if (paymentInstrumentId.startsWith('card:')) {
      const byCard = instruments.find((i) => i.cardId === paymentInstrumentId.slice(5));
      if (byCard) return byCard;
    }
  }
  if (!paymentMethod) return null;
  return (
    instruments.find((i) => i.label === paymentMethod) ||
    instruments.find((i) => i.name === paymentMethod) ||
    null
  );
}

// #24304A (this palette's original 5th color) was almost exactly
// THEME_RGB.light.ink / dark.paperCard (see theme.js) - whichever category
// landed on it rendered its donut slice and legend swatch nearly invisible
// against the dark-mode card background (P1-13). Replaced with a mauve
// that stays visible against both the light and dark paper/card tones.
export const CATEGORY_COLORS = [
  '#3D7068',
  '#A63D40',
  '#C98A2C',
  '#5C6478',
  '#8E5B7D',
  '#6B9080',
  '#BC6C25',
  '#457B9D',
  '#8D6A9F',
  // The shared edition starts with twelve categories, and each needs its own colour.
  ...(IS_SHARED_EDITION ? ['#2A9D8F', '#D1495B', '#7A8F3C'] : []),
];

export const MEMBER_PALETTE = [
  '#A63D40',
  '#3D7068',
  '#C98A2C',
  '#457B9D',
  '#8D6A9F',
  '#24304A',
  '#BC6C25',
  '#6B9080',
];

export const PERSON_COLORS = {
  Yash: '#A63D40',
  Kruti: '#3D7068',
  Husband: '#A63D40',
  Wife: '#3D7068',
};

export function getPersonColor(personName, index = 0) {
  if (PERSON_COLORS[personName]) return PERSON_COLORS[personName];
  if (typeof index === 'number' && index >= 0) {
    return MEMBER_PALETTE[index % MEMBER_PALETTE.length];
  }
  let hash = 0;
  const name = String(personName || '');
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const pos = Math.abs(hash) % MEMBER_PALETTE.length;
  return MEMBER_PALETTE[pos];
}

export const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  CNY: '¥',
  TWD: 'NT$',
  SGD: 'S$',
  THB: '฿',
  AED: 'AED ',
  CAD: 'CA$',
  AUD: 'A$',
};

export function formatCurrency(amount, currencyCode = 'INR') {
  const value = Number(amount || 0);
  const formattedNum = Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const symbol = CURRENCY_SYMBOLS[currencyCode] || `${currencyCode} `;
  return `${value < 0 ? '-' : ''}${symbol}${formattedNum}`;
}

export function normalizeLedger(ledger) {
  if (!ledger) return 'household';
  const str = String(ledger).toLowerCase();
  if (str === 'travel') return 'travel';
  return 'household';
}

const GLOBAL_SEARCH_RESULT_LIMIT = 50;

// Tokenized AND-across-words / OR-across-fields matching for the global
// search bar - "Japan USJ" shouldn't require any single field to literally
// contain "japan usj"; it's a match as long as "japan" is found somewhere
// (e.g. the trip name) AND "usj" is found somewhere else (e.g. the note),
// each word checked independently against every field combined into one
// haystack. A plain substring match on the whole query would miss this,
// since real queries are often "which field has X" + "which field has Y"
// rather than one contiguous phrase.
//
// `filters` (all optional, all exact match) narrows by payer/category/
// paymentMethod/date range on top of the free-text term - P1-12. Browsing
// by filters alone (no text typed) is a valid search too, so the early
// "nothing to search" bail-out only fires when there's neither a term nor
// a filter, not just an empty term.
// True when every word of `term` appears somewhere in the entry: note, category, who paid, trip, payment method, either amount
// or a tag. The passbook search and the search across all entries both use it, so they always find the same things.
// `label` turns a person's key into the name shown for them (the shared edition keys people by Gmail).
export function entryMatchesSearch(entry, term, label = (key) => key) {
  const tokens = (term || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const haystack = [entry.note, entry.category, entry.payer && label(entry.payer), entry.tripName, entry.paymentMethod, entry.amount, entry.localAmount, ...(entry.tags || [])]
    .filter((v) => v != null && v !== '')
    .join(' ')
    .toLowerCase();
  return tokens.every((t) => haystack.includes(t));
}

export function searchAllEntries(entries, term, filters = {}, label = (key) => key) {
  const { payer, category, paymentMethod, dateFrom, dateTo } = filters;
  const tokens = (term || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hasFilter = Boolean(payer || category || paymentMethod || dateFrom || dateTo);
  if (!tokens.length && !hasFilter) return [];
  return entries
    .filter((e) => e.splitType !== 'settlement' && !e.isTripRollup)
    .filter((e) => !payer || e.payer === payer)
    .filter((e) => !category || e.category === category)
    .filter((e) => !paymentMethod || e.paymentMethod === paymentMethod)
    .filter((e) => !dateFrom || e.date >= dateFrom)
    .filter((e) => !dateTo || e.date <= dateTo)
    .filter((e) => entryMatchesSearch(e, term, label))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, GLOBAL_SEARCH_RESULT_LIMIT);
}

// Rupee floating-point addition isn't associative, so summing hundreds of
// entries in whatever order Firestore happens to return them can silently
// drift a total by a few paise depending on entry order - the same trip,
// recomputed twice from the same data, isn't guaranteed to produce the same
// float. Converting every amount to integer paise up front avoids that.
function toPaise(value) {
  return Math.round(Number(value || 0) * 100);
}

function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

// LCM(1, 2, ..., n) - the smallest number every group size from 1 up to n
// people divides evenly. Used as the scale factor below so that splitting
// an entry among any subset of the members (not just all of them) never
// needs per-entry rounding.
function lcmRange(n) {
  let result = 1;
  for (let i = 2; i <= n; i += 1) {
    result = (result * i) / gcd(result, i);
  }
  return result;
}

// Custom splits ("out of 15, 5 is Yash's and 10 is Priya's") are stored as
// entry.splitShares = { name: amount }, used as proportions rather than
// absolute money so the same weights also apply to whichever valueField is
// being totalled (INR amount, local amount, reward points). Whole paise are
// handed out by largest remainder so a share never creates or loses a paisa
// and the entry still nets to exactly zero across members.
export function parseCustomShares(shares) {
  const out = {};
  Object.entries(shares || {}).forEach(([name, v]) => {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) out[name] = n;
  });
  return out;
}

export function customSharePortions(valuePaise, shares, members) {
  const resolveWeight = (m) => {
    if (shares?.[m] != null && Number(shares[m]) > 0) return Number(shares[m]);
    const matchKey = Object.keys(shares || {}).find((k) => resolveMemberName(k, members) === m);
    const w = matchKey != null ? Number(shares[matchKey]) : 0;
    return w > 0 ? w : 0;
  };
  const weights = members.map((m) => [m, resolveWeight(m)]).filter(([, w]) => w > 0);
  const weightSum = weights.reduce((sum, [, w]) => sum + w, 0);
  if (!weights.length || !weightSum) return {};
  const exact = weights.map(([, w]) => (valuePaise * w) / weightSum);
  const floors = exact.map(Math.floor);
  let leftover = valuePaise - floors.reduce((a, b) => a + b, 0);
  const order = exact.map((v, i) => ({ i, frac: v - floors[i] })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; leftover > 0 && k < order.length; k += 1, leftover -= 1) floors[order[k].i] += 1;
  return Object.fromEntries(weights.map(([m], i) => [m, floors[i]]));
}

// Whether a custom split is usable. In 'amount' mode the amounts must add up to
// the entry total (within a paisa). In 'ratio' mode the numbers are parts
// ("2 and 3", i.e. 2/5 and 3/5), so any positive parts are fine and `diff` is 0.
export function checkCustomSharesTotal(shares, total, mode = 'amount') {
  const sum = Object.values(parseCustomShares(shares)).reduce((a, b) => a + b, 0);
  if (mode === 'ratio') return { sum, diff: 0, ok: sum > 0 };
  const diff = Math.round((Number(total) - sum) * 100) / 100;
  return { sum, diff, ok: Math.abs(diff) < 0.005 && sum > 0 };
}

// Amounts turned into the smallest whole parts with the same proportions
// (200 and 300 -> 2 and 3). Falls back to the amounts as typed when they don't
// reduce to something tidy.
export function reduceSharesToRatio(shares) {
  const parsed = parseCustomShares(shares);
  const entries = Object.entries(parsed);
  if (!entries.length) return { ...shares };
  const paise = entries.map(([, v]) => Math.round(v * 100));
  const g = paise.reduce((a, b) => gcd(a, b));
  const parts = paise.map((p) => p / g);
  if (!g || parts.some((p) => !Number.isInteger(p) || p > 1000)) return { ...shares };
  return Object.fromEntries(entries.map(([name], i) => [name, String(parts[i])]));
}

// What each person's parts come to in money for this total: the same
// largest-remainder rounding the balance maths uses, so the preview shown in the
// form is exactly what will be owed.
export function customShareAmounts(total, shares, members) {
  const portions = customSharePortions(Math.round(Number(total || 0) * 100), parseCustomShares(shares), members);
  return Object.fromEntries(Object.entries(portions).map(([m, paise]) => [m, paise / 100]));
}

// A shared expense's fair 1/k-per-member paise share (k = however many
// people it's actually split among - everyone by default, or just a subset
// via entry.splitAmong, e.g. a trip guest who wasn't in on this particular
// expense) is often fractional. Rounding each member's share to a whole
// paisa per entry means giving the leftover paisa to *someone*, and doing
// that the same way every time (e.g. always the first member) quietly
// biases their balance by a paisa per entry, compounding to real money over
// enough entries. Working in units of "paise x LCM(1..memberCount)" instead
// sidesteps the choice entirely: LCM(1..memberCount) divides evenly by
// every possible subset size from 1 up to everyone, so a k-way split's
// per-member share in these units is always the whole number
// valuePaise * scale / k, with no remainder to assign regardless of k. The
// only division happens once per member at the very end (see the /scale
// below), so the result is both exact and independent of entry order.
//
// Shared by computeBalance and computeSettlements so the two can never
// disagree on the same entries.
// One rule for turning a stored name into a member. Unknown names return null
// (never members[0]) so the entry is skipped and reported, instead of a
// deleted guest's payments being silently credited to whoever is first.
// 'Husband'/'Wife' are pre-2026 legacy values.
export function resolveMemberName(name, members) {
  if (!name) return null;
  if (members.includes(name)) return name;
  const lower = String(name).toLowerCase();
  const caseInsensitive = members.find((m) => m.toLowerCase() === lower);
  if (caseInsensitive) return caseInsensitive;
  if (name === 'Husband') return members[0] ?? null;
  if (name === 'Wife') return members[1] ?? null;
  return null;
}

// How one split entry moves value between members, in integer paise:
// { payer, valuePaise, debits: { member: paise } }, or { skip: reason }.
// Balances (computeNetByMemberScaled) and per-person totals
// (computeMemberTotals) both go through this, so the two can't drift apart
// again the way they had (settlements counted as spend, unknown names
// handled three different ways, an "owed" entry owed by its own payer
// creating a phantom debt). Shared-split debits stay fractional - callers
// scale by LCM(1..n) first, see computeNetByMemberScaled.
/**
 * @param {Entry} entry
 * @param {string[]} members
 * @param {string} [valueField]
 */
export function classifyEntryForBalance(entry, members, valueField = 'amount') {
  const valuePaise = toPaise(entry?.[valueField]);
  if (!valuePaise) return { skip: 'zero' };
  const payer = resolveMemberName(entry.payer, members);
  if (!payer) return { skip: 'unknown_payer' };

  if (entry.splitType === 'owed' || entry.splitType === 'settlement') {
    if (!entry.owedBy) return { skip: 'missing_debtor' };
    const debtor = resolveMemberName(entry.owedBy, members);
    if (!debtor) return { skip: 'unknown_debtor' };
    if (debtor === payer) return { skip: 'debtor_is_payer' };
    return { payer, valuePaise, kind: 'owed', debits: { [debtor]: valuePaise } };
  }

  if (entry.splitType === 'custom') {
    const portions = customSharePortions(valuePaise, entry.splitShares, members);
    if (!Object.keys(portions).length) return { skip: 'custom_no_members' };
    return { payer, valuePaise, kind: 'custom', debits: portions };
  }

  // splitAmong narrows a shared entry to only some of the members (e.g.
  // one trip guest wasn't part of this particular expense) - absent on
  // every entry that predates this field, which is exactly why it
  // defaults to "everyone" rather than needing a migration.
  const named = entry.splitAmong && entry.splitAmong.length > 0;
  let splitSet = named
    ? [...new Set(entry.splitAmong.map((m) => resolveMemberName(m, members)).filter(Boolean))]
    : members;
  // "Everyone" on a trip someone stayed home from (see markNotGoing) is everyone who went.
  if (entry.notGoing && (!named || entry.splitAll)) {
    const went = splitSet.filter((m) => !entry.notGoing.includes(m));
    if (went.length) splitSet = went;
  }
  if (splitSet.length === 0) return { skip: 'split_no_members' };
  return { payer, valuePaise, kind: 'shared', splitSet };
}

function computeNetByMemberScaled(entries, ledger, members, valueField) {
  const targetLedger = ledger ? normalizeLedger(ledger) : null;
  const scale = lcmRange(members.length);
  const netByMemberScaled = Object.fromEntries(members.map((member) => [member, 0]));

  for (const entry of entries) {
    if (!entry || !entry.split) continue;
    if (targetLedger && normalizeLedger(entry.ledger) !== targetLedger) continue;
    const c = classifyEntryForBalance(entry, members, valueField);
    if (c.skip) continue;
    netByMemberScaled[c.payer] += c.valuePaise * scale;
    if (c.kind === 'shared') {
      const share = (c.valuePaise * scale) / c.splitSet.length;
      c.splitSet.forEach((member) => {
        netByMemberScaled[member] -= share;
      });
    } else {
      Object.entries(c.debits).forEach(([member, paise]) => {
        netByMemberScaled[member] -= paise * scale;
      });
    }
  }

  return { netByMemberScaled, scale };
}

// --- Shared edition: balances between people, across groups -------------------------------------
// The id of the hidden two-person ledger between two people (see firestore.shared.rules).
export function directGroupId(emailA, emailB) {
  const [a, b] = [String(emailA).trim().toLowerCase(), String(emailB).trim().toLowerCase()].sort();
  return `direct~${a}~${b}`;
}

// A one-to-one tab named for both people as they are called now ("Yash & Asha"); the name saved on the tab is only what
// they were called when it was made (often the start of a Gmail, for someone who had not signed in yet). Other groups: their name.
export function pairDisplayName(group, memberDocs) {
  if (group?.kind !== 'direct') return group?.name || 'Group';
  const inOrder = [...(memberDocs || [])].map((m) => String(m.email || m.id || '').toLowerCase());
  const emails = (group.memberEmails || []).map((e) => String(e).toLowerCase()).sort((a, b) => (inOrder.indexOf(a) + 1 || 99) - (inOrder.indexOf(b) + 1 || 99));
  const names = emails.map((e) => memberNameForEmail(memberDocs, e) || e.split('@')[0]);
  return names.length === 2 ? `${names[0]} & ${names[1]}` : group.name || 'Direct';
}

// For an even split that was between only some of the people now in the group (an expense made before someone joined, or one
// that left someone out), what the entry row says so; null when it was everyone. `memberKeys` are everyone in the group.
export function splitScopeNote(entry, memberKeys, label = (key) => key) {
  if (!entry || !entry.split || !Array.isArray(memberKeys) || !memberKeys.length) return null;
  if (entry.splitType && entry.splitType !== 'shared') return null;
  const among = (entry.splitAmong || []).map((k) => String(k).toLowerCase());
  if (!among.length) return null;
  if (memberKeys.every((k) => among.includes(String(k).toLowerCase()))) return null;
  return among.length === 1 ? `Only ${label(entry.splitAmong[0])}` : `Between ${entry.splitAmong.map(label).join(', ')}`;
}

// The member (by name) a signed-in email is, in one group's member docs ({ name, email }).
export function memberNameForEmail(memberDocs, email) {
  const lower = String(email || '').toLowerCase();
  if (!lower) return null;
  return (memberDocs || []).find((m) => String(m.email || '').toLowerCase() === lower)?.name || null;
}

// What to call a group: its name, or - for a hidden two-person ledger - the other person.
export function groupDisplayName(group, myEmail, memberDocs) {
  if (group?.kind !== 'direct') return group?.name || 'Group';
  const lower = String(myEmail || '').toLowerCase();
  const other = (memberDocs || []).find((m) => String(m.email || '').toLowerCase() !== lower);
  const otherEmail = (group.memberEmails || []).find((e) => e !== lower);
  return other?.name || (otherEmail ? otherEmail.split('@')[0] : 'Direct');
}

/**
 * The Personal tab: your net position with every person you share a group with, added up across all of
 * them. Each group counts exactly as its own screen lists it (computeSettlements, in member order), so
 * the two can't disagree. groupsData: [{ id, name, kind, memberEmails, entries, memberDocs }], memberDocs
 * oldest first. Someone no longer in a group counts there only while something is still owed.
 * Amounts are rupees; positive means they owe you, negative means you owe them.
 * @param {Array<{id: string, name?: string, kind?: string, memberEmails?: string[], entries: any[], memberDocs: Array<{name?: string, email?: string}>}>} groupsData
 * @param {string} myEmail
 */
export function computePersonalBalances(groupsData, myEmail) {
  const me = String(myEmail || '').toLowerCase();
  const byEmail = new Map();
  for (const g of groupsData || []) {
    // Entries name people by their Gmail, so the balance is worked out on Gmails and only shown with names.
    const docs = (g.memberDocs || []).filter((m) => m.name && m.email);
    const mine = docs.find((m) => String(m.email).toLowerCase() === me);
    if (!mine) continue;
    const lines = computeSettlements(g.entries || [], 'household', docs.map((m) => String(m.email).toLowerCase()), 'amount', { keepOrder: true });
    for (const other of docs) {
      const otherEmail = String(other.email || '').toLowerCase();
      if (!otherEmail || otherEmail === me) continue;
      const paise = lines.reduce((sum, line) => {
        if (line.debtor === otherEmail && line.creditor === me) return sum + toPaise(line.amount);
        if (line.debtor === me && line.creditor === otherEmail) return sum - toPaise(line.amount);
        return sum;
      }, 0);
      if (!paise && g.memberEmails && !g.memberEmails.some((e) => String(e).toLowerCase() === otherEmail)) continue;
      const entry = byEmail.get(otherEmail) || { email: otherEmail, name: other.name, paise: 0, perGroup: [] };
      entry.paise += paise;
      entry.perGroup.push({ groupId: g.id, groupName: g.name || '', kind: g.kind || 'group', net: paise / 100 });
      byEmail.set(otherEmail, entry);
    }
  }
  const people = [...byEmail.values()]
    .map(({ paise, ...rest }) => ({ ...rest, net: paise / 100 }))
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net) || a.name.localeCompare(b.name));
  const owedToMe = people.reduce((sum, p) => sum + (p.net > 0 ? p.net : 0), 0);
  const iOwe = people.reduce((sum, p) => sum + (p.net < 0 ? -p.net : 0), 0);
  return { people, owedToMe, iOwe, net: owedToMe - iOwe };
}

/**
 * Where a payment made from the Personal tab has to be recorded: in the groups it pays off, so each
 * group's own balance changes with it. Paying the whole balance (or more) clears every group, including
 * ones where the debt runs the other way, and anything extra goes in the one-to-one ledger. A part
 * payment goes to the groups owing in that direction, largest first. The lines always add up to `amount`
 * in the direction of the balance.
 * @param {{ net: number, perGroup: Array<{ groupId: string, net: number }> }} person net > 0: they owe you
 * @param {number} amount rupees actually paid (0 when the groups cancel each other out)
 * @param {string} directId the one-to-one ledger with this person (it need not exist yet)
 * @returns {Array<{ groupId: string, amount: number, theyPaid: boolean }>}
 */
export function planPersonalSettlement(person, amount, directId) {
  // Paise, signed: positive is money from them to you.
  const open = person.perGroup.map((g) => ({ groupId: g.groupId, paise: toPaise(g.net) })).filter((g) => g.paise);
  const total = open.reduce((sum, g) => sum + g.paise, 0);
  const way = Math.sign(total) || 1;
  let left = toPaise(amount);
  const record = new Map();
  if (left >= Math.abs(total)) {
    open.forEach((g) => record.set(g.groupId, g.paise));
    record.set(directId, (record.get(directId) || 0) + way * (left - Math.abs(total)));
  } else {
    open
      .filter((g) => Math.sign(g.paise) === way)
      .sort((a, b) => Math.abs(b.paise) - Math.abs(a.paise) || a.groupId.localeCompare(b.groupId))
      .forEach((g) => {
        const part = Math.min(left, Math.abs(g.paise));
        record.set(g.groupId, way * part);
        left -= part;
      });
  }
  return [...record].filter(([, paise]) => paise).map(([groupId, paise]) => ({ groupId, amount: Math.abs(paise) / 100, theyPaid: paise > 0 }));
}

// Member records name nobody: a person's name is their account's profile (profiles/{gmail}). This puts the two together.
// names: Map of lowercase Gmail -> that account's profile name, or null when the account has no profile yet (not signed in
// yet), who then show as the placeholder name and `provisional`.
export function applyProfileNames(memberDocs, names) {
  return (memberDocs || []).map((m) => {
    const email = String(m.email || m.id || '').toLowerCase();
    const name = names.get(email);
    return { ...m, email, name: name || provisionalName(email), provisional: !name };
  });
}

// How each person in a group is shown, by lowercase Gmail. People are told apart by Gmail everywhere, so two can share a
// name; where they do, the start of their Gmail follows it: "Yash (yash.work)". Without a name, the placeholder one.
// memberDocs: [{ name?, email?, id? }].
export function memberLabels(memberDocs) {
  const docs = (memberDocs || []).filter((m) => m.name).map((m) => ({ key: String(m.email || m.id || '').toLowerCase(), name: String(m.name).trim() }));
  const countOf = (name) => docs.filter((d) => d.name.toLowerCase() === name.toLowerCase()).length;
  const labels = new Map();
  for (const { key, name } of docs) {
    if (countOf(name) < 2) {
      labels.set(key, name);
      continue;
    }
    const start = key.split('@')[0];
    const sameName = docs.filter((d) => d.name.toLowerCase() === name.toLowerCase());
    // Same start too (two different providers): the whole address.
    labels.set(key, `${name} (${sameName.filter((d) => d.key.split('@')[0] === start).length > 1 ? key : start})`);
  }
  return labels;
}

// A passbook row's date: "2 Dec".
export function formatDayMonth(dateStr) {
  try {
    return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return dateStr;
  }
}

// The name a person goes by in the shared edition: their Google first name (the first part of their Gmail if Google
// gives none). Nobody types it for them.
export function googleFirstName(user) {
  const first = String(user?.displayName || '').trim().split(/\s+/)[0] || String(user?.email || 'Me').split(/[@._+]/)[0];
  return first.charAt(0).toUpperCase() + first.slice(1);
}

// What someone who has not signed in yet shows as: the first part of their email. It is replaced by their Google first
// name when they sign in (claimOwnName in lib/firebase.js).
export function provisionalName(email) {
  return String(email || '').trim().toLowerCase().split('@')[0];
}

// What a browser tells a page about itself (the shared edition's device list). ua: navigator.userAgent. hints (optional):
// { touchPoints, standalone } - an iPad asks for desktop sites and says "Macintosh", so touch gives it away.
// Returns { browser, browserVersion (major), os, kind: 'phone' | 'tablet' | 'computer', standalone }. Never throws.
export function parseDevice(ua, hints = {}) {
  const text = String(ua || '');
  const major = (re) => (text.match(re) || [])[1]?.split('.')[0] || '';
  let browser = 'Browser';
  let version = '';
  if (/Edg(?:e|A|iOS)?\//.test(text)) [browser, version] = ['Edge', major(/Edg(?:e|A|iOS)?\/([\d.]+)/)];
  else if (/OPR\/|Opera/.test(text)) [browser, version] = ['Opera', major(/OPR\/([\d.]+)/)];
  else if (/SamsungBrowser\//.test(text)) [browser, version] = ['Samsung Internet', major(/SamsungBrowser\/([\d.]+)/)];
  else if (/Firefox\/|FxiOS\//.test(text)) [browser, version] = ['Firefox', major(/(?:Firefox|FxiOS)\/([\d.]+)/)];
  else if (/Chrome\/|CriOS\//.test(text)) [browser, version] = ['Chrome', major(/(?:Chrome|CriOS)\/([\d.]+)/)];
  else if (/Safari\//.test(text) && /Version\//.test(text)) [browser, version] = ['Safari', major(/Version\/([\d.]+)/)];
  const touch = Number(hints.touchPoints) > 1;
  let os = 'Unknown';
  if (/iPhone|iPod/.test(text)) os = 'iOS';
  else if (/iPad/.test(text) || (/Macintosh/.test(text) && touch)) os = 'iPadOS';
  else if (/Android/.test(text)) os = 'Android';
  else if (/Windows/.test(text)) os = 'Windows';
  else if (/CrOS/.test(text)) os = 'ChromeOS';
  else if (/Mac OS X|Macintosh/.test(text)) os = 'macOS';
  else if (/Linux|X11/.test(text)) os = 'Linux';
  const kind = os === 'iOS' || (os === 'Android' && /Mobile/.test(text)) ? 'phone' : os === 'iPadOS' || os === 'Android' ? 'tablet' : 'computer';
  return { browser, browserVersion: version, os, kind, standalone: Boolean(hints.standalone) };
}

// "Chrome 131 on Windows", "Safari 18 on iOS (Home Screen app)".
export function describeDevice(d) {
  const browser = `${d.browser || 'Browser'}${d.browserVersion ? ` ${d.browserVersion}` : ''}`;
  return `${browser} on ${d.os || 'Unknown'}${d.standalone ? ' (Home Screen app)' : ''}`;
}

// -1, 0 or 1 for "3.45.0" against "3.44.9". Anything missing counts as 0.
export function compareVersions(a, b) {
  const x = String(a || '').split('.').map((n) => parseInt(n, 10) || 0);
  const y = String(b || '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length, 3); i += 1) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

export const STALE_DEVICE_DAYS = 3;
// A device record nobody has opened for this long is cleared automatically (the owner's Admin tab does it, and the rules
// only let a record this old be removed by someone other than its person).
export const DEVICE_EXPIRY_DAYS = 7;

export const isExpiredDevice = (device, nowMs) => Boolean(device.lastSeenMs) && nowMs - device.lastSeenMs > DEVICE_EXPIRY_DAYS * 86400000;

// What is worth pointing out about a device: it is running an older version than `currentVersion`, or has not been open
// for STALE_DEVICE_DAYS. lastSeenMs: milliseconds. Returns a list of short phrases (empty: nothing).
export function deviceFlags(device, currentVersion, nowMs) {
  const flags = [];
  if (compareVersions(device.appVersion, currentVersion) < 0) flags.push(`older version (${device.appVersion || '?'})`);
  if (device.lastSeenMs && nowMs - device.lastSeenMs > STALE_DEVICE_DAYS * 86400000) flags.push(`not open for ${Math.floor((nowMs - device.lastSeenMs) / 86400000)} days`);
  return flags;
}

// The example in the shared edition's empty email box, made from the signed-in person's own first name so it reads as
// someone they might add. The group's is fixed.
export const EXAMPLE_GROUP = 'e.g. Goa';

export function exampleEmail(user) {
  const handle = googleFirstName(user).toLowerCase().replace(/[^a-z0-9]/g, '');
  return handle && handle !== 'me' ? `e.g. ${handle}.pal@gmail.com` : 'e.g. bunty@gmail.com';
}

// The changes that rename a person on one entry, or null if the entry does not name them. Entries save names.
export function personRenameUpdates(entry, oldName, newName) {
  const updates = {};
  if (entry.payer === oldName) updates.payer = newName;
  if (entry.owedBy === oldName) updates.owedBy = newName;
  if (Array.isArray(entry.splitAmong) && entry.splitAmong.includes(oldName)) {
    updates.splitAmong = entry.splitAmong.map((m) => (m === oldName ? newName : m));
  }
  if (entry.splitShares && Object.prototype.hasOwnProperty.call(entry.splitShares, oldName)) {
    const { [oldName]: value, ...rest } = entry.splitShares;
    updates.splitShares = { ...rest, [newName]: value };
  }
  return Object.keys(updates).length ? updates : null;
}

// --- Shared edition: the admin screen ----------------------------------------------------------
// Everyone on any group, once each, with the name they are known by (their email's first part until a person
// record is read). membersByGroup maps group id -> that group's member docs.
export function listPeople(groups, membersByGroup = {}) {
  const people = new Map();
  for (const g of groups || []) {
    for (const raw of g.memberEmails || []) {
      const email = String(raw).toLowerCase();
      const person = people.get(email) || { email, name: '', groupCount: 0 };
      person.groupCount += 1;
      person.name = person.name || memberNameForEmail(membersByGroup[g.id], email) || '';
      people.set(email, person);
    }
  }
  return [...people.values()]
    .map((p) => ({ ...p, name: p.name || p.email.split('@')[0] }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email));
}

// One line on how an entry counts, for a list that is only read. `label` turns a person's key into the name to show.
export function describeEntrySplit(entry, label = (key) => key) {
  const payer = label(entry.payer);
  if (entry.splitType === 'settlement') return `${payer} paid ${label(entry.owedBy)}`;
  if (entry.splitType === 'owed') return `Paid by ${payer} · ${label(entry.owedBy)} owes it`;
  if (!entry.split) return `Paid by ${payer} · personal`;
  const shares = Object.keys(entry.splitShares || {});
  if (shares.length) return `Paid by ${payer} · custom split between ${shares.map(label).join(', ')}`;
  if (entry.splitAmong?.length) return `Paid by ${payer} · split between ${entry.splitAmong.map(label).join(', ')}`;
  return `Paid by ${payer} · split equally`;
}

// --- Shared edition: joining, leaving and being removed ----------------------------------------
// A person record stays after someone goes, so past expenses still add up. Only people whose email is
// still on the group can be picked for something new. People are identified by their lowercase Gmail (see PeopleContext).
export function activeMemberKeys(memberDocs, memberEmails) {
  const emails = new Set((memberEmails || []).map((e) => String(e).toLowerCase()));
  return (memberDocs || []).filter((m) => m.name && emails.has(String(m.email || '').toLowerCase())).map((m) => String(m.email).toLowerCase());
}

// Everyone an entry counts: who paid, who owes, and who it is split between (everyone, if it names nobody).
function namesOnEntry(entry, members) {
  const named = [entry.payer, entry.owedBy, ...(entry.splitAmong || []), ...Object.keys(entry.splitShares || {})];
  if (isSharedEvenSplit(entry) && !entry.splitAmong?.length) named.push(...members);
  return new Set(named.map((n) => resolveMemberName(n, members)).filter(Boolean));
}

// Who an entry's edit form offers: the people still in the group, plus anyone the entry already counts.
export function membersForEntry(entry, members, activeNames) {
  const onEntry = namesOnEntry(entry, members);
  return members.filter((m) => activeNames.includes(m) || onEntry.has(m));
}

// Can this person be removed, or leave? openLines: the group's "who owes whom" lines that name them (empty means
// settled). onEntries: whether any expense counts them - if none does, their record can go too.
// The lines come back with names for people, ready to show.
export function checkMemberRemoval(entries, memberDocs, email) {
  const docs = (memberDocs || []).filter((m) => m.name && m.email);
  const lower = String(email || '').toLowerCase();
  const name = memberNameForEmail(docs, lower);
  if (!name) return { name: null, openLines: [], onEntries: false };
  const keys = docs.map((m) => String(m.email).toLowerCase());
  const nameOf = (key) => memberNameForEmail(docs, key) || key;
  const openLines = computeSettlements(entries || [], 'household', keys, 'amount', { keepOrder: true })
    .filter((l) => l.debtor === lower || l.creditor === lower)
    .map((l) => ({ ...l, debtor: nameOf(l.debtor), creditor: nameOf(l.creditor) }));
  return { name, openLines, onEntries: (entries || []).some((e) => namesOnEntry(e, keys).has(lower)) };
}

// Who the Add Entry form starts with as the payer: what was picked, else - in the household app, where one person keeps the
// books for a stretch of entries - whoever paid the last entry, else the person using this device. Everyone in the shared
// edition is a different person on their own phone, so there it starts with you, not with whoever added something last.
export function defaultPayer({ choice, lastPayer, deviceName, members, entryPayer = null, shared = false }) {
  const order = shared ? [choice, deviceName, lastPayer] : [choice, lastPayer, deviceName];
  return order.find((p) => p && ((members || []).includes(p) || p === entryPayer)) || (members || [])[0];
}

// --- Shared edition: deleting your own account ----------------------------------------------------
// A group you own with nobody else in it simply goes with you. Every other group, and every one-to-one tab, needs you
// settled up first (the same rule as leaving), and a group you own with other people in it has to be dealt with first.
const othersIn = (group, email) => (group.memberEmails || []).map((e) => String(e).toLowerCase()).filter((e) => e !== email);
const ownsAlone = (group, uid, email) => group.kind !== 'direct' && group.ownerUid === uid && othersIn(group, email).length === 0;

// The groups whose balance has to be looked up on the server before the account can go.
export function groupsToCheckForDeletion(groups, uid, email) {
  const me = String(email || '').toLowerCase();
  return (groups || []).filter((g) => !ownsAlone(g, uid, me) && !(g.kind !== 'direct' && g.ownerUid === uid));
}

// What happens to each group, and what is in the way. `checks[groupId]` is checkMemberRemoval's answer for you in that group.
export function accountDeletionPlan(groups, uid, email, checks = {}) {
  const me = String(email || '').toLowerCase();
  const blockers = [];
  const toDelete = [];
  const toLeave = [];
  const toKeep = []; // one-to-one tabs stay, for the other person
  for (const g of groups || []) {
    if (g.kind !== 'direct' && g.ownerUid === uid) {
      const others = othersIn(g, me).length;
      if (others === 0) toDelete.push(g.id);
      else blockers.push({ groupId: g.id, text: `You started "${g.name}" and ${others === 1 ? '1 other person is' : `${others} other people are`} still in it. Delete the group, or remove them, first.` });
      continue;
    }
    const open = checks[g.id]?.openLines || [];
    if (open.length) {
      const where = g.kind === 'direct' ? 'Your one-to-one tab' : `"${g.name}"`;
      blockers.push({ groupId: g.id, text: `${where} is not settled up:\n${describeSettlements(open)}` });
      continue;
    }
    (g.kind === 'direct' ? toKeep : toLeave).push(g.id);
  }
  return { blockers, toDelete, toLeave, toKeep };
}

// "Bob owes Alice ₹250.00", one per line.
export function describeSettlements(lines) {
  return lines.map((l) => `${l.debtor} owes ${l.creditor} ${formatCurrency(l.amount)}`).join('\n');
}

// What an even split saves. The admin app leaves "everyone" blank. With pinNames (shared edition) it names
// who was in it, so adding or removing someone later never re-splits a past expense; splitAll remembers
// that it was everyone, so the next entry's default still follows the whole group.
export function splitFieldsToSave(splitType, splitAmong, members, { pinNames = false, previous = null } = {}) {
  const narrowed = splitType === 'shared' && splitAmong.length > 0 && splitAmong.length < members.length;
  if (!pinNames) return { splitAmong: narrowed ? splitAmong : null };
  if (splitType !== 'shared') return { splitAmong: null, splitAll: null };
  const untouched = previous?.splitAmong?.length === splitAmong.length && splitAmong.every((m) => previous.splitAmong.includes(m));
  return { splitAmong: splitAmong.length ? splitAmong : members, splitAll: untouched ? Boolean(previous.splitAll) : !narrowed };
}

// Even splits that name nobody, with the people (their keys) to write on them before someone new joins.
export function evenSplitsToPin(entries, names) {
  if (!names.length) return [];
  return (entries || [])
    .filter((e) => e && isSharedEvenSplit(e) && !e.splitAmong?.length)
    .map((e) => ({ id: e.id, updates: { splitAmong: names, splitAll: true } }));
}

// Entries the balance maths had to leave out, and why - surfaced in the UI
// so a removed guest or a broken "owed" entry shows up instead of silently
// changing who owes whom.
export function findBalanceIssues(entries, members) {
  const issues = [];
  for (const entry of entries || []) {
    if (!entry || !entry.split) continue;
    const c = classifyEntryForBalance(entry, members);
    if (c.skip && c.skip !== 'zero') {
      issues.push({ id: entry.id, note: entry.note || entry.category || '', amount: Number(entry.amount) || 0, date: entry.date, reason: c.skip });
    }
  }
  return issues;
}

/**
 * @param {Entry[]} entries
 * @param {'household'|'travel'} ledger
 * @param {string[]} dynamicMembers
 * @param {string} valueField
 * @param {{ keepOrder?: boolean }} [options] see computeSettlements
 */
export function computeBalance(entries = [], ledger, dynamicMembers = DEFAULT_PERSONS, valueField = 'amount', { keepOrder = false } = {}) {
  const members = dynamicMembers && dynamicMembers.length > 0 ? dynamicMembers : DEFAULT_PERSONS;
  const { netByMemberScaled, scale } = computeNetByMemberScaled(entries, ledger, members, valueField);

  // netByMemberScaled always sums to exactly 0 across all members (every
  // entry moves money from payer to member(s), never creating or losing
  // any) - so "settled" can be checked as an exact integer equality
  // instead of a float tolerance, and the eventual /scale below is the
  // only division in the whole function, done once per member.
  if (members.length === 2) {
    const p0NetScaled = netByMemberScaled[members[0]];
    const p1NetScaled = netByMemberScaled[members[1]];

    if (keepOrder ? Math.abs(p0NetScaled) < scale : p0NetScaled === 0) {
      return { status: 'settled', amount: 0, debtor: null, creditor: null };
    }

    if (p0NetScaled > 0) {
      return {
        status: 'owes',
        amount: p0NetScaled / (100 * scale),
        debtor: members[1],
        creditor: members[0],
      };
    }

    return {
      status: 'owes',
      amount: p1NetScaled / (100 * scale),
      debtor: members[0],
      creditor: members[1],
    };
  }

  // 3+ members: the largest single transfer from computeSettlements. The
  // largest creditor's whole net used to be reported as one debt, which
  // overstated it whenever more than one person owed them.
  const [first] = computeSettlements(entries, ledger, members, valueField, { keepOrder });
  if (!first) return { status: 'settled', amount: 0, debtor: null, creditor: null };
  return { status: 'owes', amount: first.amount, debtor: first.debtor, creditor: first.creditor };
}

// For 3+ people (e.g. a trip with a guest tagging along), there's no single
// honest "X owes Y" figure the way there is for a two-person household -
// multiple independent debts can exist at once, and computeBalance's
// biggest-debtor-vs-biggest-creditor fallback above silently drops the
// rest. This returns the actual minimal set of pairwise transfers that
// settles everyone up, via the standard "debt simplification" approach:
// repeatedly match whoever currently owes the most against whoever is
// currently owed the most. For exactly 2 members this always produces the
// same single settlement (or none) as computeBalance.
//
// `keepOrder` (shared edition) matches people in member order instead of by amount, and leaves out
// anything under one paisa. Paying any line then removes exactly that line and changes no other, which
// the Personal tab needs: by amount, a payment can re-sort the list and bring the same two people back.
/**
 * @param {Entry[]} entries
 * @param {'household'|'travel'} ledger
 * @param {string[]} dynamicMembers
 * @param {string} valueField
 * @param {{ keepOrder?: boolean }} [options]
 */
export function computeSettlements(entries = [], ledger, dynamicMembers = DEFAULT_PERSONS, valueField = 'amount', { keepOrder = false } = {}) {
  const members = dynamicMembers && dynamicMembers.length > 0 ? dynamicMembers : DEFAULT_PERSONS;
  const { netByMemberScaled, scale } = computeNetByMemberScaled(entries, ledger, members, valueField);

  const creditors = [];
  const debtors = [];
  for (const m of members) {
    const net = netByMemberScaled[m];
    if (net > 0) creditors.push({ member: m, amount: net });
    else if (net < 0) debtors.push({ member: m, amount: -net });
  }
  if (!keepOrder) {
    creditors.sort((a, b) => b.amount - a.amount);
    debtors.sort((a, b) => b.amount - a.amount);
  }

  const settlements = [];
  let ci = 0;
  let di = 0;
  while (ci < creditors.length && di < debtors.length) {
    const c = creditors[ci];
    const d = debtors[di];
    const transfer = Math.min(c.amount, d.amount);
    if (keepOrder ? transfer >= scale : transfer > 0) {
      settlements.push({ debtor: d.member, creditor: c.member, amount: transfer / (100 * scale) });
    }
    c.amount -= transfer;
    d.amount -= transfer;
    if (c.amount === 0) ci += 1;
    if (d.amount === 0) di += 1;
  }
  return settlements;
}

// Each member's share of trip cost - not who paid, but who it's ultimately
// attributed to: personal expenses count fully against the payer, "owed"
// expenses count fully against whoever owes it back, and shared expenses
// split evenly. Mirrors the Excel's "Total Kruti / Total Yash" panel, which
// only ever prices card-paid entries and the ATM withdrawal itself - it
// never assigns an INR cost to individual cash purchases, so neither does
// this (see the exclusion in the caller).
export function computeMemberTotals(entries, members, valueField = 'amount') {
  // Same scaled-units approach as computeBalance, and for the same reason:
  // a k-way shared entry's 1/k-per-member paise share is often fractional,
  // and rounding it per entry means picking someone to give the leftover
  // paisa to - do that the same way every time and it compounds into a
  // real, one-sided bias. LCM(1..memberCount) divides evenly by any subset
  // size (see splitAmong below), keeping every share a whole number with
  // nothing to round until the final /scale below.
  const scale = lcmRange(members.length);
  const totalsScaled = Object.fromEntries(members.map((m) => [m, 0]));
  for (const entry of entries) {
    // A settle-up moves money between people; it isn't anyone's spending.
    if (!entry || entry.splitType === 'settlement' || entry.isTripRollup) continue;
    if (!entry.split) {
      const payer = resolveMemberName(entry.payer, members);
      const amountPaise = toPaise(entry[valueField]);
      if (payer && amountPaise) totalsScaled[payer] += amountPaise * scale;
      continue;
    }
    const c = classifyEntryForBalance(entry, members, valueField);
    if (c.skip) continue;
    if (c.kind === 'shared') {
      const share = (c.valuePaise * scale) / c.splitSet.length;
      c.splitSet.forEach((m) => {
        totalsScaled[m] += share;
      });
    } else {
      Object.entries(c.debits).forEach(([m, paise]) => {
        totalsScaled[m] += paise * scale;
      });
    }
  }
  return Object.fromEntries(members.map((m) => [m, totalsScaled[m] / (100 * scale)]));
}

// Household members left off a trip are in `trip.notGoing`. Never empties the household.
export function tripHousehold(household = [], trip = null) {
  const going = household.filter((m) => !trip?.notGoing?.includes(m));
  return going.length ? going : household;
}

// Carries the trip's `notGoing` onto its entries, so a shared split leaves those people out wherever it is counted
// (health and Ask work from the whole household, not one trip's list). Never saved.
export function markNotGoing(entries, trips = []) {
  const away = trips.filter((t) => t.notGoing?.length);
  if (!entries || !away.length) return entries;
  return entries.map((e) => {
    const trip = away.find((t) => (e.tripId ? e.tripId === t.id : e.tripName === t.name));
    return trip ? { ...e, notGoing: trip.notGoing } : e;
  });
}

// How many of a trip's records name this person. Anyone it is above zero for can't be marked as not going: their
// balance would silently change. A split between "everyone" doesn't name anybody.
export function tripRecordsNaming(name, trip, entries = [], movements = []) {
  const own = (x) => (x.tripId ? x.tripId === trip.id : x.tripName === trip.name);
  const named = (e) =>
    e.payer === name ||
    (e.owedBy === name && (e.splitType === 'owed' || e.splitType === 'settlement')) ||
    (e.splitType === 'custom' && Number(e.splitShares?.[name]) > 0) ||
    (!e.splitAll && Boolean(e.splitAmong?.includes(name))) ||
    Boolean(e.ownCash?.some((p) => p.owner === name));
  return entries.filter((e) => own(e) && named(e)).length + movements.filter((m) => own(m) && (m.owner === name || m.payer === name)).length;
}

// A trip with guests, as the household spent it: each entry cut down to the household's own shares
// (who it was for, not who paid) and dropped when none of it was theirs. `fullAmount` keeps the bill
// where it differs. Without guests the entries come back as they are.
export function householdShareEntries(entries = [], household = [], guests = []) {
  if (!guests?.length) return entries;
  const people = [...household, ...guests];
  return entries.flatMap((entry) => {
    const totals = computeMemberTotals([entry], people);
    const share = household.reduce((sum, m) => sum + (totals[m] || 0), 0);
    if (!share) return [];
    const full = Number(entry.amount || 0);
    return Math.abs(full - share) < 0.005 ? [entry] : [{ ...entry, amount: share, fullAmount: full }];
  });
}

// "My share this month," and a whole calendar year's per-member breakdown
// (P1-16) - both just computeMemberTotals scoped to a period, filtered
// through the same isCountableSpend exclusions (settlements, trip rollups,
// cash withdrawals, wrong ledger) groupByCategory already uses elsewhere,
// so a person's share here is computed exactly the same way it is
// everywhere else in the app, not a second, possibly-inconsistent rule.
export function computeMemberTotalsForPeriod(entries, members, { monthKey = null, year = null, ledger = 'household' } = {}) {
  const targetLedger = ledger ? normalizeLedger(ledger) : null;
  const scoped = targetLedger === 'travel' ? excludeCashSpend(entries || []) : entries || [];
  const filtered = scoped.filter((e) => {
    if (!isCountableSpend(e, monthKey, targetLedger)) return false;
    if (year && e.date?.slice(0, 4) !== String(year)) return false;
    return true;
  });
  return computeMemberTotals(filtered, members);
}

// Every calendar year with at least one entry, newest first, plus the
// current year even if it's still empty - same "always show today's bucket"
// convention as getAvailableMonths.
export function getAvailableYears(entries = []) {
  const years = new Set((entries || []).map((e) => e.date?.slice(0, 4)).filter(Boolean));
  const sorted = [...years].sort().reverse();
  const current = String(new Date().getFullYear());
  if (!sorted.includes(current)) sorted.unshift(current);
  return sorted;
}

// Which year a "yearly" view opens on: this year, not the newest year that has
// an entry (a recurring bill's later installments are dated into next year, which
// made 2027 the default). Falls back to the newest listed year if today's year
// somehow isn't in the list.
export function getDefaultYear(availableYears, today = todayISO()) {
  const current = today.slice(0, 4);
  return availableYears.includes(current) ? current : availableYears[0];
}

// A shared ATM withdrawal and the itemized Cash-tagged purchases it funds
// both carry a real INR `amount`, but they're the same money once, not
// twice - the withdrawal already creates the shared debt for that cash
// (both people owe half of what was taken out), so re-splitting each
// individual Cash-tagged purchase on top double-counts it. Every
// trip-level money figure (the overall balance, per-person totals, total
// spend) excludes Cash-paid entries for this reason; Category Breakdown
// is the one place that's supposed to look at them, since it wants to
// know *what* the cash went on, not re-total it.
//
// This one-line filter went unnoticed as a source of real bugs for a
// while: it's easy to add a new trip-level total and forget it needs the
// same exclusion, since the mistake doesn't show up until a trip has a
// withdrawal AND shared (not personal) cash purchases funded by it -
// Taiwan's cash was all personal, so nothing to double-count; Sri Lanka
// and South Korea both had shared cash purchases, and both silently
// double-counted until caught against their real Splitwise settlement
// figures. See tests/utils.test.mjs for the regression cases.
// The one exception is cash an owner bought before the trip (starting cash with a rupee rate, see tripCash.js): nobody was
// charged for it, so the part of a purchase it paid for counts, as paid by its owner. An exchange of two owners' cash
// counts as each one's own part.
// A second exception, when `people` ({ household, trips }) is given: a trip guest who was not in on any withdrawal of that
// currency still owes their share of what the withdrawn cash bought (see guestCashShares).
export function excludeCashSpend(entries, people = null) {
  const spend = entries.flatMap((e) => (isCashPaid(e) || (isCashExchange(e) && e.ownCash?.length > 1) ? ownCashAsSpend(e) : [e]));
  return people ? [...spend, ...guestCashShares(entries, people)] : spend;
}

// The withdrawal charged the people it was split between for the whole of the cash, so a guest outside it would never be
// asked for a purchase made for them. Each such share is added as two entries: the guest owes it to a funder, and the
// funder's own spend goes down by the same, so the trip total does not move. Left alone: a purchase a guest paid for (it
// may be their own cash), and a guest who was in on any of the withdrawals (their share is already charged to them).
function guestCashShares(entries, { household = [], trips = [] }) {
  const out = [];
  for (const trip of trips) {
    const guests = trip.guests || [];
    if (!guests.length) continue;
    const names = [...new Set([...household, ...guests])];
    const own = entries.filter((e) => (e.tripId ? e.tripId === trip.id : e.tripName === trip.name));
    const withdrawals = own.filter((e) => isWithdrawalEntry(e) && !isCashExchange(e));
    if (!withdrawals.length) continue;
    for (const e of own) {
      if (!isCashPaid(e) || guests.includes(resolveMemberName(e.payer, names))) continue;
      const fundedPaise = toPaise(e.amount) - (e.ownCash || []).reduce((sum, p) => sum + toPaise(p.amount), 0);
      if (!fundedPaise) continue;
      const sameCurrency = withdrawals.filter((w) => (w.localCurrency || '') === (e.localCurrency || ''));
      const funded = computeMemberTotals(sameCurrency.length ? sameCurrency : withdrawals, names);
      const funders = names.filter((n) => funded[n] > 0);
      const shares = computeMemberTotals([{ ...e, amount: fundedPaise / 100 }], names);
      for (const guest of guests) {
        if (funded[guest] > 0 || !toPaise(shares[guest])) continue;
        const portions = customSharePortions(toPaise(shares[guest]), funded, funders);
        for (const [funder, paise] of Object.entries(portions)) {
          const base = { ...e, payer: funder, split: true, splitAmong: null, rewardPoints: null, paidWithPoints: null, ownCash: null };
          out.push({ ...base, id: `${e.id}:${guest}:${funder}:owed`, amount: paise / 100, splitType: 'owed', owedBy: guest });
          out.push({ ...base, id: `${e.id}:${guest}:${funder}:less`, amount: -paise / 100, splitType: 'custom', splitShares: { [funder]: 1 }, owedBy: null });
        }
      }
    }
  }
  return out;
}

// `ownCash` is [{ owner, amount }] (added by applyCashFunding). Who it was for stays as entered: a shared or custom split is
// unchanged, an "owed" purchase is still owed by the same person, and a personal one is owed by whoever it was for when
// that is not the owner of the cash.
function ownCashAsSpend(e) {
  return (e.ownCash || []).map(({ owner, amount }) => {
    const paid = { ...e, amount, payer: owner };
    if (e.split && e.splitType === 'owed') return e.owedBy === owner ? { ...paid, split: false } : paid;
    if (e.split || e.payer === owner) return paid;
    return { ...paid, split: true, splitType: 'owed', owedBy: e.payer };
  });
}

// Cash-ness comes from the instrument type saved on the entry (paymentType),
// not its label - labels change on rename and gain " · Owner" suffixes when
// two methods share a name, and either silently brought the double counting
// above back. Entries saved before paymentType existed fall back to the old
// label check.
function isCashInstrumentEntry(entry) {
  if (entry.paymentType) return entry.paymentType === 'cash';
  const base = String(entry.paymentMethod || '').split(' · ')[0].trim().toLowerCase();
  return base === 'cash';
}

// An ATM withdrawal is the card/forex charge that carries the shared debt for
// the cash, so it is never itself paid in cash. The old Edit Entry form let
// "Cash withdrawal" be ticked on any entry, and on ordinary cash purchases
// that made the app count them as cash coming IN (and double charge them to
// the trip) - so a cash-paid entry is never a withdrawal, whatever its flag says.
export function isWithdrawalEntry(entry) {
  return Boolean(entry?.isWithdrawal) && !isCashInstrumentEntry(entry);
}

// A currency exchange: a withdrawal whose money came from other cash (`exchangedFrom`), not from a card.
export function isCashExchange(entry) {
  return Boolean(entry?.exchangedFrom?.currency) && isWithdrawalEntry(entry);
}

// A withdrawal is never "cash spend": it's the card/forex charge that carries
// the shared debt for the cash.
// A settlement is money handed from one person to another (the Settle Up form
// defaults its payment method to Cash), not a purchase out of the trip's cash
// pool - counting it as cash spend dropped it from the trip balance, so "X owes
// Y" never moved after recording a payment.
export function isCashPaid(entry) {
  if (!entry || isWithdrawalEntry(entry) || entry.splitType === 'settlement') return false;
  return isCashInstrumentEntry(entry);
}

// Same basis as computeMemberTotals, not Category Breakdown - card
// entries plus the ATM withdrawal itself, never the itemized cash
// purchases it funded. Total trip expense computed this way always
// equals the sum of computeMemberTotals' per-person figures; Category
// Breakdown can legitimately total less when some withdrawn cash is
// still unspent, and that's not a mismatch to reconcile.
// Pass the trip's members to leave out the same entries the balance maths
// skips (see findBalanceIssues), so the total still equals the per-person sum.
// Cash on hand for a trip, in its local currency. Withdrawals come from the
// trip's withdrawal entries (which carry localAmount) - a separate cash
// movement used to be written alongside each one with no link between them,
// so deleting or editing the entry left the tile counting cash that was
// never withdrawn. Trips with no withdrawal entries (older data) fall back
// to the movements.
// tripId is the real join key (P1-4); legacyTripName is a fallback for any
// entry/cashMovement the backfill hasn't (yet, or couldn't confidently)
// tag with a tripId.
export function computeTripCashStats(entries, cashMovements, tripId, legacyTripName, primaryCurrency = '') {
  const { opening, withdrawn, spent, balance } = computeTripCashByCurrency(entries, cashMovements, tripId, legacyTripName, primaryCurrency)[0];
  return { opening, withdrawn, spent, balance };
}

// A trip can handle more than one foreign currency (a Malaysia + Singapore trip): its currencies are
// the main one (`trip.currency`) plus `trip.otherCurrencies`, main first. A trip with no others is
// exactly what it always was.
export function getTripCurrencies(trip) {
  const primary = trip?.currency || 'INR';
  const extra = Array.isArray(trip?.otherCurrencies) ? trip.otherCurrencies : [];
  return [primary, ...extra.filter((c, i) => c && c !== primary && extra.indexOf(c) === i)];
}

// The currency an entry's local amount (or a cash record's amount) is in. Anything saved before trips
// had several currencies carries none, and means the trip's main currency.
export function localCurrencyOf(item, primaryCurrency = '') {
  return item?.localCurrency || item?.currency || primaryCurrency || '';
}

// Cash on hand, one row per currency: the main currency first (always, even with no activity), then
// any other currency the trip has cash records or cash purchases in. Each currency is its own pool -
// ATM withdrawals in one never fund purchases in another.
export function computeTripCashByCurrency(entries, cashMovements, tripId, legacyTripName, primaryCurrency = '') {
  const matchesTrip = (x) => (x.tripId ? x.tripId === tripId : x.tripName === legacyTripName);
  const tripEntries = (entries || []).filter((e) => normalizeLedger(e.ledger) === 'travel' && matchesTrip(e));
  const tripMovements = (cashMovements || []).filter(matchesTrip);
  const pools = new Map();
  const pool = (currency) => {
    if (!pools.has(currency)) pools.set(currency, { currency, openingP: 0, withdrawnP: 0, exchangedP: 0, spentP: 0 });
    return pools.get(currency);
  };
  pool(primaryCurrency);
  for (const m of tripMovements.filter((x) => x.type === 'opening')) pool(localCurrencyOf(m, primaryCurrency)).openingP += toPaise(m.amount);
  const withdrawalEntries = tripEntries.filter((e) => isWithdrawalEntry(e) && !isCashExchange(e));
  if (withdrawalEntries.length) {
    for (const e of withdrawalEntries) pool(localCurrencyOf(e, primaryCurrency)).withdrawnP += toPaise(e.localAmount);
  } else {
    for (const m of tripMovements.filter((x) => x.type === 'withdrawal')) pool(localCurrencyOf(m, primaryCurrency)).withdrawnP += toPaise(m.amount);
  }
  for (const e of tripEntries.filter(isCashExchange)) {
    pool(e.exchangedFrom.currency).exchangedP -= toPaise(e.exchangedFrom.amount);
    pool(localCurrencyOf(e, primaryCurrency)).exchangedP += toPaise(e.localAmount);
  }
  for (const e of tripEntries.filter(isCashPaid)) pool(localCurrencyOf(e, primaryCurrency)).spentP += toPaise(e.localAmount);
  // `exchanged` is the net: what exchanges brought into this currency less what they took out.
  return [...pools.values()].map(({ currency, openingP, withdrawnP, exchangedP, spentP }) => ({
    currency,
    opening: openingP / 100,
    withdrawn: withdrawnP / 100,
    exchanged: exchangedP / 100,
    spent: spentP / 100,
    balance: (openingP + withdrawnP + exchangedP - spentP) / 100,
  }));
}

export function computeTripTotalSpend(entries, members = null) {
  const totalPaise = excludeCashSpend(entries)
    .filter((e) => e.splitType !== 'settlement' && !e.isTripRollup)
    .filter((e) => {
      if (!members) return true;
      if (!e.split) return Boolean(resolveMemberName(e.payer, members));
      const c = classifyEntryForBalance(e, members);
      return !c.skip || c.skip === 'zero';
    })
    .reduce((sum, e) => sum + toPaise(e.amount), 0);
  return totalPaise / 100;
}

// Turns already-computed trip figures into a plain-text prompt for the AI
// digest - the model only narrates these numbers, it never sees raw
// entries or does any math itself, so it can't invent a figure that
// doesn't match the ledger.
export function buildTripDigestPrompt({
  tripName,
  currency = 'INR',
  totalSpend,
  memberTotals = {},
  categoryBreakdown = [],
  settlementLines = [],
}) {
  const memberLines = Object.entries(memberTotals)
    .map(([name, amount]) => `- ${name}: ${formatCurrency(amount, currency)}`)
    .join('\n');
  const categoryLines = categoryBreakdown
    .map((c) => `- ${c.category}: ${formatCurrency(c.amount, currency)}`)
    .join('\n');
  const settlementText = settlementLines.length > 0 ? settlementLines.join('\n') : 'Everyone is settled up.';

  return `You are summarizing a trip's expenses for a small group of friends/family. Write a short, warm, plain-English digest (3-5 sentences, no headers or bullet points in your answer) covering: total spend, which category dominated, and who owes whom. Use only the numbers given below - never invent or estimate a number that isn't listed.

Trip: ${tripName}
Total spend: ${formatCurrency(totalSpend, currency)}

Per-person totals:
${memberLines || 'No entries yet.'}

Category breakdown:
${categoryLines || 'No entries yet.'}

Settlement:
${settlementText}`;
}

// Gemini's structured-output validation rejects an empty `enum` array
// outright - a ledger with (in principle) zero categories or members turned
// every AI feature constrained by that list into a hard failure before the
// AI ever saw the prompt (P1-15). An empty source list just means "nothing
// to constrain to," not "nothing valid exists," so it falls back to a plain
// unconstrained string instead of an enum.
function enumOrOpenString(values) {
  return values && values.length ? { type: 'string', enum: values } : { type: 'string' };
}

// Constrains the category suggestion to a value that's actually in the
// ledger's category list (via enum) - the model can't hallucinate a
// category that doesn't exist, it can only pick from what's given.
export function buildCategorySuggestionSchema(categories) {
  return {
    type: 'object',
    properties: { category: enumOrOpenString(categories) },
    required: ['category'],
  };
}

export function buildCategorySuggestionPrompt(note, categories) {
  return `Given this expense note: "${note}"\n\nSuggest the single best matching category from this list: ${categories.join(', ')}.`;
}

// Same enum-constraint approach for quick-add: category/payer/splitType/
// paymentMethod can only ever be a value that's actually valid for this
// ledger, so a parsed entry never needs its own extra validation pass
// before landing in the form.
export function buildQuickAddSchema({ categories, members, paymentMethods = [], isTravel = false }) {
  const properties = {
    amount: { type: 'number', description: 'The expense amount as a plain number, no currency symbol.' },
    category: enumOrOpenString(categories),
    payer: enumOrOpenString(members),
    splitType: { type: 'string', enum: ['shared', 'personal', 'owed', 'custom'] },
    owedBy: enumOrOpenString(members),
    splitShares: {
      type: 'array',
      description: 'Only for splitType "custom": each person and the amount of the total that is theirs.',
      items: {
        type: 'object',
        properties: { person: enumOrOpenString(members), amount: { type: 'number' } },
        required: ['person', 'amount'],
      },
    },
    note: { type: 'string' },
    date: { type: 'string', description: 'ISO date YYYY-MM-DD, resolved from any relative date mentioned (e.g. yesterday).' },
  };
  const required = ['amount', 'category', 'payer', 'splitType', 'note', 'date'];
  if (isTravel && paymentMethods.length > 0) {
    properties.paymentMethod = { type: 'string', enum: paymentMethods };
  }
  return { type: 'object', properties, required };
}

export function buildQuickAddPrompt(text, { members, today }) {
  return `Parse this casual expense description into structured fields. Today's date is ${today}.

"${text}"

Rules:
- amount: the numeric amount only, no currency symbol.
- category: pick the single best match from the allowed list - never invent a new one.
- payer: who paid, from the allowed list of people (${members.join(', ')}). If not mentioned, default to ${members[0]}.
- splitType: "shared" if the cost is split between everyone (the default for most expenses), "personal" if it's explicitly just for the payer alone, "owed" if one specific other person owes the full amount back.
- owedBy: only set this when splitType is "owed" - who owes the money back. Must be different from payer.
- "custom" is for when the text gives each person's own amount (e.g. "15 total, 5 mine and 10 Priya's") - then set splitType to "custom" and list every person's amount in splitShares, adding up to the total. Otherwise leave splitShares out.
- date: resolve any relative date mentioned (e.g. "yesterday", "last Monday") against today's date, in YYYY-MM-DD format. Default to today if no date is mentioned.
- note: a short cleaned-up description of what the expense was for.`;
}

// Constrains a natural-language question to a list of one or more fixed,
// computable metrics - the AI's only job is figuring out WHAT the user is
// asking for (breaking a compound question like "compare X and Y" into
// several small queries), WHICH ledger/trip each one is about, and which
// category/person/month it refers to - never computing an answer itself.
// resolveAskQuery below does the actual math, with the same functions the
// rest of the app already uses and trusts. scope+trip make the chat usable
// from anywhere (e.g. asking about a trip while sitting on the Payments
// tab) instead of only ever answering about whatever's on screen.
export function buildAskQuestionSchema({ categories, members, trips }) {
  return {
    type: 'object',
    properties: {
      queries: {
        type: 'array',
        minItems: 1,
        maxItems: 6,
        items: {
          type: 'object',
          properties: {
            scope: { type: 'string', enum: ['household', 'travel'] },
            trip: enumOrOpenString(trips),
            metric: {
              type: 'string',
              enum: [
                'total_spend',
                'category_total',
                'member_total',
                'balance',
                'entry_count',
                'biggest_expense',
                'smallest_expense',
                'monthly_trend',
                'trip_comparison',
              ],
            },
            category: enumOrOpenString(categories),
            member: enumOrOpenString(members),
            month: { type: 'string', description: 'YYYY-MM, e.g. 2026-08. Omit for all-time.' },
            count: {
              type: 'integer',
              description: 'How many results for biggest_expense/smallest_expense, e.g. 3 for "top 3". Omit for just 1.',
            },
          },
          required: ['metric', 'scope'],
        },
      },
    },
    required: ['queries'],
  };
}

export function buildAskQuestionPrompt(question, { categories, members, trips, today, currentContext }) {
  return `Turn this question about an expense ledger into one or more structured queries. Today's date is ${today}. You are currently viewing: ${currentContext}. Break a compound question (e.g. "compare X and Y", "highest and lowest of each") into a separate query per distinct fact needed - don't try to cram multiple facts into one query.

"${question}"

Rules:
- scope: "household" or "travel" - which ledger this query is about. If the question doesn't name a specific trip or say "household", default to what's currently being viewed (above) rather than guessing.
- trip: only when scope is "travel" and the question names a specific trip (e.g. "my Japan trip") - match it to the closest name in the allowed list (${trips.length > 0 ? trips.join(', ') : 'no trips yet'}) even if not spelled exactly the same. Omit for "travel overall, across every trip".
- metric:
  - "total_spend" - overall total spend, optionally scoped to a month.
  - "category_total" - total for one specific category (needs category).
  - "member_total" - total for one specific person (needs member).
  - "balance" - who currently owes whom.
  - "entry_count" - how many entries/transactions there are.
  - "biggest_expense" - the largest expense(s), optionally scoped to a category and/or month.
  - "smallest_expense" - the smallest expense(s), optionally scoped to a category and/or month.
  - "monthly_trend" - spend total for each of the last 6 months.
  - "trip_comparison" - breaks spend down per trip (optionally scoped to one category), ranked highest first. Use this - not category_total - whenever the question asks "which trip", "compare trips", or wants a per-trip breakdown rather than one combined number. Ignores trip/scope (always compares across every trip).
- category: from the allowed list (${categories.join(', ')}) - only when relevant to that query.
- member: from the allowed list (${members.join(', ')}) - only when relevant to that query.
- month: resolve any month/date mentioned into YYYY-MM format against today's date. Omit entirely if that query isn't time-scoped.
- count: only for biggest_expense/smallest_expense - set this when the question asks for more than one (e.g. "top 3", "5 biggest"). Omit for just the single highest/lowest.`;
}

// Resolves one query spec (an item from buildAskQuestionSchema's queries
// array) against the full entry set - every household AND travel entry,
// across every trip, since the chat is reachable from anywhere and a
// question can name a trip that has nothing to do with whatever's
// currently on screen. scope/trip narrow it down first, then the same
// filters and aggregation functions the rest of the app already uses
// (isCountableSpend, computeMemberTotals, computeBalance/
// computeSettlements) do the actual math - never the AI's own arithmetic,
// so it can't report a figure that doesn't match the ledger. Called once
// per query when a question decomposes into several. Money is always
// formatted in INR - that's the only currency amount/e.amount is ever
// denominated in (a trip's localAmount is reference-only, never what
// drives a total), so there's no per-trip currency to thread through here.
export function resolveAskQuery(spec, allEntries, members, trips = []) {
  const currency = 'INR';
  const scope = normalizeLedger(spec.scope || 'household');
  const month = spec.month || null;
  const scopeLabel = month ? formatMonthLabel(month) : 'all time';
  let scoped = allEntries.filter((e) => normalizeLedger(e.ledger) === scope);
  if (scope === 'travel' && spec.trip) {
    // spec.trip is a name (the AI's schema enumerates trip names, since
    // that's what a person types/asks about) - resolve it to the real join
    // key, tripId, with a tripName fallback for any entry the backfill
    // hasn't (yet, or couldn't confidently) tag.
    const matchedTrip = trips.find((t) => t.name?.trim().toLowerCase() === spec.trip.trim().toLowerCase());
    scoped = scoped.filter((e) => (matchedTrip && e.tripId === matchedTrip.id) || (!e.tripId && e.tripName === spec.trip));
  }
  const tripLabel = scope === 'travel' && spec.trip ? ` (${spec.trip})` : '';
  const countable = scoped.filter((e) => isCountableSpend(e, month, scope));
  const guestNames = new Set(trips.flatMap((t) => t.guests || []));
  const cashPeople = { household: members.filter((m) => !guestNames.has(m)), trips };

  switch (spec.metric) {
    case 'total_spend': {
      const total = countable.reduce((sum, e) => sum + Number(e.amount || 0), 0);
      return `Total spend${tripLabel} (${scopeLabel}): ${formatCurrency(total, currency)}.`;
    }
    case 'category_total': {
      if (!spec.category) return "I couldn't tell which category you meant.";
      const total = countable
        .filter((e) => e.category === spec.category)
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);
      return `${spec.category}${tripLabel} (${scopeLabel}): ${formatCurrency(total, currency)}.`;
    }
    case 'member_total': {
      if (!spec.member) return "I couldn't tell which person you meant.";
      // Same basis as the trip screen's per-person totals: trip cash purchases
      // are already carried by the ATM withdrawal, so counting them again
      // inflated the answer (settlements/rollups are skipped inside
      // computeMemberTotals).
      const basis = scope === 'travel' ? excludeCashSpend(scoped, cashPeople) : scoped;
      const monthScoped = month ? basis.filter((e) => getMonthKey(e.date) === month) : basis;
      const totals = computeMemberTotals(monthScoped, members);
      return `${spec.member}${tripLabel} (${scopeLabel}): ${formatCurrency(totals[spec.member] || 0, currency)}.`;
    }
    case 'balance': {
      const balanceEntries = scope === 'travel' ? excludeCashSpend(scoped, cashPeople) : scoped;
      if (members.length > 2) {
        const settlements = computeSettlements(balanceEntries, scope, members);
        return settlements.length === 0
          ? `Everyone is settled up${tripLabel}.`
          : `${settlements.map((s) => `${s.debtor} owes ${s.creditor} ${formatCurrency(s.amount, currency)}`).join('; ')}.`;
      }
      const balance = computeBalance(balanceEntries, scope, members);
      return balance.status === 'settled'
        ? `Everyone is settled up${tripLabel}.`
        : `${balance.debtor} owes ${balance.creditor} ${formatCurrency(balance.amount, currency)}.`;
    }
    case 'entry_count': {
      return `${countable.length} ${countable.length === 1 ? 'entry' : 'entries'}${tripLabel} (${scopeLabel}).`;
    }
    case 'biggest_expense':
    case 'smallest_expense': {
      // Refunds (negative amounts) aren't expenses - "smallest expense" used to
      // answer with a -₹200 refund.
      const positive = countable.filter((e) => Number(e.amount) > 0);
      const pool = spec.category ? positive.filter((e) => e.category === spec.category) : positive;
      const label = spec.metric === 'biggest_expense' ? 'Biggest' : 'Smallest';
      const scopedIn = spec.category ? ` in ${spec.category}` : '';
      if (pool.length === 0) return `No expenses recorded${scopedIn}${tripLabel} (${scopeLabel}).`;
      // Clamped to a sane range - "top 3" is a normal ask, "top 500" isn't
      // and would just dump the whole ledger into one narration prompt.
      const count = Math.min(10, Math.max(1, Math.round(spec.count) || 1));
      const sorted = [...pool].sort((a, b) =>
        spec.metric === 'biggest_expense' ? Number(b.amount) - Number(a.amount) : Number(a.amount) - Number(b.amount),
      );
      const picks = sorted.slice(0, count);
      if (picks.length === 1) {
        const picked = picks[0];
        const categoryPart = spec.category ? '' : ` on ${picked.category}`;
        return `${label} expense${scopedIn}${tripLabel} (${scopeLabel}): ${formatCurrency(picked.amount, currency)}${categoryPart}${picked.note ? ` (${picked.note})` : ''}, paid by ${picked.payer}.`;
      }
      const lines = picks.map((e, i) => {
        const categoryPart = spec.category ? '' : ` on ${e.category}`;
        return `${i + 1}. ${formatCurrency(e.amount, currency)}${categoryPart}${e.note ? ` (${e.note})` : ''}, paid by ${e.payer}`;
      });
      return `Top ${picks.length} ${label.toLowerCase()} expenses${scopedIn}${tripLabel} (${scopeLabel}): ${lines.join('; ')}.`;
    }
    case 'monthly_trend': {
      const monthly = getLast6MonthsData(scoped, scope);
      return `${monthly.map((m) => `${m.label}: ${formatCurrency(m.total, currency)}`).join(', ')}.`;
    }
    case 'trip_comparison': {
      // Deliberately ignores scope/trip above (scoped/countable) - the
      // whole point is comparing across every trip, so it re-derives its
      // own travel-only slice from allEntries instead.
      // Groups by tripId where present (the real join key) so two trips
      // that once shared a name are never merged into one line, falling
      // back to tripName grouping only for entries the backfill hasn't
      // tagged; each group's display name is then resolved from `trips`
      // (or the legacy tripName itself), so a rename is reflected here too.
      const travelEntries = allEntries.filter((e) => normalizeLedger(e.ledger) === 'travel');
      const tripsById = Object.fromEntries(trips.map((t) => [t.id, t]));
      const groups = new Map();
      travelEntries.forEach((e) => {
        const key = e.tripId ? `id:${e.tripId}` : e.tripName ? `name:${e.tripName}` : null;
        if (!key) return;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(e);
      });
      const categoryPart = spec.category ? ` on ${spec.category}` : '';
      if (groups.size === 0) return `No trips recorded yet.`;
      const perTrip = Array.from(groups.entries())
        .map(([key, tripEntries]) => {
          const label = key.startsWith('id:') ? tripsById[key.slice(3)]?.name || 'Unknown trip' : key.slice(5);
          const total = tripEntries
            .filter((e) => isCountableSpend(e, month, 'travel') && (!spec.category || e.category === spec.category))
            .reduce((sum, e) => sum + Number(e.amount || 0), 0);
          return { label, total };
        })
        .filter((t) => t.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 10);
      if (perTrip.length === 0) return `No${categoryPart} expenses recorded across any trip (${scopeLabel}).`;
      const lines = perTrip.map((t) => `${t.label}: ${formatCurrency(t.total, currency)}`);
      return `Spend${categoryPart} by trip (${scopeLabel}): ${lines.join(', ')}.`;
    }
    default:
      return "I couldn't understand that question.";
  }
}

// Turns a list of already-computed, already-correct facts (one string per
// resolveAskQuery call) into one natural-sounding answer to the original
// question - the app has already done every calculation by this point,
// this call only phrases them. "Never invent" keeps a compound question
// (e.g. "compare X and Y") from getting a made-up comparison sentence
// layered on top of facts that don't actually say which one is bigger.
export function buildAskAnswerNarrationPrompt(question, facts) {
  return `Answer this question in a short, natural sentence or two, using ONLY the facts listed below - never invent, estimate, or infer any number, comparison, or conclusion that isn't directly supported by them.

Question: "${question}"

Facts:
${facts.map((f) => `- ${f}`).join('\n')}`;
}

// The trip's own last entry date, used as the default date for a new
// household rollup line - a trip rolled up (or backfilled) well after it
// happened should read as having happened then, not on whatever day
// someone got around to clicking "Add to Main Ledger".
export function getTripLastDate(entries) {
  return entries.reduce((max, e) => (e.date && e.date > max ? e.date : max), '');
}

export function getMonthKey(dateStr) {
  if (!dateStr) return '';
  return dateStr.slice(0, 7);
}

export function formatMonthLabel(monthKey) {
  if (!monthKey) return '';
  const [year, month] = monthKey.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

// The months the passbook can show, newest first, with this month always among them. The picker opens scrolled to the
// selected month (see PickerField), so later months (installments, bills dated ahead) wait above it.
export function getAvailableMonths(entries = [], today = new Date()) {
  const current = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const months = new Set(entries.map((e) => getMonthKey(e.date)).filter(Boolean));
  months.add(current);
  return [...months].sort().reverse();
}

// The passbook's order: pinned entries first, then newest date first, and within a date the one created last first.
// An entry still waiting for the server has no creation time yet, and it is the newest of all.
export function comparePassbookEntries(a, b) {
  if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
  const byDate = (b.date || '').localeCompare(a.date || '');
  if (byDate !== 0) return byDate;
  return (b.createdAt ?? '9999').localeCompare(a.createdAt ?? '9999');
}

// Adds `months` calendar months to an ISO date string, clamping the day to
// the target month's length (e.g. Jan 31 + 1 month -> Feb 28/29, not Mar 3).
export function addMonthsToDateISO(dateStr, months) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const totalMonths = (m - 1) + months;
  const targetYear = y + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const targetDay = Math.min(d, daysInTargetMonth);
  const mm = String(targetMonth + 1).padStart(2, '0');
  const dd = String(targetDay).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

// Splits `total` into `count` amounts (rounded to paise/cents) that sum
// exactly back to `total`, distributing the leftover paise across the
// first few installments instead of inflating a single one.
export function splitAmountEvenly(total, count) {
  const totalCents = Math.round(total * 100);
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => (base + (i < remainder ? 1 : 0)) / 100);
}

// A short, locally-unique-enough id for correlating records created
// together (e.g. an installment set's siblings, via entry.installmentGroupId)
// - not a security token and never used as a Firestore doc id itself, so
// Math.random() is fine; doesn't need this file's zero-import rule bent for
// a real UUID library.
export function generateGroupId(prefix = 'grp') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

// User-typed money: "1200", "1,200.50", " 1 200 " -> a number rounded to
// paise; anything else -> null. parseFloat('1,200') is 1, and the website
// ignores the numeric-keyboard hint, so typing "1,200" used to save ₹1.
// Negatives only where they mean something (card refunds, points earned).
export function parseAmountInput(text, { allowNegative = false } = {}) {
  if (text == null) return null;
  const cleaned = String(text).replace(/[\s,]/g, '');
  if (!/^-?(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || (value < 0 && !allowNegative)) return null;
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

// Flips a typed amount between a plain figure and a negative one. A phone's decimal keypad has no minus key, so
// fields that can be a credit (a statement's actual bill) get a button that calls this instead.
export function toggleNegativeText(text) {
  const t = String(text ?? '').trim();
  return t.startsWith('-') ? t.slice(1).trim() : `-${t}`;
}

// An entry's amount as typed plus the "Refund / Reversal" box: a refund (money received) is stored as a
// minus (an expense of -500 is 500 coming in), so balances, category totals and card refunds all
// follow without special cases. A leading "-" typed by hand means the same as the switch. 0 stays 0.
export function parseSignedAmountInput(text, received = false) {
  const value = parseAmountInput(text, { allowNegative: true });
  if (value == null) return null;
  if (value === 0) return 0;
  return received || value < 0 ? -Math.abs(value) : value;
}

// Whether a card transaction's amount can be saved. ₹0 is allowed for exactly one purpose: a line that
// carries only points / cashback (a bank bonus, a lump from spending before tracking began) - so it
// needs a reward override typed in, and never applies to a statement-only card (no rewards there).
export function isSavableCardTxnAmount(amount, rewardOverride, statementOnly = false, pointsRedeemed = null) {
  if (amount == null || !Number.isFinite(amount)) return false;
  if (amount !== 0) return true;
  // A ₹0 line stands for something that is not a purchase: a bonus (reward override) or points cashed in.
  return !statementOnly && ((rewardOverride != null && Number.isFinite(rewardOverride)) || (pointsRedeemed != null && pointsRedeemed > 0));
}

// A standalone points redemption (points cashed in for a voucher, a statement credit or a miles
// transfer - nothing bought on the card) is a ₹0 card line flagged isRedemption with the points
// spent in pointsRedeemed. It earns nothing, adds no spend and leaves the bill alone; the card's
// "points in account" total just subtracts it, like the points used on a SmartBuy / Travel booking.
export function isPointsRedemption(txn) {
  return txn?.isRedemption === true;
}

// A card that earns points rather than cashback (HDFC Diners, HSBC Premier) - the only kind with points
// to redeem.
export function isPointsCard(card) {
  return CARD_REWARD_STRATEGIES.find((st) => st.key === card?.rewardStrategy)?.unit === 'points';
}

// The one place a points redemption's card record is built, so the Cards tab and a Travel entry paid
// with points save exactly the same thing (a ₹0 line: no spend, no earning, no bill - only points out).
export function buildPointsRedemptionTxn(card, { points, date, description, category = null }) {
  const params = resolveCardParams(card, date);
  return {
    cardId: card.id,
    amount: 0,
    date,
    description: description || 'Points redeemed',
    ...inferCardRewardFields(card, category, params, null, { bookings: false }),
    pointsRedeemed: points,
    isRedemption: true,
    rewardOverride: null,
  };
}

// A trip entry keeps one signed number for its points: redeemed minus earned (positive = spent). The form shows the two apart;
// these split the saved number into them and put them back together. On a points card the card line holds what was redeemed, so
// both figures come back; without one only the difference is known.
export function splitEntryPoints(net, cardRedeemed = null) {
  const saved = net == null || net === '' ? null : Number(net);
  const onCard = Number(cardRedeemed) > 0 ? Number(cardRedeemed) : 0;
  const round = (n) => Math.round(n * 100) / 100;
  if (onCard > 0) {
    const earned = saved == null ? 0 : round(onCard - saved);
    if (earned >= 0) return { earned: earned || null, redeemed: onCard };
  }
  if (saved == null || saved === 0) return { earned: null, redeemed: null };
  return saved > 0 ? { earned: null, redeemed: saved } : { earned: -saved, redeemed: null };
}

export function netEntryPoints(earned, redeemed) {
  if (earned == null && redeemed == null) return null;
  return Math.round(((redeemed || 0) - (earned || 0)) * 100) / 100;
}

// A Points Earned / Points Redeemed box: empty is null, a plain number above zero is that number, anything else (a minus, text,
// zero) is NaN so the form can say so.
export function parsePointsField(text) {
  if (String(text ?? '').trim() === '') return null;
  const n = parseAmountInput(String(text));
  return n != null && n > 0 ? n : NaN;
}

// Whole points, more than zero ("5,000" is fine); anything else is not a redemption.
export function parseRedeemedPoints(text) {
  const n = parseAmountInput(text);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// Comma-separated free text ("vacation, reimbursable") into a clean tag
// list - trimmed, empties dropped, duplicates (case-insensitive) collapsed
// to the first spelling seen.
export function parseTagsInput(text) {
  const seen = new Set();
  const tags = [];
  for (const raw of (text || '').split(',')) {
    const tag = raw.trim();
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  return tags;
}

// True only for a real calendar date written YYYY-MM-DD. A free-text date on
// the phone ("24/09/2026") used to save as-is and drop out of every month view.
export function isValidISODate(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

export function todayISO() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isTripActive(trip, today = todayISO()) {
  if (!trip?.startDate || !trip?.endDate) return false;
  return today >= trip.startDate && today <= trip.endDate;
}

// Picks the trip currently in progress by date range, if any (archived trips
// never count). If two overlap today the one that started last wins - that's
// the one just begun. Trips without both dates set can never be "active".
export function getActiveTrip(trips, today = todayISO()) {
  const active = (trips || []).filter((trip) => !trip.archived && isTripActive(trip, today));
  if (active.length === 0) return null;
  return active.reduce((best, trip) => (trip.startDate > best.startDate ? trip : best));
}

// Most recent trip first (the trip list used to show them in creation order,
// so the newest of a year sat at the bottom). A trip sorts by its start date,
// or by when it was created if it has no dates; ties keep the later-created
// one first. Pure - returns a new array.
export function sortTripsRecentFirst(trips) {
  const key = (t) => t.startDate || t.createdAt?.toDate?.()?.toISOString?.().slice(0, 10) || (typeof t.createdAt === 'string' ? t.createdAt.slice(0, 10) : '');
  return (trips || [])
    .map((trip, index) => ({ trip, index, k: key(trip) }))
    .sort((a, b) => (a.k === b.k ? b.index - a.index : a.k < b.k ? 1 : -1))
    .map((x) => x.trip);
}

// Which trip the Travel tab opens on by itself: only the one in progress
// today. Once a trip's end date passes it is just another trip in the list.
export function pickDefaultTrip(trips, today = todayISO()) {
  return getActiveTrip(trips, today);
}

export function getPreviousMonthKey(monthKey) {
  if (!monthKey) return '';
  const [yearStr, monthStr] = monthKey.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  if (isNaN(year) || isNaN(month)) return '';
  const prevDate = new Date(year, month - 2, 1);
  const pY = prevDate.getFullYear();
  const pM = String(prevDate.getMonth() + 1).padStart(2, '0');
  return `${pY}-${pM}`;
}

export function getLast6MonthsData(entries = [], ledger) {
  const targetLedger = ledger ? normalizeLedger(ledger) : null;
  const filtered = entries.filter((e) => isCountableSpend(e, null, targetLedger));

  const monthTotalsPaise = {};
  for (const entry of filtered) {
    const key = getMonthKey(entry.date);
    if (!key) continue;
    monthTotalsPaise[key] = (monthTotalsPaise[key] || 0) + toPaise(entry.amount || 0);
  }
  const monthTotals = Object.fromEntries(Object.entries(monthTotalsPaise).map(([k, v]) => [k, v / 100]));

  const now = new Date();
  const [latestYear, latestMonth] = [now.getFullYear(), now.getMonth() + 1];
  const last6Keys = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date(latestYear, latestMonth - 1 - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    last6Keys.push(`${yyyy}-${mm}`);
  }

  return last6Keys.map((key) => {
    const total = monthTotals[key] || 0;
    const prevKey = getPreviousMonthKey(key);
    const prevTotal = monthTotals[prevKey] || 0;

    let pctChange = 0;
    if (prevTotal > 0) {
      pctChange = ((total - prevTotal) / prevTotal) * 100;
    } else if (total > 0 && prevTotal === 0) {
      pctChange = 100;
    }

    return {
      month: key,
      label: formatMonthLabel(key),
      total,
      prevTotal,
      pctChange: Math.round(pctChange * 10) / 10,
    };
  });
}

export function getCategoryMoMComparison(entries = [], monthKey, ledger, customCategoriesList = null) {
  const currentData = groupByCategory(entries, monthKey, ledger, customCategoriesList);
  const prevMonthKey = getPreviousMonthKey(monthKey);
  const prevData = groupByCategory(entries, prevMonthKey, ledger, customCategoriesList);

  const prevMap = {};
  for (const item of prevData) {
    prevMap[item.category] = item.amount;
  }
  const currentMap = {};
  for (const item of currentData) {
    currentMap[item.category] = item.amount;
  }
  const allCategories = [...new Set([...currentData.map((i) => i.category), ...prevData.map((i) => i.category)])];

  return allCategories.map((category) => {
    const amount = currentMap[category] || 0;
    const prevAmount = prevMap[category] || 0;
    const diff = (toPaise(amount) - toPaise(prevAmount)) / 100;
    let pctChange = 0;

    if (prevAmount > 0) {
      pctChange = ((amount - prevAmount) / prevAmount) * 100;
    } else if (amount > 0 && prevAmount === 0) {
      pctChange = 100;
    }

    return {
      category,
      amount,
      prevAmount,
      diff,
      pctChange: Math.round(pctChange * 10) / 10,
      isNew: prevAmount === 0 && amount > 0,
    };
  });
}

export function groupByMonth(entries = [], dynamicMembers = DEFAULT_PERSONS) {
  const members = dynamicMembers && dynamicMembers.length > 0 ? dynamicMembers : DEFAULT_PERSONS;
  const groups = {};

  for (const entry of entries) {
    if (!isCountableSpend(entry, null, null)) continue;
    const key = getMonthKey(entry.date);
    if (!key) continue;
    if (!groups[key]) {
      groups[key] = { total: 0 };
      members.forEach((m) => {
        groups[key][m] = 0;
      });
    }

    const payerKey = members.includes(entry.payer) ? entry.payer : null;
    if (!payerKey) continue;
    groups[key][payerKey] = (groups[key][payerKey] || 0) + toPaise(entry.amount || 0);
    groups[key].total += toPaise(entry.amount || 0);
  }

  return Object.entries(groups)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, data]) => ({
      month,
      ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v / 100])),
    }));
}

// Shared by anything that totals up "real spend" (Category Breakdown, the
// per-category drill-down, monthly totals) - a settlement/withdrawal/rollup
// isn't a new expense, it's money already accounted for elsewhere.
export function isCountableSpend(entry, monthKey, targetLedger) {
  if (monthKey && getMonthKey(entry.date) !== monthKey) return false;
  if (targetLedger && normalizeLedger(entry.ledger) !== targetLedger) return false;
  if (entry.splitType === 'settlement') return false;
  // A cash withdrawal isn't a spend category of its own - the money it
  // represents already shows up for real via the purchases it funded.
  if (isWithdrawalEntry(entry)) return false;
  // A trip-rollup entry is a debt transfer into the household ledger, not
  // a real household expense - it shouldn't inflate a spend category.
  if (entry.isTripRollup) return false;
  return true;
}

// The individual entries behind one category's slice of the Category
// Breakdown, biggest first - powers the "click a category" drill-down.
export function getCategoryEntries(entries = [], monthKey, ledger, category) {
  const targetLedger = ledger ? normalizeLedger(ledger) : null;
  return entries
    .filter((e) => e.category === category && isCountableSpend(e, monthKey, targetLedger))
    .sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0));
}

export function groupByCategory(entries = [], monthKey, ledger, customCategoriesList = null) {
  const targetLedger = ledger ? normalizeLedger(ledger) : null;
  const filtered = entries.filter((e) => isCountableSpend(e, monthKey, targetLedger));

  const groups = {};
  // Accumulate in micro-rupees (1e6 per rupee) so whole-paisa bills never drift
  // and fractional guest-split shares (e.g. 2/3) don't round up on every row.
  for (const entry of filtered) {
    if (entry.category) {
      groups[entry.category] = (groups[entry.category] || 0) + Math.round((Number(entry.amount) || 0) * 1e6);
    }
  }

  const categoriesList =
    customCategoriesList && customCategoriesList.length > 0
      ? customCategoriesList
      : targetLedger === 'travel'
        ? DEFAULT_TRAVEL_CATEGORIES
        : DEFAULT_CATEGORIES;

  const allCategoryNames = Array.from(new Set([...categoriesList, ...Object.keys(groups)]));

  return allCategoryNames
    .filter((c) => groups[c])
    .map((category) => ({ category, amount: Math.round(groups[category] / 1e4) / 100 }));
}

// How an entry was paid, as the payment-method chart names it (entries with none are grouped together).
const paymentMethodLabel = (entry) => String(entry.paymentMethod || '').trim() || 'Not specified';

// The entries behind one payment method's slice, biggest first: the same ones its total and count are made of.
export function getPaymentMethodEntries(entries = [], monthKey, ledger, method) {
  const targetLedger = ledger ? normalizeLedger(ledger) : null;
  return entries
    .filter((e) => paymentMethodLabel(e) === method && Number(e.amount || 0) !== 0 && isCountableSpend(e, monthKey, targetLedger))
    .sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0));
}

// Spend split by how it was paid ("Axis Supermoney", "Cash", "UPI · Yash"...), biggest first. Same
// countable-spend basis as the Category Breakdown, so the two totals always agree; an entry with no
// method recorded is grouped as "Not specified".
export function groupByPaymentMethod(entries = [], monthKey, ledger) {
  const targetLedger = ledger ? normalizeLedger(ledger) : null;
  const groups = new Map();
  for (const entry of entries) {
    if (!isCountableSpend(entry, monthKey, targetLedger)) continue;
    const amount = Number(entry.amount || 0);
    if (!amount) continue;
    const method = paymentMethodLabel(entry);
    const group = groups.get(method) || { method, micro: 0, count: 0 };
    group.micro += Math.round(amount * 1e6);
    group.count += 1;
    groups.set(method, group);
  }
  return [...groups.values()]
    .map(({ micro, ...rest }) => ({ ...rest, amount: Math.round(micro / 1e4) / 100 }))
    .sort((a, b) => b.amount - a.amount || a.method.localeCompare(b.method));
}

// A category never appears here unless it has an explicit limit set (the
// default is "no limit", not zero) and spend has actually reached the
// warning threshold - most categories, most months, produce nothing to
// show at all.
export const BUDGET_WARNING_THRESHOLD = 0.8;

// categoryTotals: the output of groupByCategory - [{ category, amount }].
// budgets: { [category]: limitNumber }, from getHouseholdBudgets() or a
// trip's own categoryBudgets field. Every budgeted category gets a status
// row regardless of how close it is to its limit - this is what the
// budget-editing UI shows live progress from (computeBudgetAlerts below
// is just this, filtered down to what's actually worth surfacing as an
// alert). Ranked worst (highest % used) first.
export function computeBudgetStatus(categoryTotals, budgets) {
  const status = [];
  for (const [category, limit] of Object.entries(budgets || {})) {
    const numericLimit = Number(limit);
    if (!numericLimit || numericLimit <= 0) continue;
    const spent = categoryTotals.find((c) => c.category === category)?.amount || 0;
    status.push({ category, spent, limit: numericLimit, pctUsed: spent / numericLimit });
  }
  return status.sort((a, b) => b.pctUsed - a.pctUsed);
}

// Same computeBudgetStatus, but enriched with each category's status from
// the previous period too - "were we also over on this last month, or did
// it just creep up now?" prevCategoryTotals is groupByCategory's output for
// whatever the previous period is (last calendar month for a recurring
// household budget); the limit is assumed to be the same in both periods,
// which holds for household budgets but not for a whole-trip travel budget
// (no "last month" for those, so this isn't meant to be called there).
export function computeBudgetTrend(categoryTotals, prevCategoryTotals, budgets) {
  const prevByCategory = {};
  for (const s of computeBudgetStatus(prevCategoryTotals, budgets)) {
    prevByCategory[s.category] = s;
  }
  return computeBudgetStatus(categoryTotals, budgets).map((s) => ({
    ...s,
    previous: prevByCategory[s.category] || null,
  }));
}

export function computeBudgetAlerts(categoryTotals, budgets) {
  return computeBudgetStatus(categoryTotals, budgets)
    .filter((s) => s.pctUsed >= BUDGET_WARNING_THRESHOLD)
    .map((s) => ({ ...s, status: s.pctUsed >= 1 ? 'over' : 'warning' }));
}

// Where there is no localStorage (the Node tests, or a browser that refuses it),
// values are kept in memory for the session.
const memoryStorage = {};

function getItem(key) {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // fallback
  }
  return memoryStorage[key] || null;
}

function setItem(key, value) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
      return;
    }
  } catch {
    // fallback
  }
  memoryStorage[key] = value;
}

// Per-device, not synced via Firestore like the household's shared settings
// (budgets, PIN, recurring rules) - which theme looks right depends on this
// device's own screen/room lighting, not a household-wide preference the
// same as those. Defaults to 'dark'; public/index.html reads the same key to
// colour the page before the app has loaded, so change the two together.
export const COLOR_SCHEME_KEY = 'household-ledger-color-scheme';

const asColorScheme = (value) => (value === 'light' || value === 'system' ? value : 'dark');

export function getStoredColorScheme() {
  return asColorScheme(getItem(COLOR_SCHEME_KEY));
}

export function setStoredColorScheme(scheme) {
  setItem(COLOR_SCHEME_KEY, asColorScheme(scheme));
}

// Whether a write reached the server in time. Firestore settles a write's promise only once the server has
// answered, so with no connection it waits indefinitely, and a form must not wait with it. A refusal still throws.
export const SAVE_WAIT_MS = 8000;

export function waitForSave(saved, ms = SAVE_WAIT_MS) {
  let timer;
  const gaveUp = new Promise((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  return Promise.race([saved.then(() => true), gaveUp]).finally(() => clearTimeout(timer));
}

// The theme to draw for a choice. 'system' has to be resolved here: NativeWind
// only puts the `dark` class (which the colours hang off) on the page for 'dark'.
export function resolveColorScheme(preference, systemIsDark) {
  const choice = asColorScheme(preference);
  if (choice !== 'system') return choice;
  return systemIsDark ? 'dark' : 'light';
}

function isPinConfigEnabled(config) {
  return Boolean(config?.enabled && (config?.pinHash || config?.legacyPin));
}

// Whether the very first render of a fresh app load should show the lock
// screen, given the last config this device actually confirmed (from
// deviceStore, survives a relaunch) and the live Firestore snapshot (which
// may be the real server answer, a stale offline cache, or a read error).
// Pure and synchronous so every branch can be tested directly, without a
// real Firestore listener or AsyncStorage.
//
// The rule that matters most: fail CLOSED. A snapshot that can't yet prove
// the PIN is off (a cache-only "document missing" read on a cold start
// offline, or a permission/network error) must not be treated as "PIN
// disabled" - that used to be exactly how opening the app offline skipped
// the lock outright, and it never locked again once the real config finally
// arrived, because only the FIRST snapshot was ever consulted.
// `trustworthy: false` tells the caller not to overwrite deviceStore's
// last-known record with this guess.
export function decideInitialLock({ lastKnown, snapshot }) {
  if (snapshot?.error || (snapshot?.fromCache && !snapshot?.exists)) {
    const wasEnabled = isPinConfigEnabled(lastKnown);
    return { locked: wasEnabled, config: wasEnabled ? lastKnown : null, trustworthy: false };
  }
  const config = { enabled: Boolean(snapshot?.enabled), pinHash: snapshot?.pinHash || null, legacyPin: snapshot?.legacyPin || null };
  const isEnabled = isPinConfigEnabled(config);
  return { locked: isEnabled, config: isEnabled ? config : null, trustworthy: true };
}

// Whether returning to the page after it was hidden for `hiddenForMs` should
// re-lock an already-unlocked session.
export function shouldRelockAfterBackground({ lastKnown, hiddenForMs }) {
  if (!isPinConfigEnabled(lastKnown)) return false;
  return hiddenForMs >= 5 * 60 * 1000;
}

export const HOUSEHOLD_BUDGETS_KEY = 'splitkhata_household_budgets';

// A category with no entry here has no limit - the default, and the only
// state every pre-existing category starts in. Household budgets are a
// single recurring monthly cap per category (not a specific month's
// figure), checked against whatever the current month's spend happens to
// be - so setting "Groceries: 10000" applies every month, not just once.
export function getHouseholdBudgets() {
  const raw = getItem(HOUSEHOLD_BUDGETS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function setHouseholdBudgets(budgets) {
  setItem(HOUSEHOLD_BUDGETS_KEY, JSON.stringify(budgets || {}));
}

export const RECURRING_RULES_KEY = 'splitkhata_recurring_rules';

// A recurring rule describes a bill that repeats every month indefinitely
// (rent, subscriptions, utilities) - distinct from "split across multiple
// months" on a single entry (AddEntryForm), which spreads one known lump
// sum across a fixed number of future months and then stops. Shape: { id,
// category, amount, payer, splitType, owedBy, note, dayOfMonth, active,
// lastGeneratedMonth }. Household-only - a trip is a bounded window, not an
// indefinite recurrence.
export function getRecurringRules() {
  const raw = getItem(RECURRING_RULES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setRecurringRules(rules) {
  setItem(RECURRING_RULES_KEY, JSON.stringify(rules || []));
}

function nextMonthKey(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  const d = new Date(year, month, 1); // month is 1-indexed, so this lands on the 1st of next month
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// 'YYYY-MM' moved by `delta` months (negative goes back), across year ends.
export function shiftMonthKey(monthKey, delta) {
  const [year, month] = monthKey.split('-').map(Number);
  const index = year * 12 + (month - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

// A generated entry's document id is fixed by its rule and month, so two
// devices (or a retry after a failed save) can never create the same month's
// entry twice - the second write finds it already there.
export function recurringEntryId(ruleId, monthKey) {
  return `recurring_${ruleId}_${monthKey}`;
}

// Clamps the day to however many days the target month actually has (e.g.
// day 31 in February becomes the 28th/29th) - same idea as
// addMonthsToDateISO's day clamping above.
export function buildRecurringEntryDate(monthKey, dayOfMonth) {
  const [year, month] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const day = Math.min(Math.max(1, Math.round(dayOfMonth) || 1), daysInMonth);
  return `${monthKey}-${String(day).padStart(2, '0')}`;
}

// How many months a single dormant rule can backfill in one go - if the app
// hasn't been opened in longer than this, only the newest months (always
// including the current one) are created; older gaps are skipped rather than
// dumping a year of back-dated entries into the ledger at once. Read as a
// period count for quarterly/yearly rules too (so a long-dormant yearly rule
// catches up at most 6 years, not an unbounded backlog) - the calendar-month
// lookback below already keeps this conservative in practice for those.
const RECURRING_MAX_BACKFILL_MONTHS = 6;

// How many months apart two firings are, for a rule's frequency.
function recurringStepMonths(frequency) {
  return frequency === 'yearly' ? 12 : frequency === 'quarterly' ? 3 : 1;
}

// Difference in whole months between two 'YYYY-MM' keys (b - a).
function monthsBetweenKeys(a, b) {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return (by - ay) * 12 + (bm - am);
}

// Pure planning step for recurring-expense generation: given the saved
// rules and "what month is it now," works out which (rule, month) pairs
// still need an entry, without touching Firestore/localStorage itself - the
// caller does the actual writes, then persists updatedRules. A rule with no
// lastGeneratedMonth yet only generates for the current month; it doesn't
// backfill to before the rule existed. A paused rule (active: false) is
// skipped entirely, same as before. A quarterly/yearly rule only fires on
// months that land on its cadence relative to when it was created (so it
// stays on a fixed quarter/year cycle instead of drifting); an endDate
// stops any further generation past that month, but never touches entries
// already created.
export function computeRecurringEntriesToGenerate(rules, currentMonthKey) {
  const toCreate = [];
  let anyChanged = false;

  const updatedRules = (rules || []).map((rule) => {
    if (!rule?.active) return rule;
    const step = recurringStepMonths(rule.frequency);
    const anchorMonth = (rule.createdAt || currentMonthKey).slice(0, 7);
    const endMonthKey = rule.endDate ? rule.endDate.slice(0, 7) : null;
    // Start no earlier than MAX-1 months back, so a long gap fills the newest
    // months - it used to fill the oldest six and never reach this month.
    const earliest = shiftMonthKey(currentMonthKey, -(RECURRING_MAX_BACKFILL_MONTHS - 1));
    const afterLast = rule.lastGeneratedMonth ? nextMonthKey(rule.lastGeneratedMonth) : currentMonthKey;
    let cursor = afterLast > earliest ? afterLast : earliest;
    // Snap forward to the next month actually on this rule's cadence -
    // monthly (step 1) never needs to move.
    while (monthsBetweenKeys(anchorMonth, cursor) % step !== 0) cursor = nextMonthKey(cursor);
    const months = [];
    while (cursor <= currentMonthKey && (!endMonthKey || cursor <= endMonthKey) && months.length < RECURRING_MAX_BACKFILL_MONTHS) {
      months.push(cursor);
      for (let i = 0; i < step; i += 1) cursor = nextMonthKey(cursor);
    }
    if (months.length === 0) return rule;

    for (const monthKey of months) {
      toCreate.push({
        id: recurringEntryId(rule.id, monthKey),
        amount: Number(rule.amount) || 0,
        payer: rule.payer,
        category: rule.category,
        split: rule.splitType !== 'personal',
        splitType: rule.splitType,
        owedBy: rule.splitType === 'owed' ? rule.owedBy : null,
        splitAmong: null,
        splitShares: rule.splitType === 'custom' ? rule.splitShares || null : null,
        note: rule.note || '',
        date: buildRecurringEntryDate(monthKey, rule.dayOfMonth),
        ledger: 'household',
        tripId: null,
        paymentMethod: rule.paymentMethod || null,
        paymentInstrumentId: rule.paymentInstrumentId || null,
        paymentType: rule.paymentType || null,
        localAmount: null,
        rewardPoints: null,
        isRecurring: true,
        recurringRuleId: rule.id,
      });
    }
    anyChanged = true;
    return { ...rule, lastGeneratedMonth: months[months.length - 1] };
  });

  return { toCreate, updatedRules: anyChanged ? updatedRules : null };
}

// "Can we afford this?" is the actual question a household budget exists
// to answer, and the app has never been able to answer it, despite already
// storing everything needed: which recurring charges haven't been created
// yet this month, and how each budgeted category's spend-so-far projects to
// month-end at its current pace. A rule's entry is generated for the whole
// month as soon as the app is opened (see computeRecurringEntriesToGenerate)
// - eagerly, not on its actual dayOfMonth - so "hasn't hit yet" can't be
// read off dayOfMonth vs. today (a rule due on the 28th already has its
// entry sitting in `entries`, dated the 28th, the moment the app loads
// this month; checking dayOfMonth against today would double-count it on
// top of the projected burn rate below). `lastGeneratedMonth` is the
// correct signal: a rule not yet generated for the current month is a real
// future commitment; one that has been is already reflected in `entries`.
//
// A recurring-rule-generated entry, or any entry dated later this month
// than today (a bill entered ahead of time), is a known, fixed commitment
// already sitting in `entries` - not a steady daily spend. Naively
// projecting a category's whole spend-to-date at the days-elapsed rate
// multiplied a lump sum like rent (posted in full on day 1 or 2) into many
// months' worth by month-end - a ₹30k rent line read as "on pace for
// ₹4.5L". These committed amounts are carried into the projection as-is;
// only the remaining, genuinely variable spend is scaled by
// daysElapsed/totalDays.
export function computeMonthForecast(entries, recurringRules, budgets, today, overallBudget = null) {
  const monthKey = getMonthKey(today);
  const [y, m] = monthKey.split('-').map(Number);
  const totalDays = daysInMonth(y, m);
  const daysElapsed = Math.min(Number(today.slice(8, 10)), totalDays);
  const daysRemaining = Math.max(totalDays - daysElapsed, 0);

  const remainingCommitted = (recurringRules || [])
    .filter((r) => {
      if (!r?.active) return false;
      if (r.lastGeneratedMonth && r.lastGeneratedMonth >= monthKey) return false;
      if (r.endDate && r.endDate.slice(0, 7) < monthKey) return false;
      const step = recurringStepMonths(r.frequency);
      if (step > 1) {
        const anchorMonth = (r.createdAt || monthKey).slice(0, 7);
        if (monthsBetweenKeys(anchorMonth, monthKey) % step !== 0) return false;
      }
      return true;
    })
    .reduce((sum, r) => sum + toPaise(r.amount || 0), 0) / 100;

  const isKnownCommitment = (e) => Boolean(e.isRecurring) || (e.date && e.date > today);
  const project = (spent, committed) => {
    const variableSpent = spent - committed;
    const projectedVariable = daysElapsed > 0 ? (variableSpent / daysElapsed) * totalDays : variableSpent;
    return committed + Math.max(projectedVariable, 0);
  };

  const categoryTotals = groupByCategory(entries, monthKey, 'household');
  const committedCategoryTotals = groupByCategory((entries || []).filter(isKnownCommitment), monthKey, 'household');
  const categories = computeBudgetStatus(categoryTotals, budgets).map((s) => {
    const committed = committedCategoryTotals.find((c) => c.category === s.category)?.amount || 0;
    const projectedSpent = project(s.spent, committed);
    return { ...s, projectedSpent, projectedPctUsed: s.limit ? projectedSpent / s.limit : 0 };
  });

  let overall = null;
  const numericOverallBudget = Number(overallBudget);
  if (numericOverallBudget > 0) {
    const spent = categoryTotals.reduce((sum, c) => sum + c.amount, 0);
    const committed = committedCategoryTotals.reduce((sum, c) => sum + c.amount, 0);
    const projectedSpent = project(spent, committed);
    overall = { spent, limit: numericOverallBudget, projectedSpent, projectedPctUsed: projectedSpent / numericOverallBudget };
  }

  return { monthKey, daysElapsed, daysRemaining, totalDays, remainingCommitted, categories, overall };
}

export const PAYMENT_REMINDER_CONFIG_KEY = 'splitkhata_payment_reminder_config';

export const DEFAULT_PAYMENT_REMINDER_THRESHOLD = 2000;

export function getPaymentReminderConfig() {
  const raw = getItem(PAYMENT_REMINDER_CONFIG_KEY);
  if (!raw) return { enabled: true, amountThreshold: DEFAULT_PAYMENT_REMINDER_THRESHOLD };
  try {
    const parsed = JSON.parse(raw);
    const amountThreshold = Number(parsed.amountThreshold);
    return {
      enabled: parsed.enabled !== false,
      amountThreshold: Number.isFinite(amountThreshold) && amountThreshold > 0
        ? amountThreshold
        : DEFAULT_PAYMENT_REMINDER_THRESHOLD,
    };
  } catch {
    return { enabled: true, amountThreshold: DEFAULT_PAYMENT_REMINDER_THRESHOLD };
  }
}

export function setPaymentReminderConfig(config) {
  setItem(PAYMENT_REMINDER_CONFIG_KEY, JSON.stringify(config || {}));
}

// A proxy for "how long has this balance been sitting unsettled" without
// tracking per-expense settled state: the most recent settlement's date, or
// (if the two of you have never settled up) the very first expense's date.
// Not perfectly precise if new debt keeps piling on top of old, but close
// enough for a nudge, not an audit.
// The member a signed-in Google user is, by the first word of their display
// name ("Yash Kothari" -> "Yash"), case-insensitive; null when nothing
// matches. The full display name never matched a member, so the payer always
// defaulted to the first member - even for Kruti.
export function memberForUser(user, members) {
  const first = String(user?.displayName || '').trim().split(/\s+/)[0];
  if (!first) return null;
  return (members || []).find((m) => m.toLowerCase() === first.toLowerCase()) || null;
}

export function getUnsettledSinceDate(entries, ledger) {
  const scoped = (entries || []).filter((e) => normalizeLedger(e.ledger) === normalizeLedger(ledger));
  // A reward-points transfer (amount 0, points set) isn't a rupee settle-up -
  // it used to make "unsettled for 90 days" drop to 0.
  const settlementDates = scoped
    .filter((e) => e.splitType === 'settlement' && e.date && !(Number(e.amount || 0) === 0 && Number(e.rewardPoints || 0) !== 0))
    .map((e) => e.date)
    .sort();
  if (settlementDates.length) return settlementDates[settlementDates.length - 1];
  const allDates = scoped.filter((e) => e.date).map((e) => e.date).sort();
  return allDates.length ? allDates[0] : null;
}

// Null when there's nothing worth nudging about: balance is settled, the
// reminder is turned off, or the amount owed hasn't crossed config.amountThreshold
// yet. daysSince is still attached (via getUnsettledSinceDate) purely as
// display context - "how long has this been sitting" - it no longer gates
// whether the reminder fires at all.
export function computePaymentReminder(entries, ledger, members, config, today = todayISO()) {
  if (!config?.enabled) return null;
  const balance = computeBalance(entries, ledger, members);
  if (balance.status !== 'owes' || balance.amount <= 0) return null;
  if (balance.amount < (config.amountThreshold || DEFAULT_PAYMENT_REMINDER_THRESHOLD)) return null;
  const sinceDate = getUnsettledSinceDate(entries, ledger);
  const daysSince = sinceDate ? Math.floor((new Date(today).getTime() - new Date(sinceDate).getTime()) / 86400000) : null;
  return { ...balance, daysSince, sinceDate };
}

// Constrains the AI's receipt read to only ever name a real category (never
// invent one that doesn't exist in the household list) and a plausible
// amount/date - same "app trusts nothing it can't validate" approach as
// buildAskQuestionSchema.
export function buildReceiptExtractionSchema(categories) {
  return {
    type: 'object',
    properties: {
      amount: {
        type: 'number',
        description: 'The total amount actually charged on the receipt - just the number, no currency symbol.',
      },
      date: {
        type: 'string',
        description: 'The purchase date in YYYY-MM-DD format. If not visible, use the fallback date given in the prompt.',
      },
      category: { type: 'string', enum: categories.length ? categories : ['Other'] },
      note: {
        type: 'string',
        description: 'A short 3-6 word description of what was bought, e.g. "Grocery run" or "Dinner at Cafe X".',
      },
    },
    required: ['amount', 'date', 'category', 'note'],
  };
}

export function buildReceiptExtractionPrompt(categories, todayFallback) {
  return `You are reading a photo of a shopping or restaurant receipt for a household expense-splitting app.
Extract the total amount, purchase date, the best-matching category, and a short note describing the purchase.

Available categories (pick the single best match, never invent a new one): ${categories.join(', ')}
If the receipt's date is unreadable or missing, use ${todayFallback} instead.
If the receipt shows multiple totals (subtotal, tax, tip, grand total), use the final grand total actually charged.`;
}

// ============================================================================
// Credit card transaction audit + reward points
//
// Every strategy below was cross-checked against each bank's current terms
// (not just reverse-engineered from a spreadsheet formula) as of Aug 2026 -
// see the design doc for sources. Two structural decisions apply across all
// of them:
//
// 1. A card's reward for a period is computed over the WHOLE set of
//    transactions in that billing cycle, never per-transaction-then-summed.
//    Caps (SBI's ₹2,000/channel, Diners' 75,000/cycle, HSBC's ₹1,200/statement,
//    Premier's ₹1L/category) are enforced against a running cycle total, not
//    against each transaction in isolation - capping each transaction at
//    the same number (like the old sheets did) lets a second qualifying
//    transaction blow past the real monthly/cycle limit.
// 2. HSBC's tiered cashback (Live+ and Premier) is calculated on the
//    aggregate eligible spend for the whole cycle, then rounded once - not
//    rounded per transaction and summed. HSBC's own cashback terms describe
//    it as "based on total eligible purchases posted... by the last day of
//    each calendar month," which avoids the per-transaction rounding loss a
//    naive sum-of-ROUND(x) would produce. Per-transaction figures shown in
//    the UI for this strategy are therefore an *estimate*, not the
//    authoritative number - the cycle total is authoritative.
// ============================================================================

export const CARD_REWARD_STRATEGIES = [
  { key: 'hdfc_diners_slab_milestone', label: 'HDFC Diners Club Black Metal', unit: 'points' },
  { key: 'sbi_two_channel_cashback', label: 'SBI Cashback', unit: 'inr' },
  { key: 'hsbc_tiered_cashback_aggregate', label: 'HSBC Live+', unit: 'inr' },
  { key: 'axis_supermoney_dual_pool', label: 'Axis Supermoney', unit: 'inr' },
  { key: 'hsbc_premier_flat_capped', label: 'HSBC Premier', unit: 'points' },
  // No reward maths at all - just the statement amount each cycle, counted toward the annual milestone.
  { key: 'annual_milestone_only', label: 'Annual Milestone Only (enter statement amounts)', unit: 'inr' },
];

export function isStatementOnlyCard(card) {
  return card?.rewardStrategy === 'annual_milestone_only';
}

// Sensible starting params for each strategy, straight from the verified
// terms - a new card of that strategy starts here and can be tuned per-card
// (issuers do revise these; SBI's own terms changed as recently as April
// 2026, which is exactly why these live as editable data, not hardcoded
// constants inside the formulas).
export const CARD_STRATEGY_DEFAULTS = {
  hdfc_diners_slab_milestone: {
    pointsPerUnit: 5,
    unitAmount: 150,
    categories: [
      { key: 'regular', label: 'Regular', multiplier: 1, capAmount: null, capPeriod: null },
      { key: 'weekend_dining', label: 'Weekend Dining', multiplier: 2, capAmount: 1000, capPeriod: 'day' },
      // capScope: a 'month' cap is by calendar month by default (HDFC's own
      // terms say "per month," not "per statement") - 'statement_cycle' resets
      // the cap with each new statement instead, for a card whose bank really
      // does mean the latter. Two purchases either side of a mid-month
      // statement date used to get 2,000 points apiece on a "2,000/month"
      // grocery cap, because the cap was reset by the cycle instead of the month.
      // capBasis: 'accelerated' - HDFC's 10,000/month SmartBuy limit counts only the
      // accelerated points (the 9X above the 1X base), not the whole 10X. The base
      // points are always earned and never use up any of the cap.
      { key: 'smartbuy_hotel', label: 'Smartbuy Booking', multiplier: 10, capAmount: 10000, capPeriod: 'month', capScope: 'calendar_month', capBasis: 'accelerated' },
      // creditOn: this category's points for a whole calendar month land together on the 1st of the next month, not with the statement.
      { key: 'grocery', label: 'Grocery', multiplier: 1, capAmount: 2000, capPeriod: 'month', capScope: 'calendar_month', creditOn: 'first_of_next_month' },
      { key: 'utility', label: 'Utility', multiplier: 1, capAmount: 2000, capPeriod: 'month', capScope: 'calendar_month' },
      // Since 1 July 2025 HDFC caps insurance points at 5,000 a month (it used to be a per-day cap).
      { key: 'insurance', label: 'Insurance', multiplier: 1, capAmount: 5000, capPeriod: 'month', capScope: 'calendar_month' },
      { key: 'excluded', label: 'Excluded (Fuel / EMI / Rent / Govt / Cash Advance / Card Fee / Wallet)', multiplier: 0, capAmount: null, capPeriod: null },
    ],
    cycleCap: 75000,
    quarterlyMilestoneTarget: 400000,
    quarterlyMilestoneBonus: 10000,
    annualMilestoneTarget: 800000,
    annualMilestoneLabel: 'Annual fee waived',
  },
  sbi_two_channel_cashback: {
    onlineRate: 5,
    offlineRate: 1,
    onlineCycleCap: 2000,
    offlineCycleCap: 2000,
    minTransaction: 100,
    annualMilestoneTarget: 200000,
    annualMilestoneLabel: 'Annual fee waived',
  },
  hsbc_tiered_cashback_aggregate: {
    bonusRate: 10,
    // The ₹1,200 bonus cap is per statement, not per calendar month (the field is
    // still called bonusMonthlyCap - it is a stored key, renaming it would orphan saved rule sets).
    bonusMonthlyCap: 1200,
    bonusCapScope: 'statement_cycle',
    baseRate: 1.5,
    annualMilestoneTarget: 200000,
    annualMilestoneLabel: 'Annual fee waived',
  },
  axis_supermoney_dual_pool: {
    baseRate: 1,
    bonusRate: 3,
    minTransaction: 100,
    bonusFloor: 100,
    annualMilestoneTarget: null,
    annualMilestoneLabel: '',
  },
  annual_milestone_only: {
    annualMilestoneTarget: 800000,
    annualMilestoneLabel: 'Annual fee waived',
  },
  hsbc_premier_flat_capped: {
    baseRate: 3,
    categoryMonthlyCap: 100000,
    categoryCapScope: 'calendar_month',
    travelBonusMonthlyCap: 18000,
    travelBonusCapScope: 'calendar_month',
    annualMilestoneTarget: null,
    annualMilestoneLabel: '',
  },
};

// When each card's reward actually lands in the account, relative to the
// statement date (the day a billing cycle closes): "statement" + offset, or
// a fixed day of the month after the statement ("day_of_next_month"). Not
// editable params - these are fixed by each bank's terms, and a numeric-only
// params form has no place for a basis string.
export const CARD_CREDIT_TIMING = {
  hdfc_diners_slab_milestone: { basis: 'statement', offsetDays: 0 },
  sbi_two_channel_cashback: { basis: 'statement', offsetDays: 0 },
  // HSBC Live+ cashback posts on the 2nd day after the statement is generated. Measured from
  // the cycle's end, which is the statement date while the card's billing day equals its
  // statement date (Live+ is kept on billing day 10: nothing yet shows whether purchases on
  // the 10th belong to that statement). If it moves to 11 (cycle starts the day after the
  // statement), this becomes end + 1.
  hsbc_tiered_cashback_aggregate: { basis: 'statement', offsetDays: 2 },
  // Axis (cashback T&C): what a cycle earns is credited in the NEXT cycle, 3 days
  // before that cycle's statement date ("statement date 15 Feb, cycle 16 Jan-15 Feb,
  // credited 12 March"). A cycle's end here is the day after the statement date
  // (cycles run start-day to start-day), so that is the next cycle's end minus 4.
  axis_supermoney_dual_pool: { basis: 'next_statement', offsetDays: -4 },
  hsbc_premier_flat_capped: { basis: 'statement', offsetDays: 0 },
  annual_milestone_only: { basis: 'statement', offsetDays: 0 },
};

function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

// The billing cycle a given transaction date falls into, for a card whose
// statement generates on `billingCycleDay` of each month - clamped to
// however many days that month actually has (e.g. day 31 on a card with a
// 31st cycle day becomes the 28th/29th in February). A transaction dated
// exactly on the cycle day belongs to the cycle that's just starting, not
// the one that just closed - the statement for the closing cycle has
// already been cut by the time that day's spend happens.
export function getCardCycleForDate(dateStr, billingCycleDay) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const thisMonthDay = Math.min(billingCycleDay, daysInMonth(y, m));
  let endY = y;
  let endM = m;
  if (d >= thisMonthDay) {
    endM += 1;
    if (endM > 12) {
      endM = 1;
      endY += 1;
    }
  }
  const endDay = Math.min(billingCycleDay, daysInMonth(endY, endM));
  const cycleEnd = `${endY}-${pad2(endM)}-${pad2(endDay)}`;

  let startY = endY;
  let startM = endM - 1;
  if (startM < 1) {
    startM = 12;
    startY -= 1;
  }
  const startDay = Math.min(billingCycleDay, daysInMonth(startY, startM));
  const cycleStart = `${startY}-${pad2(startM)}-${pad2(startDay)}`;

  return { cycleStart, cycleEnd, cycleKey: cycleStart };
}

// All transactions for one card that fall in [cycleStart, cycleEnd).
export function getTransactionsInCycle(transactions, cardId, cycleStart, cycleEnd) {
  return transactions.filter((t) => t.cardId === cardId && t.date >= cycleStart && t.date < cycleEnd);
}

// Enumerates a card's billing cycles going backward from today - used to
// build the billing-cycle history list and to find which closed cycles
// still need confirming, without the user ever having to pick a month by
// hand. `count` includes the currently-open cycle.
export function listRecentCardCycles(billingCycleDay, today, count = 12) {
  const cycles = [];
  let cursor = today;
  for (let i = 0; i < count; i++) {
    const { cycleStart, cycleEnd, cycleKey } = getCardCycleForDate(cursor, billingCycleDay);
    cycles.push({ cycleStart, cycleEnd, cycleKey, isOpen: today < cycleEnd && today >= cycleStart });
    // Step into the previous cycle by asking for the cycle of the day right
    // before this one's start.
    const [y, m, d] = cycleStart.split('-').map(Number);
    const prev = new Date(y, m - 1, d - 1);
    cursor = `${prev.getFullYear()}-${pad2(prev.getMonth() + 1)}-${pad2(prev.getDate())}`;
  }
  return cycles;
}

// A card's transactions grouped by the statement they fall in, newest first.
// The current cycle is always there, even when nothing has been spent in it yet.
// status: 'open' (this cycle, not billed yet), 'upcoming' (a post-dated cycle) or
// 'closed' (a statement that has been generated). Within a group the input order
// is kept. Pure.
export function groupTransactionsByCycle(transactions, billingCycleDay, today) {
  const groups = new Map();
  const groupFor = (date) => {
    const { cycleStart, cycleEnd } = getCardCycleForDate(date, billingCycleDay);
    if (!groups.has(cycleStart)) groups.set(cycleStart, { cycleStart, cycleEnd, txns: [] });
    return groups.get(cycleStart);
  };
  groupFor(today);
  for (const t of transactions || []) {
    if (t.date) groupFor(t.date).txns.push(t);
  }
  return [...groups.values()]
    .sort((a, b) => b.cycleStart.localeCompare(a.cycleStart))
    .map((g) => ({ ...g, status: g.cycleStart > today ? 'upcoming' : g.cycleEnd > today ? 'open' : 'closed' }));
}

// Whole days from ISO date `a` to ISO date `b` (positive when b is later).
function daysBetweenISO(a, b) {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
}

// A cycle's (or year's) end in this app is the day the NEXT one starts, so it is exclusive:
// the cycle 16 Sep - 16 Oct holds purchases through 15 Oct. This is the last day it holds -
// what to show as the end ("16 Sept - 15 Oct", "Closed 15 Oct"), and for a card whose billing
// day follows its statement date, the statement date itself.
export function cycleLastDay(cycleEnd) {
  return addDaysISO(cycleEnd, -1);
}

// Adds `days` calendar days to an ISO date string.
export function addDaysToDateISO(dateStr, days) {
  return addDaysISO(dateStr, days);
}

function dueDateOffsetOf(card) {
  const raw = card?.dueDateOffsetDays;
  if (raw == null || raw === '') return 20;
  const offset = Number(raw);
  return Number.isFinite(offset) ? offset : 20;
}

// A card's most recently CLOSED billing cycle - the one whose statement has
// already been cut and is either due or coming due - plus its due date
// (statement close + dueDateOffsetDays). Distinct from the currently-open
// cycle (listRecentCardCycles' first result), whose statement hasn't been
// generated yet. Returns null for a brand-new card with no cycle history.
export function getCardDueCycle(card, today = todayISO()) {
  const [, lastClosed] = listRecentCardCycles(card?.billingCycleDay ?? 1, today, 2);
  if (!lastClosed) return null;
  const dueDate = addDaysToDateISO(lastClosed.cycleEnd, dueDateOffsetOf(card));
  return { ...lastClosed, dueDate };
}

// Which cards have an unpaid bill due within `daysAhead` days (or already
// overdue) - the "dueDateOffsetDays is stored but unused" gap. Skips a
// cycle with nothing owed, and any cycle already marked paid via
// saveCardBillingCycle's `paidAt` (see CardBillingHistory's BillingCycleRow).
// Sorted soonest-due first, like a "what needs attention now" list.
export function computeCardDueReminders(cards, cardTransactions, cardBillingCycles, today = todayISO(), daysAhead = DUE_NOTICE_DAYS) {
  const reminders = [];
  for (const card of cards || []) {
    // A statement-only card has no cycle to look at: each statement you typed
    // in is a bill, due its statement date + the due-date offset, until marked paid.
    if (isStatementOnlyCard(card)) {
      const offset = dueDateOffsetOf(card);
      for (const t of cardTransactions || []) {
        if (t.cardId !== card.id || t.paidAt || !(Number(t.amount) > 0)) continue;
        const dueDate = addDaysToDateISO(t.date, offset);
        const daysUntilDue = daysBetweenISO(today, dueDate);
        if (daysUntilDue > daysAhead) continue;
        reminders.push({
          cardId: card.id,
          cardName: card.name,
          txnId: t.id,
          dueDate,
          amountDue: Number(t.amount),
          daysUntilDue,
          overdue: daysUntilDue < 0,
        });
      }
      continue;
    }
    const dueCycle = getCardDueCycle(card, today);
    if (!dueCycle) continue;
    const daysUntilDue = daysBetweenISO(today, dueCycle.dueDate);
    if (daysUntilDue > daysAhead) continue;
    const cardTxns = (cardTransactions || []).filter((t) => t.cardId === card.id);
    const ledger = computeCardRewardLedger(card, cardTxns, today, cardBillingCycles);
    const amountDue = ledger.cycleBills[dueCycle.cycleStart]?.statement ?? 0;
    if (amountDue <= 0) continue;
    const cycleRecord = findCycleRecord(cardBillingCycles, card.id, dueCycle.cycleStart);
    if (cycleRecord?.paidAt) continue;
    if (cycleRecord?.billConfirmedAt != null && cycleRecord.actualBillAmount != null && Number(cycleRecord.actualBillAmount) <= 0) continue;
    reminders.push({
      cardId: card.id,
      cardName: card.name,
      cycleStart: dueCycle.cycleStart,
      cycleEnd: dueCycle.cycleEnd,
      dueDate: dueCycle.dueDate,
      amountDue,
      daysUntilDue,
      overdue: daysUntilDue < 0,
    });
  }
  return reminders.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

// What each person owes the card companies right now, across all their cards.
// For a card that tracks every purchase:
//  - `next`: the estimate for the statement still building up (this cycle's
//    transactions so far), with the date it closes;
//  - `billed`: the last statement that has already closed and isn't marked paid
//    (see CardBillingHistory), with its due date.
// A statement-only card (you type in each statement's amount) has no statement
// "building up" - every amount you entered IS a bill already received. So it
// gets no `next`; each of its statements is unpaid until marked paid
// (`paidAt` on that card transaction), listed individually with a due date of
// statement date + the card's due-date offset.
// Grouped by the card's owner ("Shared" when it has none). Uses the same
// per-cycle statement figure as the billing history (so a bank that rounds
// statements to the rupee shows that rounded figure). Pure.
export function computeCardBillSummary(cards, cardTransactions, cardBillingCycles, today = todayISO()) {
  const people = new Map();
  const round2 = (n) => Math.round(n * 100) / 100;
  for (const card of cards || []) {
    const cardTxns = (cardTransactions || []).filter((t) => t.cardId === card.id);
    let entry = null;

    if (isStatementOnlyCard(card)) {
      const offset = dueDateOffsetOf(card);
      const statements = cardTxns
        .filter((t) => !t.paidAt && Number(t.amount) > 0)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((t) => {
          const dueDate = addDaysToDateISO(t.date, offset);
          const daysUntilDue = daysBetweenISO(today, dueDate);
          return { txnId: t.id, date: t.date, amount: Number(t.amount), dueDate, daysUntilDue, overdue: daysUntilDue < 0 };
        });
      if (statements.length === 0) continue;
      const first = statements[0];
      entry = {
        cardId: card.id,
        name: card.name,
        statementOnly: true,
        next: null,
        statements,
        billed: {
          amount: round2(statements.reduce((t, st) => t + st.amount, 0)),
          dueDate: first.dueDate,
          daysUntilDue: first.daysUntilDue,
          overdue: statements.some((st) => st.overdue),
        },
      };
    } else {
      const ledger = computeCardRewardLedger(card, cardTxns, today, cardBillingCycles);
      const open = getCardCycleForDate(today, card.billingCycleDay ?? 1);
      // A cycle holding only last statement's cashback credit is a credit balance, not a bill.
      const nextAmount = Math.max(0, ledger.cycleBills[open.cycleStart]?.statement ?? 0);

      let billed = null;
      const dueCycle = getCardDueCycle(card, today);
      if (dueCycle) {
        const amount = ledger.cycleBills[dueCycle.cycleStart]?.statement ?? 0;
        const record = findCycleRecord(cardBillingCycles, card.id, dueCycle.cycleStart);
        // A statement the bank printed as a credit (a refund landed after it was generated) has nothing to pay.
        const confirmedCredit = record?.billConfirmedAt != null && record.actualBillAmount != null && Number(record.actualBillAmount) <= 0;
        if (amount > 0 && !record?.paidAt && !confirmedCredit) {
          const daysUntilDue = daysBetweenISO(today, dueCycle.dueDate);
          billed = { amount, dueDate: dueCycle.dueDate, daysUntilDue, overdue: daysUntilDue < 0 };
        }
      }
      if (!(nextAmount > 0) && !billed) continue;
      entry = { cardId: card.id, name: card.name, statementOnly: false, next: { amount: nextAmount, closesOn: open.cycleEnd }, statements: null, billed };
    }

    const owner = (card.owner || '').trim() || 'Shared';
    if (!people.has(owner)) people.set(owner, { owner, nextTotal: 0, billedTotal: 0, hasNext: false, cards: [] });
    const person = people.get(owner);
    if (entry.next) {
      person.nextTotal = round2(person.nextTotal + entry.next.amount);
      person.hasNext = true;
    }
    person.billedTotal = round2(person.billedTotal + (entry.billed?.amount || 0));
    person.cards.push(entry);
  }
  const list = [...people.values()].sort((a, b) => a.owner.localeCompare(b.owner));
  return {
    people: list,
    nextTotal: round2(list.reduce((t, p) => t + p.nextTotal, 0)),
    billedTotal: round2(list.reduce((t, p) => t + p.billedTotal, 0)),
  };
}

// The ledger's rewards as the bank actually credited them: every statement
// whose actual credit you've entered (in the Cashback/Points Credited list or
// the billing history - same `actualRewardCredited` field) uses that figure
// instead of the calculated one. The bank's number is for the WHOLE statement,
// so for a card with separately-dated parts (Diners' monthly grocery points) it's
// applied to the statement-date part after taking those off. Everything else
// (grocery months, milestone bonuses) is the calculated amount. Pure.
// Returns each credit with its date, calculated and effective amount, and the
// totals the Cards screen shows: what's in the account, what's still to come,
// and everything earned.
export function applyConfirmedRewards(card, ledger, cardBillingCycles, today = todayISO()) {
  const round2 = (n) => Math.round(n * 100) / 100;
  const recordFor = (cycleStart) =>
    findCycleRecord(cardBillingCycles, card?.id, cycleStart);
  const credits = (ledger?.lumps || [])
    .map((lump) => {
      let amount = lump.amount;
      let confirmed = false;
      if (lump.kind === 'statement') {
        const record = recordFor(lump.cycleStart);
        if (record?.pointsConfirmedAt != null && record.actualRewardCredited != null) {
          amount = round2(Number(record.actualRewardCredited) - (lump.separate || 0));
          confirmed = true;
        }
      }
      return {
        ...lump,
        expected: lump.amount,
        amount,
        confirmed,
        edited: confirmed && Math.abs(amount - lump.amount) > 0.005,
        credited: lump.date <= today,
      };
    })
    .filter((c) => c.expected !== 0 || c.amount !== 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const creditedTotal = round2(credits.filter((c) => c.credited).reduce((t, c) => t + c.amount, 0));
  const pendingByDate = {};
  for (const c of credits) if (!c.credited && c.amount !== 0) pendingByDate[c.date] = round2((pendingByDate[c.date] || 0) + c.amount);
  const pending = Object.entries(pendingByDate).map(([date, amount]) => ({ date, amount })).sort((a, b) => a.date.localeCompare(b.date));
  return { credits, credited: creditedTotal, pending, earned: round2(credits.reduce((t, c) => t + c.amount, 0)) };
}

// The month (1-12) the card's year starts: the anniversary date's month. Cards set up
// before the anniversary date existed carry the month on its own
// (annualMilestoneAnchorMonth), so that is the fallback; January if neither is set.
export function getCardAnniversaryMonth(card) {
  if (card?.renewalDate) return Number(card.renewalDate.slice(5, 7)) || 1;
  return Number(card?.annualMilestoneAnchorMonth) || 1;
}

// The card's own year, not the financial year: it starts in the card's anniversary
// month (the renewal date's month, else the "Annual Milestone from" month, else
// January) on the day its statement cycles start, so it is whole statement cycles -
// a card with an April anniversary and statements from the 10th runs 10 Apr to 9 Apr,
// never 1 Apr to 31 Mar. `periodEnd` is the day the next year starts.
export function getCardYearWindow(card, today = todayISO()) {
  const anchorMonth = getCardAnniversaryMonth(card);
  const cycleDay = card?.billingCycleDay ?? 1;
  const startIn = (year) => `${year}-${pad2(anchorMonth)}-${pad2(Math.min(cycleDay, daysInMonth(year, anchorMonth)))}`;
  const thisYear = Number(today.slice(0, 4));
  const periodStart = today >= startIn(thisYear) ? startIn(thisYear) : startIn(thisYear - 1);
  const periodEnd = startIn(Number(periodStart.slice(0, 4)) + 1);
  return { periodStart, periodEnd, periodLastDay: addDaysISO(periodEnd, -1), anchored: Boolean(card?.renewalDate || card?.annualMilestoneAnchorMonth) };
}

// A reward belongs to the card year its *statement* was earned in (not the year it
// happened to be credited in - the credit for a year's last statement lands a couple
// of days into the next one). Rewards with no statement (milestone bonuses) go by date.
function rewardIsInYear(credit, periodStart, periodEnd) {
  const key = credit.cycleStart || credit.date;
  return key >= periodStart && key < periodEnd;
}

// What a card has earned in its current card year (see getCardYearWindow): credited
// so far, still to come, and the two together - counted the same way the annual
// fee-versus-value comparison counts.
export function getCardYearRewards(card, credits, today = todayISO()) {
  const { periodStart, periodEnd, periodLastDay, anchored } = getCardYearWindow(card, today);
  const inYear = (credits || []).filter((c) => rewardIsInYear(c, periodStart, periodEnd));
  const round2 = (n) => Math.round(n * 100) / 100;
  const credited = round2(inYear.filter((c) => c.credited).reduce((t, c) => t + c.amount, 0));
  const pending = round2(inYear.filter((c) => !c.credited).reduce((t, c) => t + c.amount, 0));
  return { periodStart, periodEnd, periodLastDay, anchored, credited, pending, earned: round2(credited + pending) };
}

// "Is this card worth keeping" - reward value earned within the card's own
// year (see getCardYearWindow) against the annual fee charged for that year.
// Points-unit cards get their earned total but no rupee net value - that
// needs a ₹-per-point conversion this app doesn't have (P1-9, declined).
// Returns null when the card has no fee/renewal date set - nothing to
// compare against.
export function computeCardAnnualValue(card, cardTxns, today = todayISO(), cardBillingCycles = []) {
  const fee = Number(card?.annualFee);
  if (!card?.renewalDate || !(fee > 0)) return null;
  // A statement-only card tracks no rewards, so "earned vs fee" would always read "earned 0, net -fee".
  if (isStatementOnlyCard(card)) return null;
  const { periodStart, periodEnd } = getCardYearWindow(card, today);
  const ledger = computeCardRewardLedger(card, cardTxns, today, cardBillingCycles);
  const earned = applyConfirmedRewards(card, ledger, cardBillingCycles, today)
    .credits.filter((l) => rewardIsInYear(l, periodStart, periodEnd))
    .reduce((sum, l) => sum + l.amount, 0);
  const netValue = ledger.unit === 'inr' ? earned - fee : null;
  return { periodStart, periodEnd, periodLastDay: addDaysISO(periodEnd, -1), earned, fee, unit: ledger.unit, netValue };
}

// Calendar-quarter bounds (Jan-Mar, Apr-Jun, Jul-Sep, Oct-Dec) for whichever
// quarter `dateStr` falls in - HDFC Diners' quarterly milestone is
// calendar-quarter based, not cycle-based.
export function getQuarterBounds(dateStr) {
  const [y, m] = dateStr.split('-').map(Number);
  const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
  const qEndMonth = qStartMonth + 3;
  const endY = qEndMonth > 12 ? y + 1 : y;
  const endM = qEndMonth > 12 ? qEndMonth - 12 : qEndMonth;
  return {
    quarterStart: `${y}-${pad2(qStartMonth)}-01`,
    quarterEnd: `${endY}-${pad2(endM)}-01`,
  };
}

function applyCycleCap(rawValue, alreadyEarned, cap) {
  if (cap == null) return rawValue;
  return Math.max(0, Math.min(rawValue, cap - alreadyEarned));
}

// HDFC Diners Club Black Metal: 5 points per ₹150 (slab, not percentage),
// times a per-category multiplier, with day/month sub-caps on specific
// categories plus one overall per-cycle cap layered on top of everything.
//
// `ctx` is how a category's month cap survives past this one statement cycle,
// for cards whose billing day isn't the 1st (so a calendar month spans two
// cycles): pass the SAME ctx object into every cycle's call, in date order
// (computeCardRewardLedger does this), and a 'calendar_month'-scoped
// category's running total carries across cycle boundaries instead of
// resetting with each one. Omit ctx (or call this directly, as every
// existing single-cycle test does) and each call gets its own fresh buckets,
// unchanged from before - only the ledger, which now shares one ctx across a
// card's whole history, sees the fix. A 'statement_cycle'-scoped category
// never touches ctx, so it always resets with the cycle, ctx or not.
export function computeDinersCycleReward(params, transactions, ctx) {
  const categories = params.categories || [];
  const categoriesByKey = Object.fromEntries(categories.map((c) => [c.key, c]));
  // Falls back to an uncapped 1x category rather than crashing if a card's
  // categories list is ever missing/empty (e.g. hand-edited data) - every
  // transaction still earns the base slab rate instead of throwing.
  const fallbackCategory = { key: 'regular', multiplier: 1, capAmount: null, capPeriod: null };
  const regularCategory = categoriesByKey.regular || categories[0] || fallbackCategory;
  const dayTotals = {};
  // 'statement_cycle'-scoped month caps stay local to this call, exactly like
  // day caps always have been; 'calendar_month'-scoped ones (the default) use
  // ctx so they're shared across every cycle that falls in the same month.
  const localMonthTotals = {};
  const localExtraTotals = {};
  ctx = ctx || {};
  ctx.monthBuckets = ctx.monthBuckets || {};
  ctx.extraMonthBuckets = ctx.extraMonthBuckets || {};
  let cycleTotal = 0;
  const perTransaction = [];

  const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  for (const txn of sorted) {
    const category = categoriesByKey[txn.category] || regularCategory;
    // SmartBuy's real accelerated rate varies by what's actually booked
    // (hotels earn more than flights, for example), so a transaction can
    // carry its own multiplier instead of always using the category's
    // default - falls back to the category's fixed rate when not set, so
    // existing transactions are unaffected.
    // Only SmartBuy carries its own multiplier - a stale one left on a
    // transaction switched to another category used to multiply it too
    // (₹1,500 regular earning 250 instead of 50).
    const effectiveMultiplier =
      category.key === 'smartbuy_hotel' && txn.travelMultiplier != null && txn.travelMultiplier !== ''
        ? Number(txn.travelMultiplier)
        : category.multiplier;
    // A refund (negative amount) reverses points at the same rate, rounded toward zero.
    const basePoints = Math.trunc(txn.amount / params.unitAmount) * params.pointsPerUnit;
    // capBasis 'accelerated' (SmartBuy): the cap counts only the points above
    // the 1X base. The base is always earned and sits outside every cap here
    // (only the cycle cap below still applies to it); everything the checks
    // below limit, and every bucket they charge, is just the accelerated part.
    // A category at 1X has no accelerated part, so it falls through to the
    // plain full-points cap (grocery/utility/insurance).
    const acceleratedBasis = category.capBasis === 'accelerated' && effectiveMultiplier > 1;
    const uncappedBase = acceleratedBasis ? basePoints : 0;
    let earned = acceleratedBasis ? basePoints * (effectiveMultiplier - 1) : basePoints * effectiveMultiplier;

    // A month-period cap is by calendar month by default (ctx, shared across
    // cycles) unless this category is explicitly statement_cycle-scoped
    // (a call-local bucket, reset with every cycle) - see the capScope note
    // on CARD_STRATEGY_DEFAULTS.
    const monthScoped = (category.capScope || 'calendar_month') !== 'statement_cycle';

    // A category can carry a primary cap (per day or per month) and, on top,
    // a separate monthly cap (insurance: 5,000 a day AND 5,000 a month).
    // Both have to allow the points, and each bucket is charged only what
    // was actually earned after every limit was applied.
    let allowed = Infinity;
    let dayOrMonthBucket = null;
    let capUsedBefore = null;
    if (category.capAmount != null) {
      const isDay = category.capPeriod === 'day';
      const bucketKey = isDay ? `${category.key}|${txn.date}` : `${category.key}|${getMonthKey(txn.date)}`;
      const bucketTotals = isDay ? dayTotals : monthScoped ? ctx.monthBuckets : localMonthTotals;
      dayOrMonthBucket = { bucketKey, bucketTotals };
      capUsedBefore = bucketTotals[bucketKey] || 0;
      allowed = Math.min(allowed, category.capAmount - capUsedBefore);
    }
    const extraKey = `${category.key}|${getMonthKey(txn.date)}`;
    const extraTotals = monthScoped ? ctx.extraMonthBuckets : localExtraTotals;
    const extraUsedBefore = extraTotals[extraKey] || 0;
    if (category.monthlyCapAmount != null) {
      allowed = Math.min(allowed, category.monthlyCapAmount - extraUsedBefore);
    }
    const beforeCaps = earned;
    if (earned >= 0) {
      earned = Math.max(0, Math.min(earned, allowed));
    } else {
      // A refund can only reverse what its own bucket(s) actually earned -
      // unbounded, a refund on a purchase that hit a cap and earned 0 could
      // still take points away, or a refund bigger than the original
      // purchase could push a bucket, or the cycle, negative.
      let floor = -Infinity;
      if (dayOrMonthBucket) floor = Math.max(floor, -(dayOrMonthBucket.bucketTotals[dayOrMonthBucket.bucketKey] || 0));
      if (category.monthlyCapAmount != null) floor = Math.max(floor, -(extraTotals[extraKey] || 0));
      earned = Math.max(earned, floor === -Infinity ? earned : floor);
    }
    if (dayOrMonthBucket) {
      dayOrMonthBucket.bucketTotals[dayOrMonthBucket.bucketKey] = Math.max(0, (dayOrMonthBucket.bucketTotals[dayOrMonthBucket.bucketKey] || 0) + earned);
    }
    if (category.monthlyCapAmount != null) {
      extraTotals[extraKey] = Math.max(0, (extraTotals[extraKey] || 0) + earned);
    }

    // What this transaction charged its cap bucket(s) - the accelerated part
    // for a capBasis 'accelerated' category, otherwise the full earned
    // amount. The Caps card sums this so it always matches the ledger.
    const capCounted = acceleratedBasis ? earned : null;
    const afterCaps = earned + uncappedBase;
    earned += uncappedBase;
    earned = earned < 0 ? Math.max(earned, -cycleTotal) : applyCycleCap(earned, cycleTotal, params.cycleCap);
    /** @type {Record<string, any>} */
    const detail = {
      kind: txn.amount < 0 ? 'refund' : effectiveMultiplier === 0 ? 'excluded' : 'diners',
      amount: txn.amount,
      categoryLabel: category.label || category.key,
      unitAmount: params.unitAmount,
      pointsPerUnit: params.pointsPerUnit,
      units: Math.trunc(txn.amount / params.unitAmount),
      leftover: Math.round((txn.amount - Math.trunc(txn.amount / params.unitAmount) * params.unitAmount) * 100) / 100,
      basePoints,
      multiplier: effectiveMultiplier,
      accelerated: acceleratedBasis,
      beforeCaps,
      capLimit: category.capAmount ?? null,
      capPeriod: category.capPeriod ?? null,
      capUsedBefore,
      monthlyCapLimit: category.monthlyCapAmount ?? null,
      monthlyCapUsedBefore: category.monthlyCapAmount != null ? extraUsedBefore : null,
      afterCaps,
      cycleCap: params.cycleCap ?? null,
      cycleUsedBefore: cycleTotal,
      creditDate: category.creditOn === 'first_of_next_month' ? firstOfNextMonth(getMonthKey(txn.date)) : null,
    };
    cycleTotal += earned;
    perTransaction.push({ id: txn.id, basePoints, categoryKey: category.key, multiplier: effectiveMultiplier, earned, capCounted: capCounted ?? earned, detail });
  }

  return { totalReward: cycleTotal, perTransaction, unit: 'points' };
}

// SBI Cashback (effective April 1, 2026): 5% on online spend and 1% on
// offline spend, each capped independently at ₹2,000/cycle - a transaction
// flagged 'excluded' (fuel, digital gaming, tolls, government, wallet,
// rent, jewellery, education, utility, insurance, gift shops, railways,
// EMI) earns nothing on either channel.
export function computeSbiCycleReward(params, transactions) {
  let onlineTotal = 0;
  let offlineTotal = 0;
  // SBI's own Cashback T&C (clause 11.1.s): "Card Cashback is not applicable
  // on transactions less than ₹100." A blank/cleared minTransaction should
  // mean "no minimum," not "everything is under the minimum."
  const minTransaction = params.minTransaction ?? 0;
  const perTransaction = [];

  for (const txn of [...transactions].sort((a, b) => a.date.localeCompare(b.date))) {
    let earned = 0;
    // A refund (negative amount) reverses cashback at the same rate, unchecked by the cap.
    const isRefund = txn.amount < 0;
    if (Math.abs(txn.amount) < minTransaction) {
      perTransaction.push({ id: txn.id, earned: 0, channel: txn.channel });
      continue;
    }
    if (txn.channel === 'online') {
      const raw = isRefund ? Math.trunc((txn.amount * params.onlineRate) / 100) : Math.floor((txn.amount * params.onlineRate) / 100);
      // A refund can only take back what the online pool actually has in it -
      // unbounded, a refund could push the pool negative.
      earned = isRefund ? Math.max(raw, -onlineTotal) : applyCycleCap(raw, onlineTotal, params.onlineCycleCap);
      onlineTotal += earned;
    } else if (txn.channel === 'offline') {
      const raw = isRefund ? Math.trunc((txn.amount * params.offlineRate) / 100) : Math.floor((txn.amount * params.offlineRate) / 100);
      earned = isRefund ? Math.max(raw, -offlineTotal) : applyCycleCap(raw, offlineTotal, params.offlineCycleCap);
      offlineTotal += earned;
    }
    perTransaction.push({ id: txn.id, earned, channel: txn.channel });
  }

  return { totalReward: onlineTotal + offlineTotal, onlineTotal, offlineTotal, perTransaction, unit: 'inr' };
}

// HSBC Live+: 10% on dining/food-delivery/grocery/shopping/utility spend
// (Amazon/Flipkart/Myntra explicitly excluded from this tier despite
// reading as "shopping" - encode that by leaving isBonusEligible false for
// those), capped ₹1,200 per STATEMENT (billing cycle) combined; 1.5% uncapped
// on everything else not flagged excluded. The cap applies once to the whole
// statement's eligible spend, whichever calendar months it touches, and
// resets with the next statement.
// (A 'calendar_month' bonusCapScope is still honoured when passed directly -
// the cap then follows calendar months across cycles via `ctx`, shared by
// computeCardRewardLedger like computeDinersCycleReward's - but a saved card
// is always resolved to 'statement_cycle' (see resolveCardParams).)
export const HSBC_LIVE_NO_INTL_FROM = '2026-07-26';
// A line carrying foreign-card fees (lib/forex.js) is an international spend, which earns nothing from that day.
// HSBC's notice names only the 1.5%, but the 10 Dec 2026 statement paid nothing on the 10% categories either:
// the ₹1,183 it credited is the Indian spends alone.
const earnsNoLiveCashback = (t) => Boolean(t.forex) && t.date >= HSBC_LIVE_NO_INTL_FROM;

export function computeHsbcCycleReward(params, transactions, ctx) {
  const scope = params.bonusCapScope || 'calendar_month';
  ctx = ctx || {};
  ctx.hsbcBonusByMonth = ctx.hsbcBonusByMonth || {};

  if (scope === 'statement_cycle') {
    // One cap for the whole statement, however many calendar months it spans,
    // and both tiers rounded once on the statement aggregate.
    let eligibleAll = 0;
    let baseAll = 0;
    for (const t of transactions) {
      if (t.channel === 'excluded' || earnsNoLiveCashback(t)) continue;
      if (t.isBonusEligible) eligibleAll += t.amount;
      else baseAll += t.amount;
    }
    const bonusRaw = Math.round((eligibleAll * params.bonusRate) / 100);
    const bonusEarned = bonusRaw < 0 ? bonusRaw : applyCycleCap(bonusRaw, 0, params.bonusMonthlyCap);
    const baseEarned = Math.round((baseAll * params.baseRate) / 100);
    // How the cap gets used up, in date order: each bonus line is shown with what the lines before it
    // already used and what it adds. HSBC rounds once on the whole statement, so these unrounded
    // amounts line up with the total to within a rupee.
    const detailById = new Map();
    let bonusCounted = 0;
    const byDate = transactions.map((t, i) => ({ t, i })).sort((a, b) => a.t.date.localeCompare(b.t.date) || a.i - b.i);
    for (const { t } of byDate) {
      if (t.channel === 'excluded') {
        detailById.set(t.id, { kind: 'excluded', amount: t.amount });
      } else if (earnsNoLiveCashback(t)) {
        detailById.set(t.id, { kind: 'international', amount: t.amount });
      } else if (t.isBonusEligible) {
        const raw = (t.amount * params.bonusRate) / 100;
        const counted = raw < 0
          ? Math.max(raw, -bonusCounted)
          : params.bonusMonthlyCap == null ? raw : Math.max(0, Math.min(raw, params.bonusMonthlyCap - bonusCounted));
        detailById.set(t.id, { kind: 'bonus', amount: t.amount, rate: params.bonusRate, raw, capUsedBefore: bonusCounted, cap: params.bonusMonthlyCap ?? null, counted });
        bonusCounted += counted;
      } else {
        detailById.set(t.id, { kind: 'base', amount: t.amount, rate: params.baseRate, raw: (t.amount * params.baseRate) / 100 });
      }
    }
    const perTransaction = transactions.map((t) => ({
      id: t.id,
      estimated: t.channel === 'excluded' || earnsNoLiveCashback(t) ? 0 : Math.round((t.amount * (t.isBonusEligible ? params.bonusRate : params.baseRate)) / 100),
      detail: detailById.get(t.id),
    }));
    const statement = { eligibleSum: eligibleAll, baseSum: baseAll, bonusRaw, bonusEarned, baseEarned, cap: params.bonusMonthlyCap ?? null, bonusRate: params.bonusRate, baseRate: params.baseRate };
    return { totalReward: bonusEarned + baseEarned, bonusEarned, baseEarned, eligibleSum: eligibleAll, baseSum: baseAll, perTransaction, statement, unit: 'inr' };
  }

  const byMonth = {};
  for (const t of transactions) {
    if (t.channel === 'excluded' || earnsNoLiveCashback(t)) continue;
    const monthKey = getMonthKey(t.date);
    if (!byMonth[monthKey]) byMonth[monthKey] = { eligible: 0, base: 0 };
    if (t.isBonusEligible) byMonth[monthKey].eligible += t.amount;
    else byMonth[monthKey].base += t.amount;
  }

  let eligibleSum = 0;
  let baseSum = 0;
  let bonusEarned = 0;
  let baseEarned = 0;
  for (const [monthKey, { eligible, base }] of Object.entries(byMonth)) {
    eligibleSum += eligible;
    baseSum += base;
    baseEarned += Math.round((base * params.baseRate) / 100);

    // calendar_month: carry this month's running eligible spend and
    // bonus already paid across cycles via ctx, and only book the delta this
    // cycle adds - so a purchase either side of a mid-month statement date
    // shares one cap instead of getting one each.
    const prior = ctx.hsbcBonusByMonth[monthKey] || { eligible: 0, bonusPaid: 0 };
    const newEligible = prior.eligible + eligible;
    const rawTotal = Math.round((newEligible * params.bonusRate) / 100);
    // Routed through applyCycleCap (not a bare Math.min) so a blank/cleared
    // cap field is treated as "uncapped," not "capped at zero" - Math.min(x,
    // null) coerces null to 0 in JS, which would silently wipe out every
    // bonus-tier reward if someone cleared this field while adding a card.
    const cappedTotal = rawTotal < 0 ? rawTotal : applyCycleCap(rawTotal, 0, params.bonusMonthlyCap);
    bonusEarned += cappedTotal - prior.bonusPaid;
    ctx.hsbcBonusByMonth[monthKey] = { eligible: newEligible, bonusPaid: cappedTotal };
  }

  const perTransaction = transactions.map((t) => ({
    id: t.id,
    // Estimate only - HSBC settles on the monthly aggregate, not per
    // transaction, so this is illustrative, not what actually gets paid.
    estimated: t.channel === 'excluded' || earnsNoLiveCashback(t) ? 0 : Math.round((t.amount * (t.isBonusEligible ? params.bonusRate : params.baseRate)) / 100),
  }));

  return { totalReward: bonusEarned + baseEarned, bonusEarned, baseEarned, eligibleSum, baseSum, perTransaction, unit: 'inr' };
}

// Axis Bank SuperMoney RuPay: 1% uncapped on all UPI-outside-the-app and
// non-UPI spend, 3% on UPI paid through the super.money app - but the 3%
// pool can never exceed the 1% pool earned the same cycle, with a ₹100
// floor (you always get at least ₹100 from the 3% pool even if the 1% pool
// earned less). Any single transaction under ₹100 earns nothing on either
// tier - a real rule the old sheet's ROUNDDOWN only enforced by coincidence
// on the 1% tier and not at all on the 3% tier. Axis's own T&C also list a
// full merchant-category exclusion list (rent, utilities, fuel, jewellery,
// cash withdrawal, wallet loads, insurance, education, government,
// financial institutions, EMI, telecom) that earns on neither pool - a
// transaction flagged `channel: 'excluded'` for that.
export function computeSuperMoneyCycleReward(params, transactions) {
  let baseTotal = 0;
  let bonusRawTotal = 0;
  const perTransaction = [];

  // A blank/cleared minTransaction or bonusFloor should mean "no floor,"
  // not silently coerce to 0 via JS's null-to-number rules (`amount < null`
  // is `amount < 0`, always false, which would disable the ₹100 minimum
  // entirely rather than leaving it at its intended default).
  const minTransaction = params.minTransaction ?? 0;
  const bonusFloor = params.bonusFloor ?? 0;

  for (const txn of transactions) {
    if (txn.channel === 'excluded') {
      perTransaction.push({ id: txn.id, earned: 0, pool: null, detail: { kind: 'excluded', amount: txn.amount } });
      continue;
    }
    if (Math.abs(txn.amount) < minTransaction) {
      perTransaction.push({ id: txn.id, earned: 0, pool: null, detail: { kind: 'below_min', amount: txn.amount, minTransaction } });
      continue;
    }
    // A refund reverses cashback from the pool it was earned in, rounded toward zero.
    const round = txn.amount < 0 ? Math.trunc : Math.floor;
    const rate = txn.isBonusEligible ? params.bonusRate : params.baseRate;
    const earned = round((txn.amount * rate) / 100);
    if (txn.isBonusEligible) bonusRawTotal += earned;
    else baseTotal += earned;
    perTransaction.push({
      id: txn.id,
      earned,
      pool: txn.isBonusEligible ? 'bonus' : 'base',
      detail: { kind: txn.isBonusEligible ? 'bonus_pool' : 'base_pool', amount: txn.amount, rate, raw: (txn.amount * rate) / 100, earned, refund: txn.amount < 0 },
    });
  }

  const bonusCap = Math.max(baseTotal, bonusFloor);
  const bonusFinal = Math.min(bonusRawTotal, bonusCap);
  const statement = { dualPool: true, baseTotal, bonusRawTotal, bonusCap, bonusFloor, bonusFinal, baseRate: params.baseRate, bonusRate: params.bonusRate };

  return { totalReward: baseTotal + bonusFinal, baseTotal, bonusRawTotal, bonusFinal, perTransaction, statement, unit: 'inr' };
}

// HSBC Premier: flat 3 points per ₹100 on everything except fuel (0), with
// a ₹1L/month spend cap on a specific bucket of categories (insurance,
// utilities, education, government, wallet loads, real estate) - spend
// past that cap in those categories still counts toward the cap tracker
// but stops earning points. `travel_bonus` lets a Travel-with-Points
// booking's real multiplier (6-36% depending on the booking) be entered
// per-transaction rather than hardcoding the portal's tiered table.
// `ctx` (optional, shared across cycles - same convention as
// computeDinersCycleReward) carries the capped-category spend total and the
// Travel-with-Points bonus total past one billing cycle, each bucketed by
// calendar month, for a card whose billing day isn't the 1st. Both used to
// be tracked as a single running scalar across whatever transactions one
// call happened to receive - correct only when every transaction that call
// saw fell in the same calendar month, which a real billing cycle never
// guarantees.
export function computeHsbcPremierCycleReward(params, transactions, ctx) {
  const cappedScope = params.categoryCapScope || 'calendar_month';
  const travelScope = params.travelBonusCapScope || 'calendar_month';
  ctx = ctx || {};
  ctx.premierCappedByMonth = ctx.premierCappedByMonth || {};
  ctx.premierTravelByMonth = ctx.premierTravelByMonth || {};
  const localCapped = {};
  const localTravel = {};
  const getCapped = (month) => (cappedScope === 'calendar_month' ? ctx.premierCappedByMonth : localCapped)[month] || 0;
  const setCapped = (month, value) => {
    (cappedScope === 'calendar_month' ? ctx.premierCappedByMonth : localCapped)[month] = value;
  };
  const getTravel = (month) => (travelScope === 'calendar_month' ? ctx.premierTravelByMonth : localTravel)[month] || 0;
  const setTravel = (month, value) => {
    (travelScope === 'calendar_month' ? ctx.premierTravelByMonth : localTravel)[month] = value;
  };

  let totalPoints = 0;
  // HSBC's own Rewards T&C worked example carries a sub-₹100 remainder
  // forward to the next qualifying transaction rather than dropping it
  // (₹130 -> 3pts + ₹30 carried, ₹270+₹30=₹300 -> 6pts, ...) - this pool is
  // shared by regular, capped-category and Travel with Points spend since all
  // earn at the same baseRate (for Travel with Points only the 1X base uses
  // the pool - its accelerated part never earns on carried rupees).
  // The leftover carries on into the NEXT statement too (confirmed against HSBC): `ctx` is shared across
  // statements in date order, so a statement starts with whatever the previous one ended on. Without a
  // shared ctx (a lone call) it simply starts from 0.
  // Keep the sub-₹100 carry pool in integer paise so ₹100.10×3 + ₹99.70 sums
  // to exactly 40000 paise (4 units), never 99.99999999999999 (0 units).
  let carryPaise = toPaise(ctx.premierCarry || 0);
  const perTransaction = [];
  const ordered = transactions.map((t, i) => ({ t, i })).sort((a, b) => String(a.t.date || '').localeCompare(String(b.t.date || '')) || a.i - b.i);

  for (const { t: txn } of ordered) {
    const month = getMonthKey(txn.date);
    let points = 0;
    // Only Travel with Points has an accelerated part: the 18,000/month limit
    // counts just the points above the 1X base (base * (multiplier - 1)), and
    // the base itself is always earned. capCounted is what a transaction
    // charged that limit, which the Caps card sums.
    let capCounted = 0;
    // What went into this line's points, for the "How was this worked out" view: the leftover rupees
    // carried in, what the line itself added, what is left for the next line, and any limit used.
    /** @type {Record<string, any>} */
    let detail = { kind: 'regular', amount: txn.amount, carryIn: carryPaise / 100, baseRate: params.baseRate };
    if (txn.category === 'fuel_excluded') {
      points = 0;
      detail = { kind: 'fuel', amount: txn.amount };
    } else if (txn.amount < 0) {
      // A refund reverses points at the base rate (rounded toward zero),
      // skipping the carry pool. For Travel with Points the base part comes
      // back in full, and the accelerated part is bounded by what that
      // month's bucket has actually earned so far - a refund can't take back
      // more accelerated points than were given.
      const baseRaw = Math.trunc(txn.amount / 100) * params.baseRate;
      if (txn.category === 'travel_bonus') {
        const acceleratedRaw = baseRaw * Math.max(0, (txn.travelMultiplier || 1) - 1);
        capCounted = Math.max(acceleratedRaw, -getTravel(month));
        setTravel(month, getTravel(month) + capCounted);
        points = baseRaw + capCounted;
      } else {
        points = baseRaw;
      }
      if (txn.category === 'capped_category') setCapped(month, Math.max(0, getCapped(month) + txn.amount));
      detail = { kind: 'refund', amount: txn.amount, baseRate: params.baseRate, basePoints: baseRaw, acceleratedBack: txn.category === 'travel_bonus' ? capCounted : 0 };
    } else if (txn.category === 'travel_bonus') {
      const multiplier = txn.travelMultiplier || 1;
      // The 1X base rides the shared sub-₹100 carry pool like any other
      // spend (carried-forward rupees can tip a booking into one more unit)...
      const carryInTravel = carryPaise / 100;
      const travelUsedBefore = getTravel(month);
      const totalPaise = carryPaise + toPaise(txn.amount);
      const wholeUnits = Math.floor(totalPaise / 10000);
      carryPaise = totalPaise - wholeUnits * 10000;
      const baseTravelPoints = wholeUnits * params.baseRate;
      // ...but carried-forward rupees only ever earn base points: the
      // accelerated part is worked out on this booking's own amount alone.
      const acceleratedRaw = Math.floor(toPaise(txn.amount) / 10000) * params.baseRate * Math.max(0, multiplier - 1);
      capCounted = applyCycleCap(acceleratedRaw, getTravel(month), params.travelBonusMonthlyCap);
      setTravel(month, getTravel(month) + capCounted);
      points = baseTravelPoints + capCounted;
      detail = {
        kind: 'travel', amount: txn.amount, carryIn: carryInTravel, total: totalPaise / 100, units: wholeUnits, baseRate: params.baseRate,
        basePoints: baseTravelPoints, carryOut: carryPaise / 100, multiplier, acceleratedRaw, acceleratedCounted: capCounted,
        travelUsedBefore, travelLimit: params.travelBonusMonthlyCap ?? null,
      };
    } else {
      let eligibleAmount = txn.amount;
      let cappedUsedBefore = null;
      if (txn.category === 'capped_category') {
        const spentSoFar = getCapped(month);
        cappedUsedBefore = spentSoFar;
        // A blank/cleared categoryMonthlyCap means "no cap," not "no room
        // left" - `null - spentSoFar` would otherwise coerce to a negative
        // number and Math.max(0, ...) would floor allowedSpend at 0, silently
        // earning nothing on every transaction in this category.
        const allowedSpend = params.categoryMonthlyCap == null
          ? txn.amount
          : Math.max(0, params.categoryMonthlyCap - spentSoFar);
        eligibleAmount = Math.min(txn.amount, allowedSpend);
        setCapped(month, spentSoFar + txn.amount);
      }
      const totalPaise = carryPaise + toPaise(eligibleAmount);
      const wholeUnits = Math.floor(totalPaise / 10000);
      const carryIn = carryPaise / 100;
      carryPaise = totalPaise - wholeUnits * 10000;
      points = wholeUnits * params.baseRate;
      detail = {
        kind: txn.category === 'capped_category' ? 'capped' : 'regular', amount: txn.amount, carryIn, eligibleAmount,
        total: totalPaise / 100, units: wholeUnits, baseRate: params.baseRate, basePoints: points, carryOut: carryPaise / 100,
        cappedUsedBefore, cappedLimit: params.categoryMonthlyCap ?? null,
      };
    }
    totalPoints += points;
    perTransaction.push({ id: txn.id, earned: points, capCounted, detail });
  }

  // `carryOut`: rupees left over after the last line (under ₹100); the next statement starts with them.
  const carry = carryPaise / 100;
  ctx.premierCarry = carry;
  return { totalReward: totalPoints, perTransaction, unit: 'points', carryOut: carry };
}

// A card's reward rules aren't fixed forever - banks revise rates and caps
// (this app has already tracked 3 such revisions across its 5 cards), so a
// card stores its rules as a dated history rather than one mutable object.
// This picks whichever version was actually in effect on a given date, so
// editing a card's current rules never rewrites what a past transaction
// earned. Falls back to the earliest version for a date before any of them
// (e.g. a transaction older than the card's first recorded rule set).
export function resolveStrategyParamsForDate(strategyParamsHistory, date) {
  const versions = strategyParamsHistory || [];
  if (versions.length === 0) return {};
  const sorted = [...versions].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  let active = sorted[0];
  for (const version of sorted) {
    if (version.effectiveFrom <= date) active = version;
    else break;
  }
  return active.params || {};
}

// A card's stored rule versions predate newer fields (Diners' insurance
// monthly cap, grocery credit timing), so fill any category field a stored
// version never set from the current defaults - never overriding a value the
// version does have.
export function resolveCardParams(card, date) {
  const params = resolveStrategyParamsForDate(card?.strategyParamsHistory, date);
  const defaults = CARD_STRATEGY_DEFAULTS[card?.rewardStrategy];
  if (!defaults) return params;
  // Top-level cap-scope fields (HSBC's bonusCapScope, Premier's two) predate
  // this field too - fill them from the strategy's default the same way.
  const withScopeDefaults = { ...params };
  for (const key of ['bonusCapScope', 'categoryCapScope', 'travelBonusCapScope']) {
    if (withScopeDefaults[key] === undefined && defaults[key] !== undefined) withScopeDefaults[key] = defaults[key];
  }
  // HSBC Live+'s bonus cap is per statement, whatever a rule set saved earlier
  // says (cards created while it was modelled as a calendar-month cap store
  // 'calendar_month'; there is no setting for this, it is the bank's rule).
  if (card.rewardStrategy === 'hsbc_tiered_cashback_aggregate') withScopeDefaults.bonusCapScope = 'statement_cycle';
  if (!defaults.categories || !withScopeDefaults.categories) return withScopeDefaults;
  const defaultByKey = Object.fromEntries(defaults.categories.map((c) => [c.key, c]));
  return {
    ...withScopeDefaults,
    categories: withScopeDefaults.categories.map((c) => {
      const d = defaultByKey[c.key] || {};
      // A rule set saved before HDFC moved insurance to a monthly cap.
      const legacyInsurance = c.key === 'insurance' && c.capPeriod === 'day' && date >= '2025-07-01';
      return {
        ...c,
        ...(legacyInsurance ? { capPeriod: 'month' } : {}),
        ...(c.monthlyCapAmount === undefined && d.monthlyCapAmount !== undefined ? { monthlyCapAmount: d.monthlyCapAmount } : {}),
        ...(c.creditOn === undefined && d.creditOn !== undefined ? { creditOn: d.creditOn } : {}),
        ...(c.capScope === undefined && d.capScope !== undefined ? { capScope: d.capScope } : {}),
        // Rule sets saved before SmartBuy's cap was known to count only accelerated points.
        ...(c.capBasis === undefined && d.capBasis !== undefined ? { capBasis: d.capBasis } : {}),
      };
    }),
  };
}

// Single entry point the UI calls - dispatches on the card's chosen
// strategy so callers never need a switch of their own. `asOfDate` picks
// which dated rule version applies (defaults to today); callers computing a
// specific billing cycle should pass that cycle's start date so the whole
// cycle is evaluated under the one rule that was active when it opened,
// even if the card's rules have since been revised.
// `ctx` is optional and only meaningful for strategies with a calendar-month
// cap (Diners, HSBC Live+, HSBC Premier) - pass the SAME object across every
// cycle of a card's history, in date order, to let a monthly cap survive
// past one billing cycle (see computeDinersCycleReward). Omitted, each
// strategy builds its own fresh ctx internally, exactly as before.
/**
 * @param {Card} card
 * @param {CardTransaction[]} cycleTransactions
 * @param {string} [asOfDate]
 * @param {Object} [ctx]
 */
export function computeCardCycleReward(card, cycleTransactions, asOfDate, ctx) {
  const params = resolveCardParams(card, asOfDate ?? todayISO());
  switch (card?.rewardStrategy) {
    case 'hdfc_diners_slab_milestone':
      return computeDinersCycleReward(params, cycleTransactions, ctx);
    case 'sbi_two_channel_cashback':
      return computeSbiCycleReward(params, cycleTransactions);
    case 'hsbc_tiered_cashback_aggregate':
      return computeHsbcCycleReward(params, cycleTransactions, ctx);
    case 'axis_supermoney_dual_pool':
      return computeSuperMoneyCycleReward(params, cycleTransactions);
    case 'hsbc_premier_flat_capped':
      return computeHsbcPremierCycleReward(params, cycleTransactions, ctx);
    default:
      return { totalReward: 0, perTransaction: [], unit: 'inr' };
  }
}

// What a single transaction (still being typed in, or already saved and
// being edited) would earn, given the other real transactions already in
// its billing cycle - lets the add/edit forms show a live calculated
// estimate before the transaction is saved. `draftTxn.id` should match an
// existing transaction's id when editing (so it's excluded from "the other
// transactions" and replaced by the draft's own values), or be omitted/any
// placeholder when adding a brand new one.
// What an untouched card-transaction form means for each strategy - the
// pickers show these as their defaults, so the saved transaction and the
// preview must use them too. A hand-entered SBI transaction used to save
// channel: null (the picker showed "Online 5%") and earn ₹0.
export function defaultCardTxnFields(card) {
  switch (card?.rewardStrategy) {
    case 'hdfc_diners_slab_milestone':
    case 'hsbc_premier_flat_capped':
      return { category: 'regular' };
    case 'sbi_two_channel_cashback':
      return { channel: 'online' };
    case 'hsbc_tiered_cashback_aggregate':
      return { isBonusEligible: true };
    case 'axis_supermoney_dual_pool':
      // 1% unless you paid through the super.money app: most spend on this card is
      // the 1% kind (10 of 85 lines on the first statement earned 3%), so a line
      // you forget to tick errs low instead of silently high.
      return { isBonusEligible: false };
    default:
      return {};
  }
}

// A statement-only card's amount is entered with its statement date, but a
// transaction dated on the billing day belongs to the cycle that starts that
// day (see getCardCycleForDate) - so it's saved the day before, inside the
// cycle the statement actually closes.
export function statementDateToCycleDate(statementDate, billingCycleDay) {
  const [y, m, d] = statementDate.split('-').map(Number);
  const clampedDay = Math.min(billingCycleDay, daysInMonth(y, m));
  if (d !== clampedDay) return statementDate;
  const prev = new Date(y, m - 1, d - 1);
  return `${prev.getFullYear()}-${pad2(prev.getMonth() + 1)}-${pad2(prev.getDate())}`;
}

export function previewTransactionReward(card, existingCardTxns, draftTxn) {
  if (!card || !draftTxn?.date || !draftTxn?.amount) return null;
  const { cycleStart, cycleEnd } = getCardCycleForDate(draftTxn.date, card.billingCycleDay ?? 1);
  const previewId = draftTxn.id || '__preview__';
  const others = (existingCardTxns || []).filter((t) => t.id !== previewId);
  const othersInCycle = others.filter((t) => t.date >= cycleStart && t.date < cycleEnd);
  // A calendar-month cap (Diners' grocery/utility/insurance/SmartBuy, HSBC
  // Live+'s bonus tier, HSBC Premier's two caps) can already be partly used
  // up by an earlier cycle in the same month - without replaying that
  // history first, the preview (and the "best card" ranking that reads it)
  // offered the cap's full room again every cycle, on a card whose billing
  // day isn't the 1st. `capUsage` from a ledger built over everything before
  // this cycle carries that state in.
  const priorLedger = computeCardRewardLedger(card, others.filter((t) => t.date < cycleStart), cycleStart);
  const combined = [...othersInCycle, { ...draftTxn, id: previewId }];
  const result = computeCardCycleReward(card, combined, cycleStart, priorLedger.capUsage);
  return result.perTransaction.find((p) => p.id === previewId) || null;
}

const DINERS_CATEGORY_KEYWORDS = {
  smartbuy_hotel: ['smartbuy', 'smart buy'],
  weekend_dining: ['dining', 'eating out', 'restaurant', 'food'],
  grocery: ['grocery', 'groceries', 'supermarket'],
  utility: ['utility', 'utilities', 'electricity', 'water bill', 'broadband', 'internet'],
  insurance: ['insurance'],
  excluded: ['fuel', 'petrol', 'diesel', 'emi', 'rent', 'government', 'govt', 'cash advance', 'card fee', 'wallet'],
};
const SBI_EXCLUDED_KEYWORDS = ['fuel', 'gaming', 'toll', 'government', 'govt', 'wallet', 'rent', 'jewellery', 'jewelry', 'education', 'utility', 'insurance', 'gift', 'railway', 'emi'];
const HSBC_LIVE_EXCLUDED_KEYWORDS = ['rent', 'fuel', 'insurance', 'education', 'government', 'govt', 'wallet', 'financial institution', 'money transfer', 'jewellery', 'jewelry', 'toll', 'gambling', 'hospital', 'wholesale', 'international', 'forex', 'emi'];
const HSBC_LIVE_NON_BONUS_KEYWORDS = ['amazon', 'flipkart', 'myntra', 'travel', 'flight', 'hotel', 'airline'];
const HSBC_LIVE_BONUS_KEYWORDS = ['dining', 'eating out', 'restaurant', 'food delivery', 'grocery', 'groceries', 'shopping', 'utility', 'utilities'];
const AXIS_EXCLUDED_KEYWORDS = ['repayment', 'utility', 'utilities', 'fuel', 'jewellery', 'jewelry', 'cash withdrawal', 'wallet', 'insurance', 'education', 'government', 'govt', 'financial institution', 'rent', 'emi', 'telecom', 'mobile bill', 'phone bill', 'gift card', 'toll', 'bridge', 'watch', 'silverware'];
const HSBC_PREMIER_TRAVEL_KEYWORDS = ['travel with points'];
const HSBC_PREMIER_FUEL_KEYWORDS = ['fuel', 'petrol', 'diesel'];
const HSBC_PREMIER_CAPPED_KEYWORDS = ['insurance', 'utility', 'utilities', 'education', 'government', 'govt', 'wallet', 'real estate', 'jewellery', 'jewelry', 'tax', 'money transfer'];

function isWeekend(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay();
  return day === 0 || day === 6;
}

function categoryNameMatches(categoryName, keywords) {
  const lower = (categoryName || '').toLowerCase();
  return keywords.some((kw) => lower.includes(kw));
}

// Best-effort default for "which reward category/channel does this
// transaction count as" from a household category name, so ranking a card
// against a draft entry doesn't force a second round of manual tagging -
// see the "Link Cards to the ledger" roadmap item. Household categories are
// free text, not a fixed enum, so this is fuzzy keyword matching, not a
// real classifier - it exists to save the common case, and the result is
// always meant to be shown and correctable, never treated as final.
// `bookings: false` (travel-ledger entries) switches the portal-booking
// detection off entirely: a travel entry never gets a Travel with Points /
// SmartBuy category or multiplier, whatever its category is called or what
// was typed - its points live in its own manual Reward Points field, separate
// from the card's. Those bookings are entered on the Cards tab instead.
/**
 * @param {any} card
 * @param {any} householdCategory
 * @param {any} [params]
 * @param {any} [travelMultiplier]
 * @param {{ bookings?: boolean, date?: string }} [options]
 */
export function inferCardRewardFields(card, householdCategory, params, travelMultiplier, { bookings = true, date } = {}) {
  const name = householdCategory;
  // A portal booking's own multiplier (SmartBuy / Travel with Points) can't
  // come from a category name - it's typed per entry. Blank/invalid leaves it
  // unset, so SmartBuy falls back to its category default (10X) and Travel
  // with Points earns just the 1X base.
  const bookingMultiplier = bookings && Number(travelMultiplier) > 0 ? Number(travelMultiplier) : null;
  switch (card?.rewardStrategy) {
    case 'hdfc_diners_slab_milestone': {
      const categories = params?.categories || CARD_STRATEGY_DEFAULTS.hdfc_diners_slab_milestone.categories;
      const matchKey = Object.keys(DINERS_CATEGORY_KEYWORDS).find(
        (key) =>
          (bookings || key !== 'smartbuy_hotel') &&
          // HDFC doubles dining on Saturdays and Sundays only.
          (key !== 'weekend_dining' || !date || isWeekend(date)) &&
          categoryNameMatches(name, DINERS_CATEGORY_KEYWORDS[key]),
      );
      // A multiplier typed for this entry means it was a SmartBuy booking,
      // whatever its category is called.
      const wanted = bookingMultiplier != null ? 'smartbuy_hotel' : matchKey;
      const key = wanted && categories.some((c) => c.key === wanted) ? wanted : 'regular';
      return key === 'smartbuy_hotel' && bookingMultiplier != null ? { category: key, travelMultiplier: bookingMultiplier } : { category: key };
    }
    case 'sbi_two_channel_cashback':
      return { channel: categoryNameMatches(name, SBI_EXCLUDED_KEYWORDS) ? 'excluded' : 'online' };
    case 'hsbc_tiered_cashback_aggregate':
      if (categoryNameMatches(name, HSBC_LIVE_EXCLUDED_KEYWORDS)) return { channel: 'excluded', isBonusEligible: false };
      // 10% is the default - only a category that's clearly outside the bonus
      // tier (travel, or the marketplaces HSBC carves out) falls to 1.5%.
      return { channel: null, isBonusEligible: !categoryNameMatches(name, HSBC_LIVE_NON_BONUS_KEYWORDS) };
    case 'axis_supermoney_dual_pool':
      if (categoryNameMatches(name, AXIS_EXCLUDED_KEYWORDS)) return { channel: 'excluded', isBonusEligible: false };
      // 1% by default - see defaultCardTxnFields; 3% is only for super.money app spend.
      return { channel: null, isBonusEligible: false };
    case 'hsbc_premier_flat_capped':
      // A multiplier typed for this entry means it was a Travel with Points
      // booking, whatever its category is called; the category name alone
      // ("Travel with Points") also marks one, at base points until a
      // multiplier is entered.
      if (bookingMultiplier != null || (bookings && categoryNameMatches(name, HSBC_PREMIER_TRAVEL_KEYWORDS))) {
        return bookingMultiplier != null ? { category: 'travel_bonus', travelMultiplier: bookingMultiplier } : { category: 'travel_bonus' };
      }
      if (categoryNameMatches(name, HSBC_PREMIER_FUEL_KEYWORDS)) return { category: 'fuel_excluded' };
      if (categoryNameMatches(name, HSBC_PREMIER_CAPPED_KEYWORDS)) return { category: 'capped_category' };
      return { category: 'regular' };
    default:
      return {};
  }
}

// Ranks tracked cards by what each would actually earn for a hypothetical
// entry, best to worst (highest reward first) - the app already models every card's real terms
// (see computeCardCycleReward), this was just never surfaced at the moment
// it's actually useful: while typing an entry, not buried in the Cards tab
// afterward. Pure preview - never touches saved data, never picks a card
// for the user. `cards`/`cardTransactions` are every tracked card and all
// of its transactions.
export function rankCardsForEntry(cards, cardTransactions, amount, householdCategory, date, travelBooking, options) {
  if (!amount || !date || !cards?.length) return [];
  return cards
    .filter((card) => !isStatementOnlyCard(card))
    .map((card) => {
      const params = resolveStrategyParamsForDate(card.strategyParamsHistory, date);
      // travelBooking = { cardId, multiplier }: the multiplier typed for the card
      // this entry is being paid with - another card in the ranking never
      // borrows it.
      const multiplier = travelBooking && travelBooking.cardId === card.id ? travelBooking.multiplier : undefined;
      const fields = inferCardRewardFields(card, householdCategory, params, multiplier, { ...options, date });
      const cardTxns = cardTransactions.filter((t) => t.cardId === card.id);
      // Only its presence matters here: an international spend earns less on some cards.
      const draft = { id: '__rank_preview__', cardId: card.id, date, amount, ...fields, ...(options?.international ? { forex: {} } : {}) };
      const preview = previewTransactionReward(card, cardTxns, draft);
      const earned = preview?.earned ?? preview?.estimated ?? 0;
      const unit = CARD_REWARD_STRATEGIES.find((s) => s.key === card.rewardStrategy)?.unit || 'inr';
      const { cycleStart, cycleEnd } = getCardCycleForDate(date, card.billingCycleDay ?? 1);
      const currentCycleTxns = getTransactionsInCycle(cardTxns, card.id, cycleStart, cycleEnd);
      // Caps as they'd stand AFTER this entry is logged - the room actually left
      // once it's counted, not the room before it (a 12X booking should visibly
      // use up its accelerated points).
      const capStatus = computeCardCapStatus(card, [...cardTxns, draft], [...currentCycleTxns, draft], date);
      return { card, earned, unit, capStatus, inferredFields: fields };
    })
    .sort((a, b) => b.earned - a.earned);
}

// Recent combinations of category/payer/paymentMethod, ranked by how often
// they occur among the most recent entries - lets the entry form offer a
// single tap ("Groceries · Yash · HSBC Live+") that fills everything but
// the amount, since real household spending repeats far more than a blank
// form assumes. Scoped to the most recent `windowSize` entries rather than
// the whole history, so a habit that's actually changed stops dominating
// the suggestions once it's stopped, instead of a stale combo from months
// ago winning forever on raw lifetime frequency.
export function getRecentCombinations(entries, limit = 5, windowSize = 40) {
  const recent = [...entries].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, windowSize);
  const combos = new Map();
  for (const e of recent) {
    // Settlements, trip rollups and withdrawals aren't something you'd add
    // again - they used to show up as "Settlement · Yash" chips.
    if (!e.category || !e.payer || e.splitType === 'settlement' || e.isTripRollup || isWithdrawalEntry(e)) continue;
    const key = `${e.category}|${e.payer}|${e.paymentMethod || ''}`;
    const existing = combos.get(key);
    const shared = isSharedEvenSplit(e);
    if (existing) {
      existing.count += 1;
      // The combination's latest shared entry decides who it is split among.
      const stamp = `${e.date || ''}|${e.createdAt || ''}`;
      if (shared && stamp > (existing.splitDate || '')) {
        existing.splitAmong = entrySplitAmong(e);
        existing.splitDate = stamp;
      }
      if (e.date > existing.lastDate) existing.lastDate = e.date;
    } else {
      combos.set(key, {
        category: e.category,
        payer: e.payer,
        paymentMethod: e.paymentMethod || null,
        count: 1,
        lastDate: e.date,
        splitAmong: shared ? entrySplitAmong(e) : undefined,
        splitDate: shared ? `${e.date || ''}|${e.createdAt || ''}` : '',
      });
    }
  }
  return Array.from(combos.values())
    .sort((a, b) => b.count - a.count || (b.lastDate || '').localeCompare(a.lastDate || ''))
    .slice(0, limit)
    .map(({ splitDate, ...combo }) => {
      if (combo.splitAmong === undefined) delete combo.splitAmong;
      return combo;
    });
}

// Entries that say how you usually enter things: not a settlement, a trip
// rollup or an ATM withdrawal (none of those is something you'd add again).
function isRepeatableEntry(e) {
  return Boolean(e && e.category && e.payer && e.splitType !== 'settlement' && !e.isTripRollup && !isWithdrawalEntry(e));
}

// Payer and payment method of the entry added most recently, so Add Entry can
// start from them - plus who the newest *shared* entry was split among (a
// subset such as just two of three people on a trip, or null for everyone;
// undefined when there is no shared entry to learn from). Newest by creation
// time (falling back to its date).
export function getLastEntryDefaults(entries) {
  let best = null;
  let bestShared = null;
  for (const e of entries || []) {
    if (!isRepeatableEntry(e)) continue;
    const key = `${e.createdAt || ''}|${e.date || ''}`;
    if (!best || key > best.key) best = { key, e };
    if (isSharedEvenSplit(e) && (!bestShared || key > bestShared.key)) bestShared = { key, e };
  }
  if (!best) return null;
  const defaults = { payer: best.e.payer, paymentMethod: best.e.paymentMethod || null };
  if (best.e.localCurrency) defaults.localCurrency = best.e.localCurrency;
  if (bestShared) defaults.splitAmong = entrySplitAmong(bestShared.e);
  return defaults;
}

// A plain even split (not custom amounts, "owed", personal or a settlement).
function isSharedEvenSplit(e) {
  return e.splitType === 'shared' || (!e.splitType && e.split === true);
}

// Who an even split was between: the named subset, or null when it was everyone.
function entrySplitAmong(e) {
  return !e.splitAll && Array.isArray(e.splitAmong) && e.splitAmong.length > 0 ? e.splitAmong : null;
}

// What an earlier entry with a similar note used: type "Uber" and, if earlier
// "Uber" entries were Commute on Axis Supermoney, that pair comes back as a
// suggestion. Matches on the whole note first, then on one containing the
// other (4+ letters). The most common pair wins, ties go to the newest.
// Returns null when there is nothing to suggest. Pure.
export function suggestFromNote(entries, noteText, minLength = 3) {
  const norm = (t) => String(t || '').toLowerCase().replace(/\(\d+\/\d+\)/g, '').replace(/\s+/g, ' ').trim();
  const needle = norm(noteText);
  if (needle.length < minLength) return null;
  const candidates = (entries || []).filter((e) => isRepeatableEntry(e) && norm(e.note));
  const exact = candidates.filter((e) => norm(e.note) === needle);
  // Then notes that contain what was typed ("uber eats" -> "Uber Eats dinner"),
  // then notes that are contained in it ("uber eats" -> "Uber"), 4+ letters.
  const longer = needle.length >= 4 ? candidates.filter((e) => norm(e.note).includes(needle)) : [];
  const shorter = candidates.filter((e) => norm(e.note).length >= 4 && needle.includes(norm(e.note)));
  const matches = exact.length ? exact : longer.length ? longer : shorter;
  if (!matches.length) return null;
  const tally = new Map();
  for (const e of matches) {
    const key = `${e.category}|${e.paymentMethod || ''}`;
    const t = tally.get(key) || { category: e.category, paymentMethod: e.paymentMethod || null, count: 0, last: '' };
    t.count += 1;
    const stamp = `${e.date || ''}|${e.createdAt || ''}`;
    if (stamp > t.last) t.last = stamp;
    tally.set(key, t);
  }
  const best = [...tally.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last))[0];
  return { category: best.category, paymentMethod: best.paymentMethod, count: best.count };
}

// Same date, amount, category and payer as an entry already on the books -
// most likely a re-entered expense (forgot it was already logged), not a
// second real purchase. Settlements, trip rollups and withdrawals are
// transfers, not spend, so they're never candidates either direction.
export function findPossibleDuplicateEntry(entries, candidate) {
  if (!candidate.category || !candidate.payer || !(candidate.amount > 0) || !candidate.date) return null;
  return (
    (entries || []).find(
      (e) =>
        e.splitType !== 'settlement' &&
        !e.isTripRollup &&
        !isWithdrawalEntry(e) &&
        e.date === candidate.date &&
        e.category === candidate.category &&
        e.payer === candidate.payer &&
        Number(e.amount) === Number(candidate.amount),
    ) || null
  );
}

// Progress toward a spend milestone (quarterly/annual fee-waiver/bonus) -
// same shape as computeBudgetStatus so the UI can reuse the same progress
// bar treatment. `periodStart`/`periodEnd` are the calendar window the
// milestone counts within. `startingSpend` lets a card record spend that
// already happened in the current period before this app started tracking
// it (e.g. adding the card mid-year), so the progress bar doesn't restart
// from zero every time.
export function computeCardMilestoneProgress(transactions, cardId, periodStart, periodEnd, target, startingSpend = 0) {
  const trackedSpend = transactions
    .filter((t) => t.cardId === cardId && t.date >= periodStart && t.date < periodEnd && t.category !== 'excluded' && t.channel !== 'excluded')
    .reduce((s, t) => s + t.amount, 0);
  const spent = (startingSpend || 0) + trackedSpend;
  return {
    spent,
    target,
    pctUsed: target ? spent / target : 0,
    remaining: target != null ? Math.max(0, target - spent) : null,
  };
}

// Diners' quarterly milestone bonus (10,000 points at ₹4L/quarter by
// default) is a lump sum credited once a calendar quarter's spend crosses
// the target - unlike every other reward path in this file, it isn't part
// of any single billing cycle's earn calculation (a quarter rarely lines up
// with one cycle), so this has to sweep every quarter the card has
// transactions in and flag each one that hit target, rather than folding it
// into computeDinersCycleReward. Shared by computeQuarterlyMilestoneBonusEarned
// (just wants the total) and computeQuarterlyMilestoneLumps (also wants a
// credit date per quarter, which needs the card - this helper doesn't).
function findCrossedMilestoneQuarters(transactions, cardId, target, bonus, asOfDate, starting = {}) {
  if (!target || !bonus) return [];
  const startingByQuarter = starting.spend > 0 && starting.quarterStart ? { [starting.quarterStart]: starting.spend } : {};
  return findCrossedMilestoneQuartersPerQuarter(transactions, cardId, () => ({ target, bonus }), asOfDate, startingByQuarter);
}

// Same sweep as above, but `getParams(quarterStart)` resolves the target and
// bonus fresh for each quarter it visits - the version of the rules that was
// actually in effect then. Without this, adding a new rule version (a higher
// quarterly target, say) rewrote whether an already-passed quarter counts as
// having crossed it, silently taking back (or granting) points that were
// never really in question.
//
// `startingByQuarter` is `{ [quarterStart]: spend }`, one entry per quarter
// that had spend before this app started tracking the card - a single
// (spend, quarterStart) pair used to be all a card could ever record, so
// editing the card in a later quarter had nowhere to put THAT quarter's own
// starting spend except by overwriting the one slot, wiping out whichever
// earlier quarter it used to hold (see getQuarterStartingSpend).
function findCrossedMilestoneQuartersPerQuarter(transactions, cardId, getParams, asOfDate, startingByQuarter = {}) {
  const cardTxns = transactions.filter((t) => t.cardId === cardId);
  const startingQuarters = Object.keys(startingByQuarter).filter((q) => startingByQuarter[q] > 0);
  if (cardTxns.length === 0 && startingQuarters.length === 0) return [];
  const dates = cardTxns.map((t) => t.date).concat(startingQuarters);
  const firstDate = dates.reduce((min, d) => (d < min ? d : min), dates[0]);
  const crossed = [];
  let cursor = firstDate;
  let guard = 0;
  while (cursor <= asOfDate && guard < 400) {
    const { quarterStart, quarterEnd } = getQuarterBounds(cursor);
    const { target, bonus } = getParams(quarterStart) || {};
    if (target && bonus) {
      const progress = computeCardMilestoneProgress(
        transactions, cardId, quarterStart, quarterEnd, target,
        startingByQuarter[quarterStart] || 0,
      );
      if (progress.spent >= target) crossed.push({ quarterStart, quarterEnd, amount: bonus });
    }
    cursor = quarterEnd;
    guard += 1;
  }
  return crossed;
}

// Reads a quarter's starting spend from the card's per-quarter map, falling
// back to the legacy single (spend, quarterStart) pair only for the one
// quarter it names - so an old card that hasn't been edited since this map
// was added still works exactly as before.
export function getQuarterStartingSpend(card, quarterStart) {
  const map = card?.quarterlyStartingSpend;
  if (map && map[quarterStart] != null) return Number(map[quarterStart]) || 0;
  if (card?.quarterlyMilestoneStartingQuarter === quarterStart) return Number(card?.quarterlyMilestoneStartingSpend) || 0;
  return 0;
}

function buildQuarterlyStartingMap(card) {
  const map = { ...(card?.quarterlyStartingSpend || {}) };
  if (card?.quarterlyMilestoneStartingQuarter && map[card.quarterlyMilestoneStartingQuarter] == null) {
    map[card.quarterlyMilestoneStartingQuarter] = Number(card.quarterlyMilestoneStartingSpend) || 0;
  }
  return map;
}

// The annual milestone's equivalent: a window is named by its `periodStart`
// (see getAnnualMilestoneWindow), and the map is keyed the same way.
export function getAnnualStartingSpend(card, periodStart) {
  const map = card?.annualStartingSpend;
  if (map && map[periodStart] != null) return Number(map[periodStart]) || 0;
  // The window now starts on the card's statement day (see getCardYearWindow), but figures saved
  // before that are keyed by the 1st of the same month: the same card year, so match on year-month.
  const sameMonth = map && Object.keys(map).find((k) => k.slice(0, 7) === periodStart.slice(0, 7) && map[k] != null);
  if (sameMonth) return Number(map[sameMonth]) || 0;
  // Legacy fallback: the single old field only ever meant the window the
  // card was created in, since there was nowhere else to record which
  // window it was for.
  if (card?.createdAt) {
    const createdDate = typeof card.createdAt.toDate === 'function' ? card.createdAt.toDate() : new Date(card.createdAt);
    if (!Number.isNaN(createdDate.getTime())) {
      const createdISO = `${createdDate.getFullYear()}-${pad2(createdDate.getMonth() + 1)}-${pad2(createdDate.getDate())}`;
      const { periodStart: createdWindowStart } = getAnnualMilestoneWindow(getCardAnniversaryMonth(card), createdISO);
      if (createdWindowStart.slice(0, 7) === periodStart.slice(0, 7)) return Number(card?.annualMilestoneStartingSpend) || 0;
    }
  }
  return 0;
}

// The date a quarter's milestone bonus lands: not a fixed calendar day, but
// the statement date of the billing cycle that closes right after the
// quarter ends - the bonus rides in "along with" that cycle's other points,
// same as every regular Diners reward (CARD_CREDIT_TIMING's statement/+0
// basis), rather than crediting separately on the 1st of the month.
// `quarterEnd` is the quarter's exclusive end (the 1st of the next quarter);
// the cycle that matters is the one the quarter's actual last day falls
// into, so this looks up the cycle for the day before `quarterEnd`.
export function getQuarterlyMilestoneCreditDate(card, quarterEnd) {
  const billingDay = card?.billingCycleDay ?? 1;
  const { cycleEnd } = getCardCycleForDate(addDaysISO(quarterEnd, -1), billingDay);
  return getRewardCreditDate(card, cycleEnd);
}

// Each hit quarter becomes a lump dated at its credit date, exactly like
// computeCardRewardLedger's per-cycle lumps, so it can flow through the same
// pending/credited split as every other reward instead of counting as
// in-account the instant the target is crossed.
//
// Recomputed from scratch every call, never persisted - so if a refund later
// drops a quarter's spend back under target, that quarter simply stops
// producing a lump the next time this runs, withdrawing the bonus whether it
// was still pending or already counted as credited.
// `target`/`bonus` are the fallback used only for a quarter the card's own
// rule history says nothing about (no strategyParamsHistory at all, in a
// hand-built test card, say) - every quarter otherwise gets the target and
// bonus that were actually in effect when it happened, via resolveCardParams,
// so a later rule-version edit can't rewrite what an earlier quarter earned.
export function computeQuarterlyMilestoneLumps(card, transactions, target, bonus, asOfDate, starting = {}) {
  const getParams = (quarterStart) => {
    const p = resolveCardParams(card, quarterStart);
    return { target: p.quarterlyMilestoneTarget ?? target, bonus: p.quarterlyMilestoneBonus ?? bonus };
  };
  const startingByQuarter = buildQuarterlyStartingMap(card);
  // The explicit `starting` argument (still accepted for callers that pass
  // it directly rather than reading it off the card) fills in only if the
  // card itself has no record for that quarter.
  if (starting.spend > 0 && starting.quarterStart && startingByQuarter[starting.quarterStart] == null) {
    startingByQuarter[starting.quarterStart] = starting.spend;
  }
  return findCrossedMilestoneQuartersPerQuarter(transactions, card?.id, getParams, asOfDate, startingByQuarter).map((q) => ({
    date: getQuarterlyMilestoneCreditDate(card, q.quarterEnd),
    amount: q.amount,
    quarterStart: q.quarterStart,
    quarterEnd: q.quarterEnd,
  }));
}

// Total milestone bonus earned across every quarter that crossed target, up
// to `asOfDate` - regardless of whether each one's credit date has actually
// arrived yet (see computeQuarterlyMilestoneLumps for that split). Doesn't
// need the card (no date to compute), just the cardId - kept as its own
// function since callers that just want "has this been earned" (e.g. the
// milestone progress bar) shouldn't have to sum lumps themselves.
export function computeQuarterlyMilestoneBonusEarned(transactions, cardId, target, bonus, asOfDate, starting = {}) {
  return findCrossedMilestoneQuarters(transactions, cardId, target, bonus, asOfDate, starting)
    .reduce((sum, q) => sum + q.amount, 0);
}

// The annual fee-waiver/bonus milestone runs on the card's own 12-month
// renewal cycle, not the calendar year - anchorMonth is the month (1-12) it
// starts on each year, defaulting to January for cards that haven't set one.
export function getAnnualMilestoneWindow(anchorMonth, dateStr) {
  const anchor = anchorMonth || 1;
  const [y, m] = dateStr.split('-').map(Number);
  const startY = m >= anchor ? y : y - 1;
  return {
    periodStart: `${startY}-${pad2(anchor)}-01`,
    periodEnd: `${startY + 1}-${pad2(anchor)}-01`,
  };
}

// How much room is left in each capped category/pool for the period
// containing `today` - lets the UI show "SmartBuy: 4,200 of 10,000 pts used
// this month" directly, instead of the cap only being visible indirectly
// when a transaction unexpectedly earns less than its raw rate would give.
function computeDinersCapStatus(params, cardTransactions, currentCycleTxns, today) {
  const results = [];
  for (const c of params.categories || []) {
    const scope = c.capScope || 'calendar_month';
    const limits = [];
    if (c.capAmount != null) limits.push({ amount: c.capAmount, period: c.capPeriod === 'day' ? 'day' : 'month' });
    if (c.monthlyCapAmount != null) limits.push({ amount: c.monthlyCapAmount, period: 'month' });
    for (const [index, limit] of limits.entries()) {
      // A day cap is always unambiguous (a day never spans two cycles). A
      // statement_cycle-scoped month cap reads the open cycle only, matching
      // what the ledger itself resets with each statement for that category.
      const periodTxns =
        limit.period === 'day'
          ? cardTransactions.filter((t) => t.date === today)
          : scope === 'statement_cycle'
            ? currentCycleTxns
            : cardTransactions.filter((t) => getMonthKey(t.date) === getMonthKey(today));
      const { perTransaction } = computeDinersCycleReward(params, periodTxns);
      // capCounted is the accelerated part only for a capBasis 'accelerated'
      // category (SmartBuy), and the full earned amount for everything else.
      const earned = perTransaction.filter((p) => p.categoryKey === c.key).reduce((s, p) => s + p.capCounted, 0);
      results.push({
        key: index === 0 ? c.key : `${c.key}-monthly`,
        label: c.label,
        capAmount: limit.amount,
        capPeriod: limit.period,
        earned,
        remaining: Math.max(0, limit.amount - earned),
        unit: 'points',
      });
    }
  }
  return results;
}

function computeHsbcLiveCapStatus(params, cardTransactions, currentCycleTxns, today) {
  if (params.bonusMonthlyCap == null) return [];
  const scope = params.bonusCapScope || 'calendar_month';
  const periodTxns = scope === 'statement_cycle' ? currentCycleTxns : cardTransactions.filter((t) => getMonthKey(t.date) === getMonthKey(today));
  const { bonusEarned } = computeHsbcCycleReward(params, periodTxns);
  return [{
    key: 'bonus',
    label: 'Bonus category cashback',
    capAmount: params.bonusMonthlyCap,
    capPeriod: scope === 'statement_cycle' ? 'cycle' : 'month',
    earned: bonusEarned,
    remaining: Math.max(0, params.bonusMonthlyCap - bonusEarned),
    unit: 'inr',
  }];
}

// SBI's caps run per billing cycle, not calendar month, so this reads the
// current cycle's transactions rather than a calendar-month slice.
function computeSbiCapStatus(params, currentCycleTxns) {
  const results = [];
  const { onlineTotal, offlineTotal } = computeSbiCycleReward(params, currentCycleTxns);
  if (params.onlineCycleCap != null) {
    results.push({
      key: 'online', label: 'Online cashback', capAmount: params.onlineCycleCap, capPeriod: 'cycle',
      earned: onlineTotal, remaining: Math.max(0, params.onlineCycleCap - onlineTotal), unit: 'inr',
    });
  }
  if (params.offlineCycleCap != null) {
    results.push({
      key: 'offline', label: 'Offline cashback', capAmount: params.offlineCycleCap, capPeriod: 'cycle',
      earned: offlineTotal, remaining: Math.max(0, params.offlineCycleCap - offlineTotal), unit: 'inr',
    });
  }
  return results;
}

function computeHsbcPremierCapStatus(params, cardTransactions, currentCycleTxns, today) {
  const results = [];
  const cappedScope = params.categoryCapScope || 'calendar_month';
  const travelScope = params.travelBonusCapScope || 'calendar_month';
  if (params.categoryMonthlyCap != null) {
    const periodTxns = cappedScope === 'statement_cycle' ? currentCycleTxns : cardTransactions.filter((t) => getMonthKey(t.date) === getMonthKey(today));
    const monthSpend = periodTxns.filter((t) => t.category === 'capped_category').reduce((s, t) => s + t.amount, 0);
    results.push({
      key: 'capped_category', label: 'Capped-category spend', capAmount: params.categoryMonthlyCap, capPeriod: 'month',
      earned: monthSpend, remaining: Math.max(0, params.categoryMonthlyCap - monthSpend), unit: 'inr',
    });
  }
  if (params.travelBonusMonthlyCap != null) {
    const periodTxns = travelScope === 'statement_cycle' ? currentCycleTxns : cardTransactions.filter((t) => getMonthKey(t.date) === getMonthKey(today));
    const monthTxns = periodTxns.filter((t) => t.category === 'travel_bonus');
    // The limit counts accelerated points only (base is always earned), so
    // read what each booking charged it, not the bookings' total points.
    const { perTransaction } = computeHsbcPremierCycleReward(params, monthTxns);
    const accelerated = perTransaction.reduce((s, p) => s + p.capCounted, 0);
    results.push({
      key: 'travel_bonus', label: 'Travel with Points', capAmount: params.travelBonusMonthlyCap, capPeriod: 'month',
      earned: accelerated, remaining: Math.max(0, params.travelBonusMonthlyCap - accelerated), unit: 'points',
    });
  }
  return results;
}

// Single entry point the UI calls - dispatches on the card's strategy so
// callers never need a switch of their own. `cardTransactions` is every
// transaction ever logged for the card (used for calendar-month/day caps);
// `currentCycleTxns` is just the open billing cycle (used for per-cycle
// caps like SBI's). Returns [] for strategies with no hard cap to track
// (e.g. SuperMoney's bonus pool, which is capped by the base pool itself
// rather than a fixed ceiling).
export function computeCardCapStatus(card, cardTransactions, currentCycleTxns, today) {
  const params = resolveCardParams(card, today);
  switch (card?.rewardStrategy) {
    case 'hdfc_diners_slab_milestone':
      return computeDinersCapStatus(params, cardTransactions, currentCycleTxns, today);
    case 'hsbc_tiered_cashback_aggregate':
      return computeHsbcLiveCapStatus(params, cardTransactions, currentCycleTxns, today);
    case 'sbi_two_channel_cashback':
      return computeSbiCapStatus(params, currentCycleTxns);
    case 'hsbc_premier_flat_capped':
      return computeHsbcPremierCapStatus(params, cardTransactions, currentCycleTxns, today);
    default:
      return [];
  }
}

// Lets a specific transaction's earned reward be corrected by hand (e.g.
// the bank credited something different than the formula predicts, or a
// case the formula doesn't model like a refund) without losing the
// formula's own workings for everything else. Only recomputes the total
// when at least one override is actually present, so an untouched card's
// totals stay the pure formula result.
//
// HSBC Live+ (hsbc_tiered_cashback_aggregate) needs different handling here:
// its perTransaction.estimated is explicitly illustrative only (the real
// earn is a monthly-aggregate calculation with its own cap - see
// computeHsbcCycleReward), so summing it in like every other strategy's
// authoritative perTransaction.earned would silently swap the correct
// capped total for a sum of estimates that ignores the cap. Instead, the
// aggregate is recomputed on just the non-overridden transactions (so the
// cap still applies correctly to whatever's left) and the override values
// are added on top, since the user is supplying a known real figure for
// those, not asking the formula to guess.
// `ctx` (optional) is only used for the HSBC Live+ branch below, and only
// when the caller wants its calendar-month bonus cap carried the same way
// computeCardRewardLedger carries every other cycle's - see
// computeDinersCycleReward's note on `ctx`.
export function applyRewardOverrides(cycleReward, transactions, card, asOfDate, ctx) {
  const overrides = new Map(
    transactions.filter((t) => t.rewardOverride != null).map((t) => [t.id, t.rewardOverride]),
  );
  if (overrides.size === 0) return cycleReward;

  if (card?.rewardStrategy === 'hsbc_tiered_cashback_aggregate') {
    const params = resolveCardParams(card, asOfDate ?? todayISO());
    const nonOverridden = transactions.filter((t) => !overrides.has(t.id));
    const recomputed = computeHsbcCycleReward(params, nonOverridden, ctx);
    const overrideTotal = [...overrides.values()].reduce((sum, v) => sum + v, 0);
    // A line you did not override is explained against the pool WITHOUT the overridden ones, which is
    // the figure that actually counts.
    const recomputedById = new Map(recomputed.perTransaction.map((p) => [p.id, p]));
    const perTransaction = cycleReward.perTransaction.map((p) => {
      const override = overrides.get(p.id);
      return override != null ? { ...p, earned: override, overridden: true, calculated: p.estimated ?? p.earned } : recomputedById.get(p.id) || p;
    });
    return { ...cycleReward, perTransaction, statement: recomputed.statement ?? cycleReward.statement, totalReward: recomputed.totalReward + overrideTotal };
  }

  let totalReward = 0;
  const perTransaction = cycleReward.perTransaction.map((p) => {
    const override = overrides.get(p.id);
    const value = override != null ? override : (p.earned ?? p.estimated ?? 0);
    totalReward += value;
    return override != null ? { ...p, earned: value, overridden: true, calculated: p.earned ?? p.estimated ?? 0 } : p;
  });
  return { ...cycleReward, perTransaction, totalReward };
}

// "How was this line's reward worked out" as plain sentences, for the Cards screen. Only HSBC
// (Premier points, Live+ cashback) carry a `detail`, because only they depend on other lines: Premier
// carries a sub-₹100 leftover from line to line and has monthly limits; Live+ shares one bonus cap
// across the statement. Returns [] for anything else. `unit` is 'points' or 'inr'.
// Plain sentences for one HDFC Diners line: the slab, the category multiplier, each cap in the order
// it is checked, the statement limit, and when the points actually land.
function describeDinersLine(d, earned) {
  const money = (n) => formatCurrency(n);
  const pts = (n) => `${Math.round(n).toLocaleString('en-IN')} pts`;
  const lines = [];
  const perUnit = `${d.pointsPerUnit} pts per full ${money(d.unitAmount)}`;
  if (d.kind === 'refund') {
    lines.push(`Refund of ${money(Math.abs(d.amount))}: ${money(Math.abs(d.amount))} ÷ ${money(d.unitAmount)} (whole units, rounded toward zero) × ${d.pointsPerUnit} = ${pts(Math.abs(d.basePoints))}${d.multiplier !== 1 ? ` × ${d.multiplier} for ${d.categoryLabel}` : ''}, taken back - never more than that month and category actually earned.`);
    lines.push(`Net effect on the statement: ${earned >= 0 ? '+' : '−'}${pts(Math.abs(earned))}.`);
  } else {
    lines.push(`${d.categoryLabel}: ${perUnit}. ${money(d.amount)} holds ${d.units} full ${money(d.unitAmount)} → ${d.units} × ${d.pointsPerUnit} = ${pts(d.basePoints)}.`);
    if (d.leftover > 0) lines.push(`The ${money(d.leftover)} left over after the last full ${money(d.unitAmount)} earns nothing - Diners does not carry it to the next purchase.`);
    if (d.accelerated) {
      lines.push(`${d.categoryLabel} ×${d.multiplier}: the ${pts(d.basePoints)} base is always earned; the extra ${pts(d.beforeCaps)} (${d.basePoints} × ${d.multiplier - 1}) is the part the monthly limit applies to.`);
    } else if (d.multiplier !== 1) {
      lines.push(`${d.categoryLabel} ×${d.multiplier}: ${pts(d.basePoints)} × ${d.multiplier} = ${pts(d.beforeCaps)}.`);
    }
    if (d.capLimit != null) {
      const period = d.capPeriod === 'day' ? 'today' : 'this month';
      lines.push(`${d.categoryLabel} limit: ${pts(d.capUsedBefore)} of ${pts(d.capLimit)} already used ${period}${d.accelerated ? ' (extra points only)' : ''}.`);
    }
    if (d.monthlyCapLimit != null) lines.push(`Monthly limit: ${pts(d.monthlyCapUsedBefore)} of ${pts(d.monthlyCapLimit)} already used this month.`);
    if (d.afterCaps < d.beforeCaps + (d.accelerated ? d.basePoints : 0)) {
      lines.push(`The limit cut this line from ${pts(d.beforeCaps + (d.accelerated ? d.basePoints : 0))} to ${pts(d.afterCaps)}.`);
    }
    if (d.cycleCap != null && earned < d.afterCaps) {
      lines.push(`Statement limit ${pts(d.cycleCap)}: ${pts(d.cycleUsedBefore)} already earned before this line, so it counts ${pts(earned)}.`);
    }
    lines.push(`Counted: ${pts(earned)}.`);
  }
  if (d.creditDate) {
    const [y, m, day] = d.creditDate.split('-');
    lines.push(`Grocery points for the whole month arrive together on ${Number(day)} ${formatMonthLabel(`${y}-${m}`)}, not with the statement.`);
  }
  return lines;
}

export function describeRewardCalculation(perTxn, unit = 'points', statement = null) {
  if (!perTxn) return [];
  const money = (n) => formatCurrency(n);
  const pts = (n) => `${Math.round(n).toLocaleString('en-IN')} pts`;
  const lines = [];
  if (perTxn.overridden) {
    lines.push(`You set this line to ${unit === 'points' ? pts(perTxn.earned) : money(perTxn.earned)}${perTxn.calculated != null ? `; the calculation gave ${unit === 'points' ? pts(perTxn.calculated) : money(perTxn.calculated)}` : ''}.`);
  }
  const d = perTxn.detail;
  if (!d) return lines;
  const round2 = (n) => Math.round(n * 100) / 100;
  switch (d.kind) {
    case 'fuel':
      lines.push('Fuel earns no points.');
      break;
    case 'refund':
      if (d.unitAmount != null) {
        lines.push(...describeDinersLine(d, perTxn.earned));
        break;
      }
      lines.push(`Refund: ${money(Math.abs(d.amount))} ÷ ₹100 (whole units, rounded toward zero) × ${d.baseRate} = ${pts(Math.abs(d.basePoints))} taken back. The leftover pool is not touched.`);
      if (d.acceleratedBack) lines.push(`The Travel with Points extra comes back too: ${pts(Math.abs(d.acceleratedBack))}, limited to what that month actually earned.`);
      break;
    case 'regular':
    case 'capped':
    case 'travel': {
      if (d.carryIn > 0) lines.push(`Left over from before: ${money(d.carryIn)} (from the line before, or the previous statement)`);
      if (d.kind === 'capped') {
        const used = d.cappedUsedBefore ?? 0;
        const over = round2(d.amount - d.eligibleAmount);
        lines.push(
          `Capped category: ${money(used)}${d.cappedLimit != null ? ` of ${money(d.cappedLimit)}` : ''} already used this month. ${money(d.eligibleAmount)} of this line earns points${over > 0 ? `; the other ${money(over)} is past the limit and earns nothing` : ''}.`,
        );
      }
      lines.push(`This line: ${money(d.amount)}${d.carryIn > 0 ? ` → together ${money(d.total ?? d.carryIn + d.eligibleAmount)}` : ''}`);
      lines.push(`Every full ₹100 earns ${d.baseRate} pts: ${d.units} × ${d.baseRate} = ${pts(d.basePoints)}.`);
      if (d.kind === 'travel') {
        lines.push(
          `Travel with Points ×${d.multiplier}: ${pts(d.acceleratedRaw)} extra on this booking alone, ${pts(d.acceleratedCounted)} counted${d.travelLimit != null ? ` (this month ${pts(d.travelUsedBefore)} of ${pts(d.travelLimit)} used before)` : ''}.`,
        );
      }
      lines.push(`Left over, carried forward: ${money(d.carryOut)}`);
      break;
    }
    case 'excluded':
      if (d.unitAmount != null) {
        lines.push(`${d.categoryLabel}: earns no points.`);
        break;
      }
      lines.push(unit === 'points' ? 'This category earns no points.' : 'Marked excluded: earns nothing.');
      break;
    case 'below_min':
      lines.push(`Under ${money(d.minTransaction)}: Axis pays nothing on a purchase this small.`);
      break;
    case 'base_pool':
    case 'bonus_pool': {
      const pool = d.kind === 'bonus_pool' ? `${d.rate}% pool (super.money UPI)` : `${d.rate}% pool`;
      lines.push(
        d.refund
          ? `Refund: ${d.rate}% of ${money(Math.abs(d.amount))} = ${money(Math.abs(round2(d.raw)))}, rounded toward zero, comes back out of the ${pool}.`
          : `${pool}: ${d.rate}% of ${money(d.amount)} = ${money(round2(d.raw))}, rounded down to ${money(d.earned)}.`,
      );
      break;
    }
    case 'diners':
      lines.push(...describeDinersLine(d, perTxn.earned));
      break;
    case 'bonus': {
      const capText = d.cap != null ? ` The statement's bonus limit is ${money(d.cap)}; the lines before this one used ${money(round2(d.capUsedBefore))}.` : '';
      if (d.amount < 0) {
        lines.push(`Refund: takes back ${money(Math.abs(round2(d.raw)))} of bonus (${d.rate}% of ${money(Math.abs(d.amount))}), never more than the statement has earned so far.`);
      } else {
        lines.push(`Bonus tier: ${d.rate}% of ${money(d.amount)} = ${money(round2(d.raw))}.${capText} Counted: ${money(round2(d.counted))}${d.counted < d.raw ? ' (the limit cut it)' : ''}.`);
      }
      break;
    }
    case 'international':
      lines.push('International spend: HSBC pays no cashback on these (from 26 July 2026).');
      break;
    case 'base':
      lines.push(`Everything else earns ${d.rate}%: ${d.rate}% of ${money(d.amount)} = ${money(round2(d.raw))}, no limit.`);
      break;
    default:
      break;
  }
  if (statement && statement.dualPool) {
    const extra = statement.bonusRawTotal > statement.bonusCap
      ? ` The ${statement.bonusRate}% pool can't be bigger than the ${statement.baseRate}% pool (with a ${money(statement.bonusFloor)} minimum), so ${money(statement.bonusRawTotal - statement.bonusFinal)} of it is cut.`
      : '';
    lines.push(
      `Statement total: ${statement.baseRate}% pool ${money(statement.baseTotal)} + ${statement.bonusRate}% pool ${money(statement.bonusRawTotal)} (limit ${money(statement.bonusCap)}) → ${money(statement.baseTotal + statement.bonusFinal)}.${extra}`,
    );
  } else if (statement && statement.bonusRate != null) {
    lines.push(
      `Statement total: bonus ${statement.bonusRate}% of ${money(statement.eligibleSum)} = ${money(statement.bonusRaw)}${statement.cap != null ? `, limited to ${money(statement.cap)}` : ''} → ${money(statement.bonusEarned)}; the rest ${money(statement.baseSum)} × ${statement.baseRate}% = ${money(statement.baseEarned)}. HSBC rounds once on these totals, so lines can differ by a rupee.`,
    );
  }
  return lines;
}

function addDaysISO(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function firstOfNextMonth(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, m, 1);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-01`;
}

// The day a closed billing cycle's reward lands in the account - see
// CARD_CREDIT_TIMING for each card's rule.
export function getRewardCreditDate(card, cycleEnd) {
  const timing = CARD_CREDIT_TIMING[card?.rewardStrategy] || { basis: 'statement', offsetDays: 0 };
  if (timing.basis === 'day_of_next_month') {
    const [y, m] = cycleEnd.split('-').map(Number);
    const nextMonth = new Date(y, m, 1);
    return `${nextMonth.getFullYear()}-${pad2(nextMonth.getMonth() + 1)}-${pad2(timing.day)}`;
  }
  const base = timing.basis === 'next_statement' ? getCardCycleForDate(cycleEnd, card?.billingCycleDay ?? 1).cycleEnd : cycleEnd;
  return addDaysISO(base, timing.offsetDays || 0);
}

// Cards whose statement total is rounded to a whole rupee: the sub-rupee
// difference (+0.10 when 9,900.10 becomes 9,900; -0.10 when 9,900.90
// becomes 9,901) carries into the next statement rather than disappearing.
const CARD_STATEMENT_ROUNDED = new Set(['hdfc_diners_slab_milestone']);

// Everything a card has earned, split into what has actually been credited
// by `today` and what is still pending (with the date it will land). Works
// cycle by cycle - never pooling a whole history into one cycle's caps -
// and works out each statement's (possibly rounded) bill.
// Most rewards land on a card-specific day around the statement; Diners'
// grocery points are the exception: a calendar month's worth lands together
// on the 1st of the next month, whichever statement they were spent in.
/**
 * @param {Card} card
 * @param {CardTransaction[]} cardTxns
 * @param {string} [today]
 */
// A cashback card's reward comes back to you as a credit on a later statement
// (e.g. HSBC Live+'s 12 Oct credit lands in the 10 Oct - 10 Nov statement). From
// this date on the app adds that credit to the bill by itself; earlier credits
// were typed in by hand as negative transactions and stay as they are.
export const CASHBACK_CREDIT_LINES_FROM = '2026-10-01';

export function computeCardRewardLedger(card, cardTxns, today = todayISO(), cardBillingCycles = []) {
  const billingDay = card?.billingCycleDay ?? 1;
  const byCycle = new Map();
  for (const t of cardTxns) {
    const { cycleStart, cycleEnd } = getCardCycleForDate(t.date, billingDay);
    if (!byCycle.has(cycleStart)) byCycle.set(cycleStart, { cycleStart, cycleEnd, txns: [] });
    byCycle.get(cycleStart).txns.push(t);
  }

  const cycleRewards = {};
  const cycleBills = {};
  const lumps = [];
  let billCarry = 0;
  let total = 0;
  // From the card's strategy, not the first cycle's result - a points card
  // with no transactions yet read as "Total cashback" in rupees.
  let unit = CARD_REWARD_STRATEGIES.find((s) => s.key === card?.rewardStrategy)?.unit || 'inr';
  // Shared across every cycle below, in date order, so a calendar-month cap
  // (Diners' grocery/utility/insurance/SmartBuy, HSBC Live+'s bonus tier,
  // HSBC Premier's two caps) survives past whichever one cycle it started in
  // - see computeDinersCycleReward's note on `ctx`. Exposed as `capUsage` so
  // the Caps card and the entry-form preview read the exact same running
  // totals the ledger itself used, instead of a separate recomputation that
  // could (and did) disagree with it.
  const ctx = {};
  for (const cycle of [...byCycle.values()].sort((a, b) => a.cycleStart.localeCompare(b.cycleStart))) {
    // For an HSBC Live+ cycle with overrides, applyRewardOverrides below is
    // the one that mutates the shared ctx (from just the non-overridden
    // transactions, which is the figure that actually counts) - so this
    // first pass gets a disposable ctx instead of the real one, or the
    // overridden transactions' amounts would land in the shared calendar-
    // month bucket twice.
    const hasHsbcOverrides =
      card?.rewardStrategy === 'hsbc_tiered_cashback_aggregate' && cycle.txns.some((t) => t.rewardOverride != null);
    const raw = computeCardCycleReward(card, cycle.txns, cycle.cycleStart, hasHsbcOverrides ? {} : ctx);
    const adjusted = applyRewardOverrides(raw, cycle.txns, card, cycle.cycleStart, ctx);
    cycleRewards[cycle.cycleStart] = adjusted;
    // The statement total, carrying the sub-rupee difference forward if this
    // card's statements are rounded to whole rupees.
    const rawTotal = Math.round((cycle.txns.reduce((sum, t) => sum + chargedOf(t), 0) + billCarry) * 100) / 100;
    if (CARD_STATEMENT_ROUNDED.has(card?.rewardStrategy)) {
      const statement = Math.round(rawTotal);
      cycleBills[cycle.cycleStart] = { rawTotal, carryIn: billCarry, statement, carryOut: Math.round((rawTotal - statement) * 100) / 100 };
      billCarry = cycleBills[cycle.cycleStart].carryOut;
    } else {
      cycleBills[cycle.cycleStart] = { rawTotal, carryIn: 0, statement: rawTotal, carryOut: 0 };
    }
    unit = adjusted.unit || unit;
    total += adjusted.totalReward;

    let separate = 0;
    if (card?.rewardStrategy === 'hdfc_diners_slab_milestone') {
      const params = resolveCardParams(card, cycle.cycleStart);
      const monthlyCredit = new Set((params.categories || []).filter((c) => c.creditOn === 'first_of_next_month').map((c) => c.key));
      const byMonth = {};
      for (const p of adjusted.perTransaction) {
        if (p.overridden || !monthlyCredit.has(p.categoryKey)) continue;
        const txn = cycle.txns.find((t) => t.id === p.id);
        if (!txn) continue;
        byMonth[getMonthKey(txn.date)] = (byMonth[getMonthKey(txn.date)] || 0) + p.earned;
      }
      for (const [monthKey, amount] of Object.entries(byMonth)) {
        // Negative too: a grocery refund was taken off the statement lump but
        // never added back here, so credited ran ahead of the total.
        if (amount !== 0) lumps.push({ date: firstOfNextMonth(monthKey), amount, kind: 'grocery', label: `Grocery points (${formatMonthLabel(monthKey)})`, cycleStart: cycle.cycleStart });
        separate += amount;
      }
    }
    // `cycleTotal` and `separate` let a confirmed amount (the bank's figure for the
    // whole statement) be applied to just this statement-date part - see
    // applyConfirmedRewards.
    lumps.push({
      date: getRewardCreditDate(card, cycle.cycleEnd),
      amount: adjusted.totalReward - separate,
      kind: 'statement',
      cycleStart: cycle.cycleStart,
      cycleEnd: cycle.cycleEnd,
      separate,
      cycleTotal: adjusted.totalReward,
    });
  }

  // Quarterly milestone bonuses (e.g. Diners' 10,000 pts at ₹4L/quarter)
  // aren't tied to any one billing cycle's earn math, so they're swept in as
  // their own lumps here rather than inside the cycle loop above - evaluated
  // per quarter using the rules in effect for each quarter, so a later rule
  // change never erases an earlier quarter's bonus.
  const starting = {
    spend: card?.quarterlyMilestoneStartingSpend || 0,
    quarterStart: card?.quarterlyMilestoneStartingQuarter || null,
  };
  const milestoneLumps = computeQuarterlyMilestoneLumps(card, cardTxns, null, null, today, starting);
  for (const m of milestoneLumps) {
    lumps.push({ date: m.date, amount: m.amount, kind: 'milestone', label: 'Quarterly milestone bonus' });
    total += m.amount;
  }

  // The bank's cashback comes off a later statement: put each statement's reward
  // (your confirmed figure once you've entered it, else the expected one) on the
  // bill of the cycle that contains its credit date - even a cycle with no
  // transactions yet. Rupee cashback cards only; points never come back as a credit.
  const cashbackCredits = [];
  if (unit === 'inr' && !isStatementOnlyCard(card)) {
    for (const l of lumps) {
      // Only a statement that has closed: the open cycle's reward is still moving.
      if (l.kind !== 'statement' || l.date < CASHBACK_CREDIT_LINES_FROM || l.cycleEnd > today) continue;
      const record = findCycleRecord(cardBillingCycles, card?.id, l.cycleStart);
      const confirmed = record?.pointsConfirmedAt != null && record.actualRewardCredited != null;
      const amount = confirmed ? Math.round((Number(record.actualRewardCredited) - (l.separate || 0)) * 100) / 100 : l.amount;
      if (!amount) continue;
      const landsIn = getCardCycleForDate(l.date, billingDay);
      cashbackCredits.push({
        date: l.date,
        amount,
        confirmed,
        sourceCycleStart: l.cycleStart,
        sourceCycleEnd: l.cycleEnd,
        cycleStart: landsIn.cycleStart,
        cycleEnd: landsIn.cycleEnd,
      });
      const bill = cycleBills[landsIn.cycleStart] || { rawTotal: 0, carryIn: 0, statement: 0, carryOut: 0 };
      const round2 = (n) => Math.round(n * 100) / 100;
      cycleBills[landsIn.cycleStart] = {
        ...bill,
        rawTotal: round2(bill.rawTotal - amount),
        statement: round2(bill.statement - amount),
        cashbackCredit: round2((bill.cashbackCredit || 0) + amount),
      };
    }
  }

  const credited = lumps.filter((l) => l.date <= today).reduce((sum, l) => sum + l.amount, 0);
  const pendingByDate = {};
  for (const l of lumps) {
    if (l.date > today && l.amount !== 0) pendingByDate[l.date] = (pendingByDate[l.date] || 0) + l.amount;
  }
  const pending = Object.entries(pendingByDate)
    .map(([date, amount]) => ({ date, amount }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return { total, credited, pending, cycleRewards, cycleBills, unit, capUsage: ctx, lumps, cashbackCredits };
}

export const CREDIT_CARDS_KEY = 'splitkhata_credit_cards';
export const CARD_TRANSACTIONS_KEY = 'splitkhata_card_transactions';
export const CARD_BILLING_CYCLES_KEY = 'splitkhata_card_billing_cycles';

export function getCreditCards() {
  const raw = getItem(CREDIT_CARDS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setCreditCards(cards) {
  setItem(CREDIT_CARDS_KEY, JSON.stringify(cards || []));
}

export function getCardTransactions() {
  const raw = getItem(CARD_TRANSACTIONS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setCardTransactions(transactions) {
  setItem(CARD_TRANSACTIONS_KEY, JSON.stringify(transactions || []));
}

// Billing-cycle confirmation records, keyed by `${cardId}|${cycleStart}` -
// only cycles someone has actually confirmed or archived exist here; an
// unconfirmed cycle simply has no entry and is computed live from
// transactions until it does.
export function getCardBillingCycles() {
  const raw = getItem(CARD_BILLING_CYCLES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setCardBillingCycles(cycles) {
  setItem(CARD_BILLING_CYCLES_KEY, JSON.stringify(cycles || []));
}

// The saved bill/reward confirmation for a statement cycle. Looked up by the exact
// cycle start; failing that, by a cycle starting within a day of it, so moving a
// card's billing day by one (statement date 10th -> cycle starting the 11th) keeps
// what was already confirmed instead of orphaning it. Cycles are about a month
// apart, so one day of slack can never pick the neighbouring statement.
export function findCycleRecord(cardBillingCycles, cardId, cycleStart) {
  const records = (cardBillingCycles || []).filter((c) => c.cardId === cardId);
  const exact = records.find((c) => c.cycleStart === cycleStart);
  if (exact) return exact;
  return records.find((c) => c.cycleStart && Math.abs(daysBetweenISO(c.cycleStart, cycleStart)) <= 1) || null;
}

export function getCardBillingCycleKey(cardId, cycleStart) {
  return `${cardId}|${cycleStart}`;
}

// --- Statement summaries (shadow phase) ---
// Each closed statement's headline numbers, saved so a later version can show old
// statements without loading all their transactions (see docs/PROJECT_RULES.md). For now
// they are only WRITTEN and checked - nothing displays them. A summary is only as good as
// its fingerprint: a statement's numbers depend on every earlier statement too (caps and the
// Diners slab remainder carry over, a confirmed cashback lands on the next bill), so the
// fingerprint chains: each statement's hash includes the one before it, the card's rules and
// the fields of its own transactions that feed the maths. Editing an old transaction changes
// its fingerprint and every later one.
export const STATEMENT_SUMMARY_ENGINE = 1; // bump when the reward/bill maths changes meaning

// 32-bit FNV-1a, as 8 hex digits - enough to tell "same inputs" from "changed", not for security.
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function computeStatementSummaries(card, cardTxns, today = todayISO(), cardBillingCycles = []) {
  if (!card || isStatementOnlyCard(card)) return [];
  const day = card.billingCycleDay ?? 1;
  const ledger = computeCardRewardLedger(card, cardTxns, today, cardBillingCycles);
  const closed = groupTransactionsByCycle(cardTxns, day, today)
    .filter((g) => g.status === 'closed')
    .sort((a, b) => a.cycleStart.localeCompare(b.cycleStart));
  let chain = hashString(JSON.stringify([STATEMENT_SUMMARY_ENGINE, card.rewardStrategy, day, card.strategyParamsHistory || null]));
  const round2 = (n) => Math.round(n * 100) / 100;
  return closed.map((g) => {
    const txns = [...g.txns]
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))
      .map((t) => [t.id, t.amount, t.date, t.channel ?? null, t.category ?? null, t.isBonusEligible ?? null, t.rewardOverride ?? null, t.travelMultiplier ?? null, t.pointsRedeemed ?? null, Boolean(t.forex), ...(feesOf(t) ? [feesOf(t)] : [])]);
    const record = findCycleRecord(cardBillingCycles, card.id, g.cycleStart);
    const confirmed = record ? [record.actualRewardCredited ?? null, record.pointsConfirmedAt != null] : null;
    chain = hashString(`${chain}|${g.cycleStart}|${JSON.stringify(txns)}|${JSON.stringify(confirmed)}`);
    const result = ledger.cycleRewards[g.cycleStart];
    return {
      cardId: card.id,
      cycleStart: g.cycleStart,
      cycleEnd: g.cycleEnd,
      unit: result?.unit ?? ledger.unit,
      txnCount: g.txns.length,
      spend: round2(g.txns.reduce((sum, t) => sum + t.amount, 0)),
      bill: round2(ledger.cycleBills[g.cycleStart]?.statement ?? 0),
      reward: round2(result?.totalReward ?? 0),
      fingerprint: chain,
    };
  });
}

// What to write, and what is wrong. `toWrite`: summaries missing, out of date (fingerprint
// changed) or different. `drift`: same fingerprint but different numbers - the maths gave a
// different answer for identical inputs, which means a dependency the fingerprint does not cover.
export function diffStatementSummaries(live, stored) {
  const key = (x) => `${x.cardId}|${x.cycleStart}`;
  const byKey = new Map((stored || []).map((x) => [key(x), x]));
  const same = (a, b) => ['txnCount', 'spend', 'bill', 'reward'].every((f) => Math.abs((a[f] ?? 0) - (b[f] ?? 0)) < 0.005);
  const toWrite = [];
  const drift = [];
  for (const item of live) {
    const old = byKey.get(key(item));
    if (!old || old.fingerprint !== item.fingerprint) toWrite.push(item);
    else if (!same(old, item)) {
      toWrite.push(item);
      drift.push({ live: item, stored: old });
    }
  }
  return { toWrite, drift };
}

// --- Export / backup ---
// Years of two people's financial history live only in this app's database,
// with no way to get it back out - this is the escape hatch. A generic
// union-of-keys serializer (rather than a hand-picked column list per entity
// type) so a field added to an entry/transaction shape later shows up in the
// export automatically instead of silently being left out.
function csvCell(value) {
  if (value == null) return '';
  const str = Array.isArray(value) ? value.join(';') : typeof value === 'object' ? JSON.stringify(value) : String(value);
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function toCsv(rows, preferredColumns = []) {
  if (!rows || rows.length === 0) return '';
  const keySet = new Set();
  rows.forEach((row) => Object.keys(row).forEach((key) => keySet.add(key)));
  const remaining = [...keySet].filter((key) => !preferredColumns.includes(key)).sort();
  const columns = [...preferredColumns.filter((key) => keySet.has(key)), ...remaining];
  const lines = [columns.map(csvCell).join(',')];
  rows.forEach((row) => lines.push(columns.map((col) => csvCell(row[col])).join(',')));
  return lines.join('\n');
}

export const LEDGER_CSV_COLUMNS = [
  'date',
  'ledger',
  'tripName',
  'category',
  'amount',
  'localAmount',
  'localCurrency',
  'payer',
  'splitType',
  'owedBy',
  'splitAmong',
  'splitShares',
  'splitMode',
  'paymentMethod',
  'note',
  'rewardPoints',
  'isWithdrawal',
  'isTripRollup',
  'cardTransactionId',
  'id',
];

export const CARD_TRANSACTION_CSV_COLUMNS = [
  'date',
  'cardName',
  'amount',
  'category',
  'channel',
  'isBonusEligible',
  'rewardOverride',
  'rewardPoints',
  'pointsRedeemed',
  'note',
  'id',
];

// A full JSON dump of every collection - the closest thing to "everything,
// in case the app or this Firestore project ever goes away." Deliberately
// excludes pinConfig (a PIN hash isn't financial data worth exporting, and
// shipping it out in a downloadable file is a needless exposure).
export function buildFullBackupJson(data) {
  return JSON.stringify({ exportedAt: new Date().toISOString(), schemaVersion: 1, ...data }, null, 2);
}

// One-time "most used first" ordering for the category and payment-method
// lists: count how often each name was used, then sort by that, keeping the
// existing order for ties and for names that were never used.
export function countUsage(entries, keyOf) {
  const counts = new Map();
  for (const e of entries) {
    if (!e || e.splitType === 'settlement' || e.isTripRollup || isWithdrawalEntry(e)) continue;
    const key = keyOf(e);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

export function rankByUsage(items, counts, keyOfItem) {
  return items
    .map((item, index) => ({ ...item, count: counts.get(keyOfItem(item)) || 0, index }))
    .sort((a, b) => b.count - a.count || a.index - b.index)
    .map(({ index, ...rest }) => rest);
}
