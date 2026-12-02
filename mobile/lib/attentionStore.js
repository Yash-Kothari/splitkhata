import { useSyncExternalStore } from 'react';

// How many things Needs Attention lists, for the count on the Portfolio tab. Kept in memory only.
let count = 0;
const listeners = new Set();
export function setAttentionCount(next) {
  if (next === count) return;
  count = next;
  listeners.forEach((l) => l());
}
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useAttentionCount = () => useSyncExternalStore(subscribe, () => count);
