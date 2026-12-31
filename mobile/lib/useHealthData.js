import { useEffect, useState } from 'react';
import { subscribeToExpenses, subscribeToTrips, subscribeToCashMovements, subscribeToMembers, subscribeToCreditCards, subscribeToCardTransactions, subscribeToCardBillingCycles } from './firebase';
import { reportError } from './errorReporting';
import { DEFAULT_PERSONS } from './utils';

// Shared cache so opening Health once lets Needs Attention read cover figures
// without opening 8 Firestore subscriptions eagerly on every Portfolio visit.
let cached = { ready: false };
let activated = false;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn(cached));

export function getHealthDataSnapshot() {
  return cached;
}

export function subscribeHealthDataCache(fn) {
  listeners.add(fn);
  fn(cached);
  return () => {
    listeners.delete(fn);
  };
}

// The expense and card records the Health section reads, loaded only while it is open. `ready` once all have answered.
export default function useHealthData() {
  const [data, setData] = useState(cached);
  useEffect(() => {
    activated = true;
    const put = (key) => (value) => {
      cached = { ...cached, [key]: value };
      cached.ready = ['household', 'travel', 'trips', 'movements', 'members', 'cards', 'cardTransactions', 'billingCycles'].every((k) => cached[k]);
      setData(cached);
      notify();
    };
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
  return activated ? data : cached;
}
