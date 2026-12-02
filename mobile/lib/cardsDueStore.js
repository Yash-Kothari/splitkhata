import { useSyncExternalStore } from 'react';

// How many card bills are due or overdue, for the count on the Cards tab. Kept in memory only.
let count = 0;
const listeners = new Set();
export function setCardsDueCount(next) {
  if (next === count) return;
  count = next;
  listeners.forEach((l) => l());
}
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useCardsDueCount = () => useSyncExternalStore(subscribe, () => count);
