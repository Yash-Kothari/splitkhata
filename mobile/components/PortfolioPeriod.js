import { View, Text, ActivityIndicator } from 'react-native';
import PickerField from './PickerField';
import PortfolioPills from './PortfolioPills';
import { Note } from './PortfolioRows';
import { todayISO } from '../lib/utils';
import { MONTH_NAMES } from '../lib/portfolioPeriod';

// "Recent" or a month you pick. `since` is the first purchase, so no earlier year is offered; `wholeYear` adds that choice.
export default function PortfolioPeriod({ period, onChange, since, wholeYear = false, pickOnly = false }) {
  if (!since) return null;
  const today = todayISO();
  const thisYear = Number(today.slice(0, 4));
  const thisMonth = Number(today.slice(5, 7));
  const firstYear = Number(since.slice(0, 4));
  const years = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i);
  // Months before the first purchase or after today have nothing to show.
  const monthsOf = (year) =>
    MONTH_NAMES.map((label, i) => ({ value: i + 1, label })).filter(
      ({ value }) => (year > firstYear || value >= Number(since.slice(5, 7))) && (year < thisYear || value <= thisMonth),
    );
  const setYear = (year) => {
    const months = monthsOf(year).map((m) => m.value);
    const month = period.month === 0 || months.includes(period.month) ? period.month : months[months.length - 1];
    onChange({ year, month });
  };
  return (
    <View className="gap-2 mt-2 mb-2">
      {pickOnly ? null : (
        <PortfolioPills
          options={[['recent', 'Recent'], ['pick', wholeYear ? 'Pick a Period' : 'Pick a Month']]}
          value={period ? 'pick' : 'recent'}
          onChange={(v) => onChange(v === 'pick' ? period || { year: thisYear, month: thisMonth } : null)}
        />
      )}
      {period ? (
        <View className="flex-row gap-2">
          <View className="flex-1">
            <PickerField
              label="Month"
              value={period.month}
              options={[...(wholeYear ? [{ value: 0, label: 'Whole Year' }] : []), ...monthsOf(period.year)]}
              onChange={(month) => onChange({ ...period, month })}
            />
          </View>
          <View className="flex-1">
            <PickerField label="Year" value={period.year} options={years.map((y) => ({ value: y, label: String(y) }))} onChange={setYear} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

// What to say while older prices load, or when some could not be had.
export function PeriodStatus({ result }) {
  if (result.loading) {
    return (
      <View className="flex-row items-center gap-2 py-4">
        <ActivityIndicator />
        <Text className="font-body text-xs text-muted-text">Fetching older prices…</Text>
      </View>
    );
  }
  const unpriced = result.history?.unpriced || [];
  if (!result.failed && !unpriced.length) return null;
  return (
    <Note tone="text-mustard">
      {unpriced.length ? `Left out, as no price was found: ${unpriced.join(', ')}.` : 'Some older prices could not be fetched.'}
      {result.failed ? ' Pick the period again to retry.' : ''}
    </Note>
  );
}
