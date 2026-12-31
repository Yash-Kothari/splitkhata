import { useEffect, useRef, useState } from 'react';

// How long an undo toast stays actionable before the delete actually
// commits - matches web's UNDO_WINDOW_MS in EntryList.jsx.
const UNDO_WINDOW_MS = 6000;

// Shared by household.js, travel.js, payments.js (and already hand-rolled
// once for cards.js) - the caller owns this so the toast can render as a
// sibling of its own ScrollView, positioned as a real fixed-to-viewport
// overlay. EntryList itself only needs pendingDeletes (to hide rows
// optimistically) and onDelete (to start the timer), not the toast markup -
// it's rendered inside each screen's own ScrollView, where position:
// absolute would be scoped to the scrollable content instead of the
// viewport.
export function useUndoDelete(deleteFn, onError) {
  const [pendingDeletes, setPendingDeletes] = useState({});
  const isMountedRef = useRef(true);
  const timersRef = useRef({});
  const deleteFnRef = useRef(deleteFn);
  const onErrorRef = useRef(onError);
  deleteFnRef.current = deleteFn;
  onErrorRef.current = onError;

  useEffect(() => {
    isMountedRef.current = true;
    const timers = timersRef.current;
    return () => {
      isMountedRef.current = false;
      // Flush pending deletes with the function captured when they were queued
      // so switching groups or leaving the screen neither loses nor misroutes them.
      Object.values(timers).forEach(({ timeoutId, run }) => {
        clearTimeout(timeoutId);
        run();
      });
      timersRef.current = {};
    };
  }, []);

  function handleDelete(item) {
    const id = item.id;
    const prevTimer = timersRef.current[id];
    if (prevTimer) clearTimeout(prevTimer.timeoutId);
    // Capture deleteFn/onError at queue time so switching groups/tenants before
    // the undo timer fires never deletes inside the wrong group.
    const capturedDelete = deleteFnRef.current;
    const capturedError = onErrorRef.current;
    let ran = false;
    const run = () => {
      if (ran) return;
      ran = true;
      delete timersRef.current[id];
      Promise.resolve()
        .then(() => capturedDelete(id))
        .catch((err) => capturedError?.(err));
      if (isMountedRef.current) {
        setPendingDeletes((prev) => {
          if (!prev[id]) return prev;
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
    };
    const timeoutId = setTimeout(run, UNDO_WINDOW_MS);
    timersRef.current[id] = { timeoutId, run };
    setPendingDeletes((prev) => ({ ...prev, [id]: { item, timeoutId } }));
  }

  function handleUndo(id) {
    const entry = timersRef.current[id];
    if (entry) {
      clearTimeout(entry.timeoutId);
      delete timersRef.current[id];
    }
    setPendingDeletes((prev) => {
      const pending = prev[id];
      if (!pending) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  return { pendingDeletes, handleDelete, handleUndo, pendingDeleteList: Object.values(pendingDeletes) };
}
