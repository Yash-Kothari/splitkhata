import { useSyncExternalStore } from 'react';

// The counts shown on tabs: payments that are overdue or due within the notice days. Kept in memory only.
function countStore() {
  let count = 0;
  const listeners = new Set();
  const subscribe = (l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  return {
    set(next) {
      if (next === count) return;
      count = next;
      listeners.forEach((l) => l());
    },
    useCount: () => useSyncExternalStore(subscribe, () => count),
  };
}

export const cardsDue = countStore();
export const premiumsDue = countStore();
