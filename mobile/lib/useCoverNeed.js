import useHealthData from './useHealthData';
import { settingsOf, spendByMonth, loansOf, coverCheck } from './health';

// The Health section's cover check, for Overview's Needs Attention: the same figures, for the person in view (null for
// everyone). Null until the records have loaded; with no full month of spending, only the health policy can be judged.
export default function useCoverNeed(p, today) {
  const data = useHealthData();
  if (!data.ready) return null;
  const owner = p.view;
  const policies = p.insuranceDoc?.items || [];
  const items = p.netWorthDoc?.items || [];
  const settings = settingsOf(p.healthDoc);
  const months = spendByMonth({ ...data, owner, today, includeTrips: settings.includeTrips });
  const yearlySpend = months.length ? (months.reduce((a, m) => a + m.total, 0) / months.length) * 12 : 0;
  const cover = coverCheck({ policies, loans: loansOf({ items, owner, today }), yearlySpend, coverYears: settings.coverYears, owner, today });
  return yearlySpend > 0 ? cover : { ...cover, gap: 0 };
}
