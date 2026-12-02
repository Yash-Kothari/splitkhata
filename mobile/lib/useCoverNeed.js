import { useEffect, useState } from 'react';
import useHealthData from './useHealthData';
import { getJSON } from './deviceStore';
import { DEFAULT_OWNER } from './portfolio';
import { settingsOf, spendByMonth, loansOf, coverCheck, healthOwner } from './health';

// The Health section's cover check, for Needs Attention: the same person and so the same figures as there. Null until
// the records have loaded; with no full month of spending, only the health policy can be judged.
export default function useCoverNeed(p, today) {
  const data = /** @type {{ ready: boolean, [key: string]: any }} */ (useHealthData());
  const [choice, setChoice] = useState(null);
  useEffect(() => {
    let live = true;
    getJSON('portfolio_health_person', DEFAULT_OWNER).then((stored) => live && setChoice(stored));
    return () => {
      live = false;
    };
  }, []);
  if (!data.ready || choice == null) return null;
  // With two investors the tab's own switcher decides, as it does in Health.
  const owner = p.owners.length < 2 ? healthOwner(choice, data.members) : p.view;
  const policies = p.insuranceDoc?.items || [];
  const items = p.netWorthDoc?.items || [];
  const settings = settingsOf(p.healthDoc);
  const months = spendByMonth({ ...data, owner, today, includeTrips: settings.includeTrips });
  const yearlySpend = months.length ? (months.reduce((a, m) => a + m.total, 0) / months.length) * 12 : 0;
  const cover = coverCheck({ policies, loans: loansOf({ items, owner, today }), yearlySpend, coverYears: settings.coverYears, owner, today });
  return { ...(yearlySpend > 0 ? cover : { ...cover, gap: 0 }), owner };
}
