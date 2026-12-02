import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { subscribeToMyGroups, subscribeToAdmin, setTenant, deleteGroup, claimOwnName } from './firebase';
import { useAuth } from './AuthContext';
import { IS_SHARED_EDITION } from './edition';
import { reportError } from './errorReporting';

// Shared edition only: every group (and direct ledger) the signed-in account belongs to, and which one
// is open. Opening a group points all the data calls in lib/firebase.js at it (setTenant); the Personal
// tab reads every group without opening any. The admin edition has no groups, so this provides nothing.
const GroupContext = createContext({
  groups: null, // null while loading
  activeGroup: null,
  activeGroupId: null,
  isAdmin: null, // null until known; may look at every group (see subscribeToAdmin)
  selectGroup: (_id) => {},
  removeGroup: async (_id) => {},
});

export function GroupProvider({ children }) {
  const { user, realUser, viewAs, allowed } = useAuth();
  const email = IS_SHARED_EDITION && allowed ? String(user?.email || '').toLowerCase() : '';
  // Being the admin is about the real account, even while viewing as someone else.
  const realEmail = IS_SHARED_EDITION && allowed ? String(realUser?.email || '').toLowerCase() : '';
  // Kept with the email they were loaded for, so a different account never briefly sees the previous one's list.
  const [loaded, setLoaded] = useState({ email: '', groups: null });
  const [groupId, setGroupId] = useState(null);

  useEffect(() => {
    if (!email) return undefined;
    return subscribeToMyGroups(
      email,
      (list) => setLoaded({ email, groups: list }),
      (err) => reportError(err, 'Could not load your groups'),
    );
  }, [email]);

  // Also kept with its email.
  const [admin, setAdmin] = useState({ email: '', is: false });
  useEffect(() => {
    if (!realEmail) return undefined;
    return subscribeToAdmin(realEmail, (is) => setAdmin({ email: realEmail, is }));
  }, [realEmail]);
  const isAdmin = realEmail && admin.email === realEmail ? admin.is : null;

  // Another person's groups (viewing as them) never keep the previous person's open group.
  useEffect(() => {
    setGroupId(null);
  }, [email]);

  // Someone added to a group before they signed in is listed by their email; the first time they open the app, their
  // Google first name takes its place in every such group. Tried once per group per visit, and only when the server has
  // the group.
  const claimedRef = useRef(new Set());
  const retryTimers = useRef(new Set());
  useEffect(() => {
    const timers = retryTimers.current;
    return () => timers.forEach(clearTimeout);
  }, []);
  useEffect(() => {
    // Never while the owner is looking at the app as someone else: that is read only, and it is not their name to set.
    if (!email || !user || viewAs || loaded.email !== email) return;
    const claim = (id, attempt) =>
      claimOwnName(id, user)
        .then((result) => {
          // A person just added sees the group before their own record is written: look again shortly.
          if (result !== 'missing' || attempt >= 5) return;
          const timer = setTimeout(() => {
            retryTimers.current.delete(timer);
            claim(id, attempt + 1);
          }, 2000);
          retryTimers.current.add(timer);
        })
        .catch((err) => {
          // Refused: the group is gone (deleted, or you were removed), so there is nothing to update and no point asking again.
          if (err?.code === 'permission-denied') return;
          claimedRef.current.delete(id);
          if (err?.code !== 'unavailable') reportError(err, 'Could not update your name');
        });
    for (const g of loaded.groups || []) {
      if (g.unsaved || g.fromCache || claimedRef.current.has(g.id)) continue;
      claimedRef.current.add(g.id);
      claim(g.id, 0);
    }
  }, [email, user, viewAs, loaded]);

  const [deletingId, setDeletingId] = useState(null);
  const mine = loaded.email === email && email ? loaded.groups : null;
  // A group being deleted drops out at once, so nothing opens it or listens to it while it is cleared.
  const groups = useMemo(() => mine && mine.filter((g) => g.id !== deletingId), [mine, deletingId]);
  // A group the server does not have yet stays closed (nothing inside it can be read) and opens once it does.
  const activeGroup = groups?.find((g) => g.id === groupId && !g.unsaved) || null;

  const selectGroup = useCallback((id) => {
    setTenant(id);
    setGroupId(id);
  }, []);

  // Deletes a group you own. It shows again if the delete fails.
  const removeGroup = useCallback(
    async (id) => {
      selectGroup(null);
      setDeletingId(id);
      try {
        await deleteGroup(id, email);
      } finally {
        setDeletingId(null);
      }
    },
    [email, selectGroup],
  );

  const value = useMemo(
    () => ({ groups, activeGroup, activeGroupId: activeGroup?.id || null, isAdmin, selectGroup, removeGroup }),
    [groups, activeGroup, isAdmin, selectGroup, removeGroup],
  );
  return <GroupContext.Provider value={value}>{children}</GroupContext.Provider>;
}

export function useGroup() {
  return useContext(GroupContext);
}
