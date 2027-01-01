// JSDoc-only type definitions (D-2) - no runtime code. These document the
// three core Firestore-backed shapes the app passes around everywhere:
// ledger entries, credit cards, and card transactions. Reference a type from
// another file with `@typedef {import('./types').Entry} Entry` (or the
// relative path from that file), then use it in `@param`/`@returns` JSDoc.
// Kept intentionally loose (mostly optional fields) to match reality: a
// Firestore doc only ever has the fields it was written with, and years of
// schema evolution (see resolveCardParams, getQuarterStartingSpend, etc.)
// mean older docs are legitimately missing newer fields.

/**
 * A row in the `expenses` collection - a single ledger entry, on either the
 * household or a trip's travel ledger.
 * @typedef {Object} Entry
 * @property {string} [id]
 * @property {number} amount
 * @property {string} payer
 * @property {string} category
 * @property {boolean} split
 * @property {'shared'|'owed'|'personal'|'custom'|'settlement'} splitType
 * @property {string|null} [owedBy] - only for splitType 'owed'
 * @property {string[]|null} [splitAmong] - a subset of members, for splitType 'shared'; null = everyone
 * @property {boolean|null} [splitAll] - the even split was between everyone, with their names written on it
 * @property {string[]} [notGoing] - not saved: household members left off this entry's trip (see markNotGoing)
 * @property {Object<string, number>|null} [splitShares] - member -> share count, for splitType 'custom'
 * @property {'ratio'|null} [splitMode] - 'ratio' when splitShares were entered as parts (2 and 3) rather than amounts; the maths is identical, this only decides how the form reopens
 * @property {string} [note]
 * @property {string} date - YYYY-MM-DD
 * @property {'household'|'travel'} ledger
 * @property {string|null} [tripId] - set when ledger is 'travel'; the owning Trip's id (P1-4). The real join key - always prefer this over tripName when both are present.
 * @property {string} [tripName] - set when ledger is 'travel'. Legacy join key: entries written before P1-4 may carry only this, never tripId - every tripId-based lookup keeps a tripName fallback for that reason. Never written to new entries; resolve a trip's current name live from the trips collection instead.
 * @property {string|null} [paymentMethod] - a payment instrument's label, or a bare method name for legacy entries
 * @property {string|null} [paymentInstrumentId]
 * @property {string|null} [paymentType] - the resolved instrument's type (see INSTRUMENT_TYPES)
 * @property {number|null} [localAmount] - travel-only, the amount in a local currency of the trip
 * @property {string|null} [localCurrency] - travel-only, which currency localAmount is in; absent means the trip's main currency
 * @property {number|null} [rewardPoints] - travel-only
 * @property {boolean} [isRecurring] - created by a recurring rule, not typed in by hand
 * @property {string} [recurringRuleId] - which rule created this entry, when isRecurring is true
 * @property {string} [installmentGroupId] - links this entry to its siblings, set only when created via "Split across multiple months"
 * @property {number} [installmentIndex] - 1-based position within its installment group
 * @property {number} [installmentCount] - how many installments are in the group
 * @property {string} [deviceName] - who/what device saved this entry
 * @property {{base: number, pct: number|null, markup: number, gst: number, customAmounts?: boolean}|null} [forex] - foreign-card
 *   fees (lib/forex.js). `amount` is then the total charged; `base` is the purchase before fees.
 * @property {string|null} [cardTransactionId] - set when a matching CardTransaction was created alongside this entry
 * @property {boolean} [isTripRollup] - a synthetic household-ledger line representing a trip's net settlement
 * @property {string} [rolledUpEntryId]
 * @property {boolean} [isWithdrawal] - travel-only, an ATM withdrawal entry created by addWithdrawal
 * @property {string|null} [cashMovementId] - set when isWithdrawal is true, the linked cashMovements doc (see addWithdrawal)
 * @property {boolean} [pinned] - floats this entry to the top of EntryList regardless of sort order
 * @property {string[]} [tags] - free-form labels, shown as chips and matched by search
 * @property {*} [createdAt] - a Firestore Timestamp server-side, or an ISO string once read back
 * @property {{currency: string, amount: number}} [exchangedFrom] - a currency exchange: an isWithdrawal entry whose cash
 *   came from this other cash; localAmount / localCurrency are what was received (see tripCash.js)
 */

/**
 * A row in the `trips` collection - one travel trip, owning its own travel-
 * ledger entries and cash movements (joined by tripId, see Entry/CashMovement).
 * @typedef {Object} Trip
 * @property {string} [id]
 * @property {string} name
 * @property {string} currency - the trip's main currency, an ISO-ish code e.g. 'INR', 'USD'
 * @property {string[]} [otherCurrencies] - further currencies used on the trip (see getTripCurrencies)
 * @property {number} [year]
 * @property {string|null} [startDate] - YYYY-MM-DD
 * @property {string|null} [endDate] - YYYY-MM-DD
 * @property {Object<string, number>} [categoryBudgets]
 * @property {string[]} [guests]
 * @property {boolean} [archived] - hidden from TripPicker's default browse list (P1-4); entries/search/export are unaffected
 * @property {string} [rolledUpEntryId] - the household-ledger Entry representing this trip's net settlement, if rolled up
 * @property {number} [rolledUpAmount]
 * @property {string} [rolledUpDebtor]
 * @property {string} [rolledUpCreditor]
 * @property {*} [createdAt] - a Firestore Timestamp server-side, or an ISO string once read back
 */

/**
 * A row in the `cashMovements` collection - a trip's starting cash (see tripCash.js) or an ATM withdrawal.
 * @typedef {Object} CashMovement
 * @property {string} [id] - an 'opening' doc's id is `opening_${tripId}_${currency}`, plus `_${owner}` when it has one (see saveStartingCash)
 * @property {string|null} [tripId] - the owning Trip's id (P1-4). See Entry.tripId for the same legacy-fallback caveat.
 * @property {string} [tripName] - legacy join key, see Entry.tripName
 * @property {'opening'|'withdrawal'} type
 * @property {number} [amount] - opening and withdrawal, in `currency`
 * @property {string} [currency] - absent means the trip's main currency
 * @property {number|null} [rate] - opening: rupees paid for 1 unit; with `owner`, spending it counts as the owner's
 * @property {string|null} [owner] - opening: whose cash it is
 * @property {{tripId: string, tripName: string}|null} [carriedFrom] - opening: the trip whose leftover this is
 * @property {string} [date] - YYYY-MM-DD
 * @property {*} [createdAt] - a Firestore Timestamp server-side, or an ISO string once read back
 */

/**
 * A row in the `creditCards` collection.
 * @typedef {Object} Card
 * @property {string} [id]
 * @property {string} name
 * @property {string} rewardStrategy - a CARD_REWARD_STRATEGIES id (e.g. 'hdfc_diners_slab_milestone')
 * @property {number} billingCycleDay - 1-31, clamped per-month by daysInMonth
 * @property {Array<{effectiveFrom: string, params: Object}>} [strategyParamsHistory] - rule-version history, resolved by date via resolveStrategyParamsForDate
 * @property {Object<string, number>} [quarterlyStartingSpend] - quarterStart ('YYYY-QN') -> starting spend, for a card added mid-quarter
 * @property {Object<string, number>} [annualStartingSpend] - periodStart (YYYY-MM-DD) -> starting spend, for a card added mid-year
 * @property {number} [quarterlyMilestoneStartingSpend] - legacy single-field fallback, see getQuarterStartingSpend
 * @property {string} [quarterlyMilestoneStartingQuarter] - which quarter the legacy field above belongs to
 * @property {number} [annualMilestoneStartingSpend] - legacy single-field fallback, see getAnnualStartingSpend
 * @property {number} [dueDateOffsetDays] - days after a statement closes that its bill is due
 * @property {number} [annualFee] - the card's yearly fee, in rupees
 * @property {string} [renewalDate] - YYYY-MM-DD, the card's fee-year anchor (see computeCardAnnualValue)
 * @property {*} [createdAt] - a Firestore Timestamp server-side, or an ISO string / has a .toDate() once read back
 */

/**
 * A row in the `cardTransactions` collection - one purchase (or refund, as a
 * negative amount) on a tracked card, optionally linked back to the Entry it
 * was created alongside.
 * @typedef {Object} CardTransaction
 * @property {string} [id]
 * @property {string} cardId
 * @property {number} amount - negative for a refund
 * @property {string} date - YYYY-MM-DD
 * @property {string} [description]
 * @property {string|null} [linkedEntryId] - the Entry this was created alongside, if any
 * @property {string} [category] - strategy-specific category key (see CARD_STRATEGY_DEFAULTS), not the Entry's free-text category
 * @property {string} [channel] - strategy-specific, e.g. SBI's 'online'|'offline'
 * @property {boolean} [isBonusEligible] - strategy-specific, e.g. HSBC Live+/SuperMoney bonus pools
 * @property {*} [createdAt] - a Firestore Timestamp server-side, or an ISO string once read back
 */

export {};
