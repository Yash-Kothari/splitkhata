import { useEffect, useState } from 'react';
import { subscribeToExpenses, subscribeToTrips, subscribeToCashMovements, subscribeToMembers, subscribeToCreditCards, subscribeToCardTransactions, subscribeToCardBillingCycles } from './firebase';
import { reportError } from './errorReporting';
import { DEFAULT_PERSONS } from './utils';

// The expense and card records the Health section reads, loaded only while it is open. `ready` once all have answered.
export default function useHealthData() {
  const [data, setData] = useState({});
  useEffect(() => {
    const put = (key) => (value) => setData((d) => ({ ...d, [key]: value }));
    const failed = (what) => (err) => reportError(err, `Could not load ${what}`);
    const stops = [
      subscribeToExpenses('household', put('household'), failed('household entries')),
      subscribeToExpenses('travel', put('travel'), failed('trip entries')),
      subscribeToTrips(put('trips'), failed('trips')),
      subscribeToCashMovements(put('movements'), failed('trip cash')),
      subscribeToMembers((m) => put('members')(m.members?.length ? m.members : DEFAULT_PERSONS), failed('members')),
      subscribeToCreditCards(put('cards'), failed('credit cards')),
      subscribeToCardTransactions(put('cardTransactions'), failed('card transactions')),
      subscribeToCardBillingCycles(put('billingCycles'), failed('billing cycles')),
    ];
    return () => stops.forEach((stop) => stop());
  }, []);
  const ready = ['household', 'travel', 'trips', 'movements', 'members', 'cards', 'cardTransactions', 'billingCycles'].every((k) => data[k]);
  return { ...data, ready };
}
