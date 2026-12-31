import { useColorScheme } from 'nativewind';
import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import EditEntryRow from './EditEntryRow';
import EditInstallmentGroupRow from './EditInstallmentGroupRow';
import PickerField from './PickerField';
import { cardShadow } from './Card';
import { notify, confirmAsync } from '../lib/dialogs';
import { deleteInstallmentGroup, updateExpense } from '../lib/firebase';
import { reportError } from '../lib/errorReporting';
import { formatCurrency, formatMonthLabel, PERSON_COLORS, isCashExchange, isCashPaid, entryMatchesSearch, membersForEntry, formatDayMonth, comparePassbookEntries, splitScopeNote } from '../lib/utils';
import { feesOf } from '../lib/forex';
import { themeRgba, themeColor } from '../lib/theme';
import { usePeople } from '../lib/PeopleContext';

// Rows drawn at once. "All Months" and long trips can hold hundreds of entries; drawing every
// one slows a phone down, so the rest wait behind a "Show more" button. The count above the
// list still covers every match.
const PAGE_SIZE = 100;

// One passbook row. Memoized: with 100+ rows on screen, a snapshot used to
// re-render every one of them (about 50 ms) even when only a single entry had
// changed. The entry objects keep their identity while their data is the same
// (see createStableDocs in lib/firebase.js), so a row re-renders only when its
// own entry or flags change - and the callbacks passed in must stay stable.
const EntryRow = memo(function EntryRow({
  item,
  showDivider,
  isTravel,
  isDark,
  currentCurrency,
  isHighlighted,
  deletingGroup,
  onTogglePin,
  onEdit,
  onEditGroup,
  onDeleteGroup,
  onDelete,
}) {
    const { label, memberKeys } = usePeople();
    const scopeNote = splitScopeNote(item, memberKeys, label);
    const isSettlement = item.splitType === 'settlement';
    const hasPoints = (isTravel || item.isTripRollup || isSettlement) && Number(item.rewardPoints || 0) !== 0;
    const isCashPool = isTravel && !item.split && isCashPaid(item) && !item.ownCash;
    const isExchange = isTravel && isCashExchange(item);
    // An exchange of one person's cash already says who: "Paid by".
    const ownCashBadges = isExchange && item.ownCash?.length === 1 ? null : item.ownCash;

    return (
      <Fragment>
        {showDivider ? <View style={{ height: 1, backgroundColor: themeRgba('ink', isDark, 0.12) }} /> : null}
        <View className={`relative pl-5 pr-2 py-3.5 ${isHighlighted ? 'bg-mustard/20' : ''}`}>
          {/* RN's borderStyle:'dashed' logs "Unsupported dashed / dotted
              border style" and silently renders solid on iOS when only
              one side has width (confirmed via a real device/simulator
              run, not just the web preview) - drawn as an SVG line
              instead, which dashes reliably on every platform. */}
          <View className="absolute" style={{ left: 0, top: 0, bottom: 0, width: 2 }}>
            <Svg width="100%" height="100%">
              <Line x1="1" y1="0" x2="1" y2="100%" stroke={themeRgba('ink', isDark, 0.3)} strokeWidth={2} strokeDasharray="4,3" />
            </Svg>
          </View>
          <View
            className="absolute rounded-full"
            style={{ left: -3, top: '50%', marginTop: -4, width: 8, height: 8, backgroundColor: PERSON_COLORS[item.payer] || themeColor('ledgerGreen', isDark) }}
          />
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-1 min-w-0">
              <View className="flex-row items-baseline justify-between gap-2">
                <View className="flex-row items-baseline flex-wrap gap-1.5 flex-1">
                  {item.amount ? (
                    <Text className={`font-mono-bold text-base ${item.amount < 0 ? 'text-ledger-green' : 'text-ink'}`}>{formatCurrency(item.amount, 'INR')}</Text>
                  ) : null}
                  {item.amount < 0 && !isSettlement ? (
                    <Text className="font-body-semibold text-2xs text-ledger-green bg-ledger-green/15 rounded px-1.5 py-0.5">Refund</Text>
                  ) : null}
                  {isTravel && item.localAmount != null && (
                    <Text className="font-mono text-xs text-muted-text">
                      ({formatCurrency(item.localAmount, item.localCurrency || currentCurrency)})
                    </Text>
                  )}
                  {hasPoints ? (
                    <Text
                      className={`font-mono text-xs px-1.5 py-0.5 rounded ${
                        item.rewardPoints > 0 ? 'bg-mustard/20 text-mustard' : 'bg-ledger-green/15 text-ledger-green'
                      }`}
                    >
                      {item.paidWithPoints ? '🎟' : '💳'} {item.rewardPoints > 0 ? `-${item.rewardPoints}` : `+${Math.abs(item.rewardPoints)}`} pts{item.paidWithPoints ? ' redeemed' : ''}
                    </Text>
                  ) : null}
                </View>
                <Text className="font-body-medium text-xs text-muted-text bg-paper border border-ink/10 rounded px-2 py-0.5">
                  {formatDayMonth(item.date)}
                </Text>
              </View>

              {isSettlement ? (
                <View className="mt-1.5 flex-row">
                  <Text className="font-body-medium text-xs text-ledger-green bg-ledger-green/15 rounded px-1.5 py-0.5">
                    ⇄ {label(item.payer)} paid {label(item.owedBy)}
                  </Text>
                </View>
              ) : (
                <View className="flex-row flex-wrap items-center gap-1.5 mt-1.5">
                  <Text className="font-body-semibold text-xs text-ink bg-paper-card border border-ink/10 rounded px-2 py-0.5">
                    {item.category}
                  </Text>
                  {isExchange && !item.amount ? null : (
                    <Text className="font-body text-xs text-muted-text">
                      Paid by <Text className="font-body-semibold text-ink">{label(item.payer)}</Text>
                    </Text>
                  )}
                  {item.forex ? (
                    <Text className="font-body-medium text-xs text-muted-text bg-ink/5 rounded px-1.5 py-0.5">
                      incl. {formatCurrency(feesOf(item))} card fees
                    </Text>
                  ) : null}
                  {isExchange ? (
                    <Text className="font-body-medium text-xs text-ledger-green bg-ledger-green/15 rounded px-1.5 py-0.5">
                      ⇄ From {formatCurrency(item.exchangedFrom.amount, item.exchangedFrom.currency)}{item.amount ? '' : ' · already counted'}
                    </Text>
                  ) : null}
                  {ownCashBadges?.map((part) => (
                    <Text key={part.owner} className="font-body-medium text-xs text-ledger-green bg-ledger-green/15 rounded px-1.5 py-0.5">
                      From {part.owner}'s Cash {formatCurrency(part.amount)}
                    </Text>
                  ))}
                  {!item.split && (
                    <Text
                      className={`font-body-medium text-xs rounded px-1.5 py-0.5 ${
                        isCashPool ? 'bg-slate-500/15 text-slate-600' : 'bg-mustard/20 text-mustard'
                      }`}
                    >
                      {isCashPool ? 'Cash Pool' : 'Personal'}
                    </Text>
                  )}
                  {item.splitType === 'custom' && item.splitShares && (
                    <Text className="font-body-medium text-xs text-ledger-green bg-ledger-green/15 rounded px-1.5 py-0.5">
                      {(() => {
                        // Shares are proportions - scale to this entry's amount so an
                        // installment shows its own slice, not the whole purchase's.
                        const total = Object.values(item.splitShares).reduce((a, b) => a + Number(b), 0) || 1;
                        const amounts = Object.entries(item.splitShares)
                          .map(([name, v]) => `${label(name)} ${formatCurrency((Number(v) / total) * item.amount)}`)
                          .join(' · ');
                        // An entry split by ratio also shows its ratio ("2 : 3").
                        return item.splitMode === 'ratio'
                          ? `${Object.values(item.splitShares).map(Number).join(' : ')} - ${amounts}`
                          : amounts;
                      })()}
                    </Text>
                  )}
                  {scopeNote ? (
                    <Text className="font-body-medium text-xs text-ledger-green bg-ledger-green/15 rounded px-1.5 py-0.5">{scopeNote}</Text>
                  ) : null}
                  {item.splitType === 'owed' && item.owedBy && (
                    <Text className="font-body-medium text-xs text-ledger-green bg-ledger-green/15 rounded px-1.5 py-0.5">
                      {label(item.owedBy)} owes full amount
                    </Text>
                  )}
                  {item.paymentMethod && (
                    <Text className="font-body text-xs text-muted-text">
                      via <Text className="font-body-semibold text-ink">{item.paymentMethod}</Text>
                    </Text>
                  )}
                </View>
              )}

              {item.note ? (
                <Text numberOfLines={1} className="font-body text-xs text-muted-text mt-1">
                  {item.note}
                </Text>
              ) : null}

              {item.tags?.length > 0 && (
                <View className="flex-row flex-wrap gap-1 mt-1.5">
                  {item.tags.map((tag) => (
                    <Text key={tag} className="font-body-medium text-2xs text-muted-text bg-ink/5 rounded px-1.5 py-0.5">
                      #{tag}
                    </Text>
                  ))}
                </View>
              )}

              {item.installmentGroupId && (
                <View className="flex-row items-center flex-wrap gap-2 mt-1.5">
                  <Text className="font-body-medium text-2xs text-ledger-green bg-ledger-green/15 rounded px-1.5 py-0.5">
                    Installment {item.installmentIndex} of {item.installmentCount}
                  </Text>
                  <Pressable onPress={() => onEditGroup(item.installmentGroupId)} hitSlop={4}>
                    <Text className="font-body text-2xs text-muted-text underline">Edit set</Text>
                  </Pressable>
                  <Pressable onPress={() => onDeleteGroup(item)} disabled={deletingGroup} hitSlop={4}>
                    <Text className="font-body text-2xs text-stamp-red/80 underline">
                      {deletingGroup ? 'Deleting set...' : 'Delete set'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            <View className="flex-row items-center gap-1 shrink-0">
              {!isSettlement && (
                <Pressable
                  onPress={() => onTogglePin(item)}
                  hitSlop={8}
                  accessibilityLabel={item.pinned ? 'Unpin this entry' : 'Pin this entry to the top'}
                  className={`min-w-8 min-h-8 items-center justify-center rounded-lg ${item.pinned ? 'bg-mustard/25 border border-mustard/50' : ''}`}
                >
                  {/* An emoji ignores text colour, so the state is shown with
                      opacity and a tinted chip instead: dim = not pinned. */}
                  <Text className="font-body-semibold text-xs" style={{ opacity: item.pinned ? 1 : 0.3 }}>📌</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => onEdit(item.id)}
                hitSlop={8}
                className="min-w-8 min-h-8 items-center justify-center rounded-lg"
              >
                <Text className="font-body-semibold text-xs text-muted-text">✎</Text>
              </Pressable>
              <Pressable
                onPress={() => onDelete(item)}
                hitSlop={8}
                className="min-w-8 min-h-8 items-center justify-center rounded-lg"
              >
                <Text className="font-body-semibold text-xs text-stamp-red/70">✕</Text>
              </Pressable>
            </View>
          </View>
        </View>
    </Fragment>
  );
});

// RN port of web's EntryList.jsx - shared by Household, Payments (Payment
// History) and Travel (trip passbook). Renders with plain map() inside a
// View rather than its own FlatList, since it's always used inside a
// screen-level ScrollView alongside other cards (Balance/Add Entry/etc) -
// nesting a virtualized FlatList inside a ScrollView is unreliable in RN.
//
// pendingDeletes/onDelete are owned by the parent screen (via
// lib/useUndoDelete), not this component - the undo toast needs to render
// as a sibling of the screen's own ScrollView to behave like a real
// viewport-fixed overlay, which this component can't do on its own since
// it's rendered *inside* that ScrollView.
export default function EntryList({
  title = 'Passbook Entries',
  emptyMessage = 'No entries recorded yet. Add your first expense above!',
  entries,
  selectedMonth = 'all',
  onMonthChange,
  availableMonths = [],
  ledger = 'household',
  categories = [],
  members = [],
  // Shared edition: who is still in the group. Editing offers them plus anyone already on that entry.
  activeMembers = null,
  instruments = [],
  creditCards = [],
  cardTransactions = [],
  currentCurrency = 'INR',
  tripCurrencies = null,
  pendingDeletes = {},
  onDelete,
  onSaveError,
  excludePaymentEntries = false,
  highlightId = null,
  cashMovements = [],
}) {
  const isTravel = ledger === 'travel';
  const [searchTerm, setSearchTerm] = useState('');
  const { label } = usePeople();
  // The rail and dividers are drawn with raw colors (SVG / RN styles), so they
  // need the scheme picked explicitly - ink is light-on-dark in dark mode.
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [editingId, setEditingId] = useState(null);
  const [editingGroupId, setEditingGroupId] = useState(null);
  const [deletingGroupId, setDeletingGroupId] = useState(null);

  // Stable callbacks (nothing here reads render-time state), so the memoized
  // rows are not re-rendered just because this list was.
  const handleTogglePin = useCallback(async (entry) => {
    try {
      await updateExpense(entry.id, { pinned: !entry.pinned });
    } catch (err) {
      reportError(err, 'Could not update pin');
      notify('Could not update pin', err?.message || String(err));
    }
  }, []);

  const handleDeleteGroup = useCallback(async (entry) => {
    const count = entry.installmentCount || 0;
    const ok = await confirmAsync({
      title: `Delete all ${count} installments?`,
      message: `${entry.note ? `"${entry.note.replace(/\s*\(\d+\/\d+\)\s*$/, '')}"` : entry.category} - every installment in this set is deleted, not just this one. This can't be undone.`,
      confirmLabel: 'Delete all',
    });
    if (!ok) return;
    setDeletingGroupId(entry.installmentGroupId);
    try {
      await deleteInstallmentGroup(entry.installmentGroupId);
    } catch (err) {
      reportError(err, 'Could not delete the installment set');
      notify('Could not delete', err?.message || String(err));
    } finally {
      setDeletingGroupId(null);
    }
  }, []);

  // The parent's onDelete is rebuilt on its renders; read it through a ref.
  const onDeleteRef = useRef(onDelete);
  useEffect(() => {
    onDeleteRef.current = onDelete;
  });
  const handleDeleteEntry = useCallback((entry) => onDeleteRef.current?.(entry), []);

  // GlobalSearch's "jump to entry" (P1-12) - a fresh highlightId floats that
  // entry to the top of the list (real scroll-into-view isn't feasible here;
  // this component is plain map()'d inside the screen's own ScrollView, not
  // a FlatList with its own ref - see EntryList's own header comment) and
  // fades after a few seconds. Clearing any in-progress local search term at
  // the same time so a stale query can't hide the very entry being jumped to.
  const [activeHighlightId, setActiveHighlightId] = useState(null);
  useEffect(() => {
    if (!highlightId) return undefined;
    setSearchTerm('');
    setActiveHighlightId(highlightId);
    const timer = setTimeout(() => setActiveHighlightId(null), 4000);
    return () => clearTimeout(timer);
  }, [highlightId]);

  const filtered = useMemo(() => {
    const list = entries || [];
    return list
      .filter((e) => {
        if (pendingDeletes[e.id]) return false;
        if (excludePaymentEntries && (e.splitType === 'settlement' || e.isTripRollup)) return false;
        if (!isTravel && selectedMonth !== 'all' && e.date?.slice(0, 7) !== selectedMonth) return false;
        return entryMatchesSearch(e, searchTerm, label);
      })
      .sort((a, b) => {
        if (activeHighlightId) {
          if (a.id === activeHighlightId) return -1;
          if (b.id === activeHighlightId) return 1;
        }
        return comparePassbookEntries(a, b);
      });
  }, [entries, searchTerm, selectedMonth, isTravel, pendingDeletes, excludePaymentEntries, activeHighlightId, label]);

  const loading = entries === null;

  // How many rows are drawn. Tied to the current search/month, so changing either starts over
  // at one page without an effect to reset it.
  const pageKey = `${searchTerm}|${selectedMonth}`;
  const [pageState, setPageState] = useState({ key: pageKey, count: PAGE_SIZE });
  const visibleCount = pageState.key === pageKey ? pageState.count : PAGE_SIZE;
  const visible = filtered.length > visibleCount ? filtered.slice(0, visibleCount) : filtered;
  const hidden = filtered.length - visible.length;

  return (
    <View className="mx-4 mb-4 rounded-2xl border border-ink/10 bg-paper-card overflow-hidden px-4 sm:px-5 pt-4 pb-4" style={cardShadow}>
      <View className="mb-4">
        <View className="flex-col sm:flex-row sm:items-center sm:justify-between" style={{ gap: 12 }}>
          <View>
            <Text className="font-display text-lg text-ink">
              {title}
              {!isTravel ? ` (${selectedMonth === 'all' ? 'All Months' : formatMonthLabel(selectedMonth)})` : ''}
            </Text>
            <Text className="font-body text-xs text-muted-text mt-0.5">
              {loading ? '' : `${filtered.length} ${filtered.length === 1 ? 'transaction' : 'transactions'} recorded`}
            </Text>
          </View>

          <View className="flex-col sm:flex-row sm:items-center" style={{ gap: 8 }}>
            {!isTravel && availableMonths.length > 0 && onMonthChange && (
              <PickerField
                label="Month"
                value={selectedMonth}
                options={[{ value: 'all', label: 'All Months' }, ...availableMonths.map((m) => ({ value: m, label: formatMonthLabel(m) }))]}
                onChange={onMonthChange}
              />
            )}

          </View>
        </View>
        {!loading && (entries || []).length > 0 && (
          <TextInput
            value={searchTerm}
            onChangeText={setSearchTerm}
            placeholder="🔎  Search entries..."
            className="mt-3 w-full font-body text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper"
          />
        )}
      </View>

      {loading ? (
        <View className="items-center py-10">
          <ActivityIndicator color={themeColor('ledgerGreen', isDark)} />
        </View>
      ) : filtered.length === 0 ? (
        <View className="items-center py-12 border-2 border-dashed border-ink/20 rounded-xl bg-paper/50 px-4">
          <Text className="font-body text-sm text-muted-text text-center">
            {(entries || []).length === 0 ? emptyMessage : 'No entries match your search.'}
          </Text>
        </View>
      ) : (
        visible.map((item, index) => {
          // Mirrors web's <ul className="divide-y divide-ink/10"> - a plain
          // 1px hairline between rows, kept as its own element rather than a
          // border on the row itself since RN's borderStyle is one value for
          // all four sides at once and the row already needs a dashed left
          // edge (the ledger rail below); a shared borderStyle would force
          // this divider dashed too.
          const divider = index > 0 ? <View key={`${item.id}-divider`} style={{ height: 1, backgroundColor: themeRgba('ink', isDark, 0.12) }} /> : null;

          if (editingId === item.id) {
            return (
              <Fragment key={item.id}>
                {divider}
                <EditEntryRow
                  entry={item}
                  categories={categories}
                  members={activeMembers ? membersForEntry(item, members, activeMembers) : members}
                  instruments={instruments}
                  creditCards={creditCards}
                  cardTransactions={cardTransactions}
                  ledger={ledger}
                  currentCurrency={currentCurrency}
                  tripCurrencies={tripCurrencies}
                  tripEntries={isTravel ? entries : []}
                  cashMovements={cashMovements}
                  onCancel={() => setEditingId(null)}
                  onSaved={() => setEditingId(null)}
                  onSaveError={(err) => {
                    onSaveError?.(err);
                  }}
                />
              </Fragment>
            );
          }

          if (editingGroupId && editingGroupId === item.installmentGroupId) {
            return (
              <Fragment key={item.id}>
                {divider}
                <EditInstallmentGroupRow
                  groupId={item.installmentGroupId}
                  sampleEntry={item}
                  categories={categories}
                  members={activeMembers ? membersForEntry(item, members, activeMembers) : members}
                  count={item.installmentCount}
                  onCancel={() => setEditingGroupId(null)}
                  onSaved={() => setEditingGroupId(null)}
                  onSaveError={(err) => {
                    onSaveError?.(err);
                  }}
                />
              </Fragment>
            );
          }

          return (
            <EntryRow
              key={item.id}
              item={item}
              showDivider={index > 0}
              isTravel={isTravel}
              isDark={isDark}
              currentCurrency={currentCurrency}
              isHighlighted={item.id === activeHighlightId}
              deletingGroup={Boolean(item.installmentGroupId) && deletingGroupId === item.installmentGroupId}
              onTogglePin={handleTogglePin}
              onEdit={setEditingId}
              onEditGroup={setEditingGroupId}
              onDeleteGroup={handleDeleteGroup}
              onDelete={handleDeleteEntry}
            />
          );
        })
      )}

      {hidden > 0 ? (
        <Pressable
          onPress={() => setPageState({ key: pageKey, count: visibleCount + PAGE_SIZE })}
          className="mt-3 min-h-11 items-center justify-center rounded-xl border border-ink/15"
        >
          <Text className="font-body-semibold text-sm text-ink">
            Show {Math.min(PAGE_SIZE, hidden)} More ({hidden} Not Shown)
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}