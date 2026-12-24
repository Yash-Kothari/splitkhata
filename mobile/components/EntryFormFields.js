import { View, Text, TextInput, Pressable, Keyboard } from 'react-native';
import PickerField from './PickerField';
import DateField from './DateField';
import CustomSplitEditor from './CustomSplitEditor';
import { formatCurrency } from '../lib/utils';
import { FEATURES } from '../lib/edition';
import { usePeople, personOptions } from '../lib/PeopleContext';

// The fields of Add Entry and Edit Entry, in one place: change the layout or
// add a field here and both forms get it. `f` is the object from useEntryForm.
// Each form fills the slots with what only it has (Add: the "as before" chip,
// the card/cash hints and split-across-months; Edit: nothing extra).

// On a phone short fields pair up two to a row (47% + the gap fits even a 320px
// screen) and text fields take the full row.
const FIELD_HALF = 'w-[47%] sm:w-[calc(50%-7px)] lg:w-[calc(33.333%-9.333px)]';
const FIELD_FULL = 'w-full sm:w-[calc(50%-7px)] lg:w-[calc(33.333%-9.333px)]';
const FIELD_TEXT = 'w-full lg:w-[calc(33.333%-9.333px)]';

export const SPLIT_TYPE_OPTIONS = [
  { value: 'shared', label: 'Split' },
  { value: 'owed', label: 'Owed' },
  { value: 'personal', label: 'Personal' },
  { value: 'custom', label: 'Custom Amounts' },
];

const labelClass = 'font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1';
const inputClass = 'font-body-medium text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper shadow-2xs';
const monoInputClass = 'font-mono-bold text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper shadow-2xs';

function Chip({ label, selected, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      className={`min-h-10 px-3.5 items-center justify-center rounded-lg border mr-2 mb-2 ${
        selected ? 'bg-ledger-green border-ledger-green' : 'bg-paper border-ink/15'
      }`}
    >
      <Text className={`font-body-semibold text-sm ${selected ? 'text-white' : 'text-ink'}`}>{label}</Text>
    </Pressable>
  );
}

function CheckRow({ checked, onPress, children }) {
  return (
    <Pressable onPress={onPress} className="mt-3 flex-row items-center gap-2.5">
      <View
        className={`w-4 h-4 rounded border items-center justify-center ${
          checked ? 'bg-ledger-green border-ledger-green' : 'border-ink/30 bg-paper'
        }`}
      >
        {checked && <Text className="text-white text-xs">✓</Text>}
      </View>
      {children}
    </Pressable>
  );
}

// The markup and GST worked out under a foreign card payment, each replaceable with the statement's own figure.
function ForexFees({ f, members }) {
  const people = f.splitType === 'shared' ? (members.length > 2 ? f.splitAmong.length : members.length) : 0;
  const box = (title, value, onChange, placeholder) => (
    <View className="flex-1 min-w-0">
      <Text className={labelClass}>{title}</Text>
      <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" placeholder={placeholder} accessibilityLabel={title} className={monoInputClass} />
    </View>
  );
  return (
    <View className="mt-2 rounded-xl border border-ink/10 bg-paper/60 px-3.5 py-3">
      <View className="flex-row" style={{ gap: 8 }}>
        {box('Markup %', f.forexPct, f.setForexPct, '0')}
        {box('Markup ₹', f.forexMarkup ?? String(Math.abs(f.fees.markup)), f.setForexMarkup, '0')}
        {box('GST ₹', f.forexGst ?? String(Math.abs(f.fees.gst)), f.setForexGst, '0')}
      </View>
      {f.forexInvalid ? (
        <Text className="font-body text-2xs text-stamp-red mt-1.5">Enter the card's markup %, like 2 or 3.5.</Text>
      ) : f.selectedCard && f.cardPct == null ? (
        <Text className="font-body text-2xs text-muted-text mt-1.5">Save this card's rate under Settings → Cards → Rules to have it filled in.</Text>
      ) : null}
      <View className="flex-row items-center justify-between mt-2 pt-2 border-t border-ink/10">
        <Text className="font-body-semibold text-xs text-ink">Total charged</Text>
        <Text className="font-mono-bold text-sm text-ink">{formatCurrency(f.totalValue || 0)}</Text>
      </View>
      {people > 1 && f.totalValue ? (
        <Text className="font-body text-2xs text-muted-text mt-1">Each of {people} pays about {formatCurrency(Math.abs(f.totalValue) / people)}</Text>
      ) : null}
    </View>
  );
}

export default function EntryFormFields({
  f,
  categories,
  members,
  currentCurrency = 'INR',
  categoryLabelExtra = null,
  categoryError = '',
  noteExtra = null,
  afterFields = null,
  moreExtra = null,
}) {
  const { isTravel, exchange } = f;
  const { label } = usePeople();
  const moreParts = ['tags', f.hasPoints && !f.pointsFields ? 'reward points' : null, moreExtra ? 'split across months' : null].filter(Boolean);

  return (
    <>
      <View className="flex-row flex-wrap" style={{ gap: 14 }}>
        {exchange ? (
          <View className="w-full rounded-xl border border-ink/10 bg-paper px-3.5 py-2.5">
            <Text className="font-mono-bold text-sm text-ink">
              {formatCurrency(exchange.exchangedFrom.amount, exchange.exchangedFrom.currency)} → {formatCurrency(exchange.localAmount, exchange.localCurrency)}
            </Text>
            <Text className="font-body text-2xs text-muted-text mt-0.5">
              {f.amountValue ? `Adds ${formatCurrency(f.amountValue)} to the trip, paid by ${label(f.payer)}.` : 'Adds nothing: this cash was already counted.'} To change the amounts, delete this and record it again.
            </Text>
          </View>
        ) : (
        <>
        <View className={FIELD_HALF}>
          <Text className={labelClass}>Amount (₹){isTravel ? ' - real cost' : ''}</Text>
          <TextInput
            value={f.amount}
            onChangeText={f.setAmount}
            keyboardType="decimal-pad"
            editable={!f.amountLocked}
            placeholder="0.00"
            className={`font-mono-bold text-sm border border-ink/15 rounded-xl px-3 py-2.5 ${
              f.amountLocked ? 'bg-paper/60 text-muted-text' : 'bg-paper text-ink'
            }`}
          />
          {f.amountLocked && f.fifoBreakdownText ? <Text className="font-body text-2xs text-muted-text mt-1">{f.fifoBreakdownText}</Text> : null}
          {f.ownCashNote ? <Text className="font-body-semibold text-2xs text-ledger-green mt-1">{f.ownCashNote}</Text> : null}
          {f.amountInvalid ? <Text className="font-body text-2xs text-stamp-red mt-1">Enter an amount like 1200 or 1200.50</Text> : null}
          <Pressable
            onPress={() => f.setRefund(!f.isRefund)}
            hitSlop={6}
            className="self-start flex-row items-center mt-1.5"
            style={{ gap: 6 }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: f.isRefund }}
          >
            <View className={`w-4 h-4 rounded border items-center justify-center ${f.isRefund ? 'bg-ledger-green border-ledger-green' : 'border-ink/25 bg-paper'}`}>
              {f.isRefund ? <Text className="text-white text-2xs">✓</Text> : null}
            </View>
            <Text className="font-body text-xs text-muted-text">Refund / Reversal (enters it as a minus)</Text>
          </Pressable>
        </View>

        {isTravel ? (
          <View className={FIELD_HALF}>
            <Text className={labelClass}>Local Amount ({f.localCurrency || currentCurrency})</Text>
            <TextInput
              value={f.localAmount}
              onChangeText={f.setLocalAmount}
              keyboardType="decimal-pad"
              placeholder="Optional"
              className={monoInputClass}
            />
            {f.currencyOptions && f.currencyOptions.length > 1 && !f.currencyLocked ? (
              <View className="flex-row flex-wrap mt-1.5" style={{ gap: 6 }}>
                {f.currencyOptions.map((c) => {
                  const on = c === f.localCurrency;
                  return (
                    <Pressable
                      key={c}
                      onPress={() => f.setLocalCurrency(c)}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      className={`px-2.5 py-1 rounded-md border ${on ? 'bg-ledger-green border-ledger-green' : 'bg-paper border-ink/15'}`}
                    >
                      <Text className={`font-body-semibold text-2xs ${on ? 'text-white' : 'text-muted-text'}`}>{c}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {f.localAmountInvalid ? <Text className="font-body text-2xs text-stamp-red mt-1">Enter an amount like 1200 or 1200.50</Text> : null}
          </View>
        ) : (
          <View className={FIELD_HALF}>
            <Text className={labelClass}>Date</Text>
            <DateField value={f.date} onChange={f.setDate} className={inputClass} />
            {f.dateInvalid ? <Text className="font-body text-2xs text-stamp-red mt-1">Use the format YYYY-MM-DD</Text> : null}
          </View>
        )}

        <View className={FIELD_FULL}>
          <PickerField label="Category" value={f.category} options={categories} onChange={f.setCategory} labelExtra={categoryLabelExtra} />
          {categoryError ? <Text className="font-body text-2xs text-stamp-red mt-1">{categoryError}</Text> : null}
        </View>

        <View className={FIELD_HALF}>
          <PickerField label="Who Paid" value={f.payer} options={personOptions(members, label)} onChange={f.setPayer} />
        </View>
        </>
        )}

        <View className={FEATURES.cards ? FIELD_HALF : FIELD_FULL}>
          <PickerField label="Split Type" value={f.splitType} options={SPLIT_TYPE_OPTIONS} onChange={f.setSplitType} />
        </View>

        {f.splitType === 'owed' && (
          <View className={FIELD_FULL}>
            <PickerField
              label="Who Owes the Full Amount"
              value={f.owedBy}
              options={personOptions(members.filter((p) => p !== f.payer), label)}
              onChange={f.setOwedBy}
            />
          </View>
        )}

        {exchange || !FEATURES.cards ? null : (
          <View className={isTravel || f.showTravelMultiplier ? FIELD_HALF : FIELD_FULL}>
            <PickerField
              label="Payment Method"
              value={f.paymentMethod || 'Not set'}
              options={f.paymentMethodOptions}
              onChange={f.handlePaymentMethodChange}
            />
          </View>
        )}


        {f.showTravelMultiplier && (
          <View className={FIELD_HALF}>
            <Text className={labelClass}>
              {f.bookingKind === 'smartbuy' ? 'SmartBuy multiplier (optional)' : 'Travel with Points multiplier (optional)'}
            </Text>
            <TextInput
              value={f.travelMultiplier}
              onChangeText={f.setTravelMultiplier}
              keyboardType="decimal-pad"
              placeholder={f.bookingKind === 'smartbuy' ? '10 (default)' : 'e.g. 12'}
              className={monoInputClass}
            />
          </View>
        )}

        {isTravel && (
          <View className={FIELD_HALF}>
            <Text className={labelClass}>Date</Text>
            <DateField value={f.date} onChange={f.setDate} className={inputClass} />
            {f.dateInvalid ? <Text className="font-body text-2xs text-stamp-red mt-1">Use the format YYYY-MM-DD</Text> : null}
          </View>
        )}
        {f.pointsFields && !exchange && (
          <>
            <View className={FIELD_HALF}>
              <Text className={labelClass}>Points Earned (optional)</Text>
              <TextInput value={f.pointsEarned} onChangeText={f.setPointsEarned} keyboardType="decimal-pad" placeholder="0" className={monoInputClass} />
              {f.earnedInvalid ? (
                <Text className="font-body text-2xs text-stamp-red mt-1">Type points as a plain number, like 120</Text>
              ) : f.suggestedEarned && !f.pointsEarned ? (
                <Pressable onPress={() => f.setPointsEarned(String(f.suggestedEarned))} hitSlop={6} className="self-start mt-1.5 px-2.5 py-1 rounded-lg border border-ink/15 bg-paper">
                  <Text className="font-body-semibold text-2xs text-ink">Card would earn about {f.suggestedEarned.toLocaleString('en-IN')} · Use</Text>
                </Pressable>
              ) : null}
            </View>
            <View className={FIELD_HALF}>
              <Text className={labelClass}>Points Redeemed (optional)</Text>
              <TextInput value={f.pointsRedeemed} onChangeText={f.setPointsRedeemed} keyboardType="decimal-pad" placeholder="0" className={monoInputClass} />
              <Text className={`font-body text-2xs mt-1 ${f.redeemedInvalid ? 'text-stamp-red' : 'text-muted-text'}`}>
                {f.redeemedInvalid
                  ? f.canRedeem ? 'Whole points, like 5000' : 'Type points as a plain number, like 5000'
                  : f.asRedemption
                    ? 'Paid with points: nothing goes on the card bill.'
                    : f.canRedeem
                      ? "Comes off the card's points. Paid fully with points? Enter ₹0 as the amount."
                      : 'Paid fully with points? Enter ₹0 as the amount.'}
              </Text>
            </View>
          </>
        )}
        {f.savedWorth != null && (
          <View className="w-full rounded-xl border border-mustard/40 bg-mustard/10 px-3.5 py-2.5">
            <Text className="font-body-semibold text-xs text-ink">This was saved as paid with points, with what it was worth as the amount.</Text>
            <Text className="font-body text-2xs text-muted-text mt-0.5">That amount also counts in the rupee balance. If you paid no money, set the amount to ₹0.</Text>
            <Pressable onPress={() => f.setAmount('0')} className="self-start mt-2 min-h-9 px-3.5 rounded-lg bg-ledger-green items-center justify-center">
              <Text className="font-body-semibold text-xs text-white">Set Amount to ₹0</Text>
            </Pressable>
          </View>
        )}

        <View className={FIELD_TEXT}>
          <Text className={labelClass}>Note (optional)</Text>
          <TextInput
            value={f.note}
            onChangeText={f.setNote}
            placeholder="What was this for?"
            returnKeyType="done"
            onSubmitEditing={() => Keyboard.dismiss()}
            className={inputClass}
          />
          {noteExtra}
        </View>
      </View>

      {f.canBeInternational && (
        <>
          <CheckRow checked={f.international} onPress={() => f.setInternational(!f.international)}>
            <Text className="font-body-semibold text-sm text-ink flex-1">International card payment</Text>
          </CheckRow>
          {f.international && <ForexFees f={f} members={members} />}
        </>
      )}

      {afterFields}

      {f.canSkipCard && (
        <CheckRow checked={f.skipCardTracking} onPress={() => f.setSkipCardTracking((v) => !v)}>
          <Text className="font-body text-xs text-muted-text flex-1">
            Don't add to {f.selectedCard.name || 'the card'} (statement already closed)
          </Text>
        </CheckRow>
      )}

      {f.splitType === 'custom' && (
        <CustomSplitEditor
          members={members}
          total={Math.abs(f.amountValue || 0)}
          shares={f.customShares}
          onChange={f.setCustomShares}
          mode={f.splitMode}
          onModeChange={f.setSplitMode}
        />
      )}
      {f.splitType === 'custom' && f.international && f.splitMode === 'amount' && (
        <Text className="font-body text-2xs text-muted-text mt-1">Type each share of the purchase. The fees are shared in the same proportion.</Text>
      )}

      {f.splitType === 'shared' && members.length > 2 && (
        <View className="mt-3">
          <Text className={labelClass}>Split Among</Text>
          <View className="flex-row flex-wrap">
            {members.map((m) => (
              <Chip key={m} label={label(m)} selected={f.splitAmong.includes(m)} onPress={() => f.toggleSplitAmong(m)} />
            ))}
          </View>
          {f.splitAmong.length < members.length && (
            <Text className="font-body text-2xs text-muted-text mt-1">Only split between {f.splitAmong.map(label).join(' and ')} - not everyone.</Text>
          )}
        </View>
      )}

      <Pressable onPress={() => f.setMoreToggle(!f.moreOpen)} className="mt-3 flex-row items-center">
        <Text className="font-body-semibold text-xs text-muted-text">
          {f.moreOpen ? '▾' : '▸'} More Details <Text className="font-body text-2xs">({moreParts.join(', ')})</Text>
        </Text>
      </Pressable>

      {f.moreOpen && (
        <>
          <View className="flex-row flex-wrap mt-3" style={{ gap: 14 }}>
            <View className={f.hasPoints && !f.pointsFields ? FIELD_HALF : FIELD_FULL}>
              <Text className={labelClass}>Tags (optional)</Text>
              <TextInput
                value={f.tagsText}
                onChangeText={f.setTagsText}
                placeholder="Vacation, Reimbursable"
                returnKeyType="done"
                onSubmitEditing={() => Keyboard.dismiss()}
                className={inputClass}
              />
            </View>
            {f.hasPoints && !f.pointsFields && (
              <View className={FIELD_HALF}>
                <Text className={labelClass}>Reward Points</Text>
                <TextInput
                  value={f.rewardPoints}
                  onChangeText={f.setRewardPoints}
                  keyboardType="numbers-and-punctuation"
                  placeholder="Optional"
                  className={monoInputClass}
                />
                {f.pointsInvalid ? (
                  <Text className="font-body text-2xs text-stamp-red mt-1">Enter whole or decimal points, e.g. 1500 or -250</Text>
                ) : (
                  <Text className="font-body text-2xs text-muted-text mt-1">Points spent. A minus means points earned.</Text>
                )}
              </View>
            )}
          </View>
          {moreExtra}
        </>
      )}
    </>
  );
}
