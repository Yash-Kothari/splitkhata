import { useEffect, useMemo, useState } from 'react';
import { subscribeToGroupExpenses, subscribeToGroupMembers } from './firebase';
import { computePersonalBalances } from './utils';
import { reportError } from './errorReporting';

// Shared edition's Personal tab: listens to the entries and people of EVERY group (and one-to-one
// ledger) you are in - read-only, without opening any of them - and adds them up per person.
// Returns { loading, people, owedToMe, iOwe, net, groupData } where groupData maps group id ->
// { entries, memberDocs } (the Personal screen needs the people's names to settle up).
export function usePersonalBalances(allGroups, myEmail) {
  const [data, setData] = useState({});
  // Only groups the server already has (a group you just created is still local for a moment - see subscribeToMyGroups).
  // While online, a group this device has only in its saved copy waits for the server to confirm it: a deleted group
  // is still listed until then, and reading inside it is refused. Offline, the saved copy is all there is.
  const groups = useMemo(() => {
    if (allGroups === null) return null;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return allGroups.filter((g) => !g.pending && (!g.fromCache || offline));
  }, [allGroups]);
  const key = (groups || []).map((g) => g.id).sort().join('|');

  useEffect(() => {
    const ids = key ? key.split('|') : [];
    setData((prev) => {
      const allowed = new Set(ids);
      const next = {};
      let changed = false;
      for (const [id, value] of Object.entries(prev)) {
        if (allowed.has(id)) next[id] = value;
        else changed = true;
      }
      return changed ? next : prev;
    });
    if (!ids.length) return undefined;
    const unsubs = ids.flatMap((id) => [
      subscribeToGroupExpenses(
        id,
        (entries) => setData((prev) => ({ ...prev, [id]: { ...prev[id], entries } })),
        (err) => reportError(err, 'Could not load a group\'s expenses'),
      ),
      subscribeToGroupMembers(
        id,
        (memberDocs) => setData((prev) => ({ ...prev, [id]: { ...prev[id], memberDocs } })),
        (err) => reportError(err, 'Could not load a group\'s people'),
      ),
    ]);
    return () => unsubs.forEach((u) => u());
  }, [key]);

  return useMemo(() => {
    const list = groups || [];
    const loading = groups === null || list.some((g) => !data[g.id]?.entries || !data[g.id]?.memberDocs);
    const groupsData = list.map((g) => ({ id: g.id, name: g.name, kind: g.kind, memberEmails: g.memberEmails, entries: data[g.id]?.entries || [], memberDocs: data[g.id]?.memberDocs || [] }));
    return { loading, groupData: data, ...computePersonalBalances(groupsData, myEmail) };
  }, [groups, data, myEmail]);
}
