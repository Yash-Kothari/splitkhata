import { createContext, useContext, useEffect, useState } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { subscribeToAuth, isAllowedUser, setTenant, setReadOnly, ensureOwnProfile, recordDevice, deleteMyAccount, watchOwnDeviceSignOut, signOutUser } from './firebase';
import { currentDeviceInfo } from './deviceInfo';
import { reportError } from './errorReporting';
import { IS_SHARED_EDITION } from './edition';

const AuthContext = createContext({ user: null, realUser: null, viewAs: null, startViewAs: (_person) => {}, stopViewAs: () => {}, deleteAccount: async (_groups) => {}, allowed: false, initializing: true, slowInit: false });

// How long startup may wait for "am I signed in?" before the blank screen explains itself.
const SLOW_INIT_MS = 8000;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [slowInit, setSlowInit] = useState(false);
  // The owner looking at the app as someone else: { email, name }. Everything below sees that person as the signed-in
  // user, and writes are refused (see setReadOnly in firebase.js).
  const [viewAs, setViewAs] = useState(null);

  // Shared edition: deleting your own account. While it runs the whole app is replaced by a plain screen, so no screen is
  // still listening to a group you are leaving (they would only report "permission denied"). If it fails, the app returns.
  const [deleting, setDeleting] = useState(false);
  async function deleteAccount(groups) {
    if (!user) return;
    setDeleting(true);
    try {
      await deleteMyAccount(user, groups);
    } catch (err) {
      setDeleting(false);
      throw err;
    }
    if (typeof window !== 'undefined') window.location.replace('/');
  }

  function startViewAs(person) {
    const email = String(person.email).toLowerCase();
    setTenant(null);
    setReadOnly(`viewing as ${person.name}`);
    setViewAs({ email, name: person.name });
  }
  function stopViewAs() {
    setReadOnly(null);
    setTenant(null);
    setViewAs(null);
  }

  useEffect(() => {
    const unsubscribe = subscribeToAuth((u) => {
      // Shared edition: signing out (or in as someone else) must never leave the previous account's open group behind.
      if (IS_SHARED_EDITION) setTenant(null);
      setReadOnly(null);
      setViewAs(null);
      setUser(u);
      setInitializing(false);
      stopWatching();
      stopWatching = () => {};
      if (IS_SHARED_EDITION && u) {
        makeProfile(u, 0);
        touchDevice(u);
        stopWatching = watchOwnDeviceSignOut(u, () => signOutUser().catch((err) => reportError(err, 'Could not sign out when asked')));
      } else {
        current = null;
      }
    });
    // Shared edition: your name (shown to everyone you share with) starts as your Google first name. Offline, it is
    // tried again a little later.
    const timers = new Set();
    function makeProfile(u, attempt) {
      ensureOwnProfile(u).catch((err) => {
        if (attempt >= 4) return reportError(err, 'Could not save your name');
        const timer = setTimeout(() => {
          timers.delete(timer);
          makeProfile(u, attempt + 1);
        }, 10000);
        timers.add(timer);
      });
    }
    // Shared edition: this browser is listed under your account (Admin tab > All Devices; an admin also sees theirs under Personal > Your Devices) with its version, and is
    // refreshed when the app comes back to the front after a while. Never blocks anything; a failure is only skipped.
    let current = null;
    let lastTouch = 0;
    // The owner can ask this browser to sign out (Admin > All Devices). It watches its own record; signing out also removes
    // the record, which clears the request.
    let stopWatching = () => {};
    function touchDevice(u) {
      current = u;
      lastTouch = Date.now();
      recordDevice(u, currentDeviceInfo()).catch(() => {});
    }
    function onVisible() {
      if (typeof document === 'undefined' || document.visibilityState !== 'visible' || !current) return;
      if (Date.now() - lastTouch > 30 * 60 * 1000) touchDevice(current);
    }
    if (IS_SHARED_EDITION && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    return () => {
      unsubscribe();
      stopWatching();
      timers.forEach(clearTimeout);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    if (!initializing) return undefined;
    const timer = setTimeout(() => setSlowInit(true), SLOW_INIT_MS);
    return () => clearTimeout(timer);
  }, [initializing]);

  const allowed = isAllowedUser(user);
  // Not the owner's own account while viewing as someone: just what the screens read.
  const shownUser = viewAs
    ? { uid: `view-as:${viewAs.email}`, email: viewAs.email, displayName: viewAs.name, emailVerified: true }
    : user;

  if (deleting) {
    return (
      <View className="flex-1 items-center justify-center bg-paper px-8">
        <ActivityIndicator />
        <Text className="font-display text-xl text-ink mt-4 mb-1">Deleting your account...</Text>
        <Text className="font-body text-sm text-muted-text text-center">This takes a few seconds. Please keep this page open.</Text>
      </View>
    );
  }

  return (
    <AuthContext.Provider value={{ user: shownUser, realUser: user, viewAs, startViewAs, stopViewAs, deleteAccount, allowed, initializing, slowInit }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
