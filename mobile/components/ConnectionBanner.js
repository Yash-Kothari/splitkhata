import { useEffect, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { useColorScheme } from 'nativewind';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { themeColor } from '../lib/theme';
import { shadowStyle } from '../lib/shadow';
import NetInfo from '@react-native-community/netinfo';
import { subscribeToReportedErrors, clearReportedError } from '../lib/errorReporting';
import { subscribeToPendingWrites } from '../lib/firebase';

// NetInfo's web probe sends `HEAD /` to the site root every few seconds. On
// GitHub Pages that root is not this app (it 404s), so the console filled with
// "Failed to load resource" errors - and nothing reads the probe's result
// (the banner uses isConnected alone, see below). Switched off here.
NetInfo.configure({ reachabilityShouldRun: () => false });

// A save that finishes sooner than this is never mentioned: most do, and a notice that flashes by says nothing.
const SLOW_SAVE_MS = 1500;

// RN port of web's ConnectionState (src/components/ConnectionState.jsx).
// Originally scoped to just the "offline" case - Firestore's
// persistentLocalCache (lib/firebase.js) already serves cached reads and
// queues writes for automatic sync while offline with zero code here, so the
// only thing actually missing on mobile was telling the user that's
// happening instead of leaving them to guess whether a save silently
// worked. Web's transient "Syncing with database..." state isn't worth
// replicating - it resolves in a frame off the same local cache and was
// never really visible in practice.
//
// Now also the single visible surface for load/save/delete failures (see
// lib/errorReporting.js) - every subscription and write across this app used
// to just console.warn and show nothing, which on a real phone is
// indistinguishable from success. Offline still takes priority over an error
// message when both are true, since "you're offline" is the more useful and
// more likely explanation.
//
// Deliberately keys off isConnected alone, not isInternetReachable -
// isConnected mirrors navigator.onLine.
// isInternetReachable comes from NetInfo's own ping-based probe, which
// reported false here even on a genuinely online connection (confirmed via
// a live debug build against the deployed site) - almost certainly the
// probe's target getting blocked by a CSP/sandbox/proxy, not a real outage.
// Using it would show "Offline" to plenty of actually-online users.
export default function ConnectionBanner() {
  const [offline, setOffline] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [errorHistory, setErrorHistory] = useState([]);
  const [showAllErrors, setShowAllErrors] = useState(false);
  const [pendingWrites, setPendingWrites] = useState(0);

  useEffect(() => {
    return NetInfo.addEventListener((state) => {
      setOffline(state.isConnected === false);
    });
  }, []);

  useEffect(() => subscribeToPendingWrites(setPendingWrites), []);
  const saving = pendingWrites > 0;
  const [slowSave, setSlowSave] = useState(false);
  useEffect(() => {
    if (!saving) return undefined;
    const timer = setTimeout(() => setSlowSave(true), SLOW_SAVE_MS);
    return () => {
      clearTimeout(timer);
      setSlowSave(false);
    };
  }, [saving]);
  const { colorScheme } = useColorScheme();
  const { bottom: safeBottom } = useSafeAreaInsets();

  useEffect(
    () =>
      subscribeToReportedErrors((message, history) => {
        setErrorMessage(message);
        setErrorHistory(history || []);
        if (!message) setShowAllErrors(false);
      }),
    [],
  );
  const olderErrors = errorHistory.slice(1);

  if (offline) {
    const pendingSuffix = pendingWrites > 0 ? ` (${pendingWrites} change${pendingWrites === 1 ? '' : 's'} waiting to sync)` : '';
    return (
      <View className="px-4 py-2 bg-mustard/20 border-b border-mustard/40">
        <Text className="font-body-medium text-xs text-ink text-center">
          {`Offline - changes will sync when you reconnect${pendingSuffix}`}
        </Text>
      </View>
    );
  }

  if (errorMessage) {
    // The daily database limit is a notice rather than a failure: amber, and no count of how often it was met.
    const limit = !!errorHistory[0]?.limit;
    const tone = limit ? 'text-ink' : 'text-stamp-red';
    return (
      <View className={`px-4 py-2 border-b ${limit ? 'bg-mustard/20 border-mustard/40' : 'bg-stamp-red/10 border-stamp-red/30'}`}>
        <View className="flex-row items-center justify-center gap-3">
          <Text className={`font-body-medium text-xs text-center flex-shrink ${tone}`}>
            {errorMessage}
            {!limit && !errorHistory[0]?.refused && errorHistory[0]?.count > 1 ? ` (×${errorHistory[0].count})` : ''}
          </Text>
          {errorHistory.some((e) => e.refused) && typeof globalThis.location?.reload === 'function' && (
            <Pressable onPress={() => globalThis.location.reload()} hitSlop={8} accessibilityRole="button">
              <Text className={`font-body-semibold text-xs underline ${tone}`}>Reload</Text>
            </Pressable>
          )}
          {olderErrors.length > 0 && (
            <Pressable onPress={() => setShowAllErrors((v) => !v)} hitSlop={8}>
              <Text className={`font-body-semibold text-xs underline ${tone}`}>
                {showAllErrors ? 'Hide' : `+${olderErrors.length} more`}
              </Text>
            </Pressable>
          )}
          <Pressable onPress={clearReportedError} hitSlop={8}>
            <Text className={`font-body-semibold text-xs underline ${tone}`}>Dismiss</Text>
          </Pressable>
        </View>
        {showAllErrors &&
          olderErrors.map((e) => (
            <Text key={`${e.at}-${e.message}`} className={`font-body text-2xs text-center mt-1 ${e.limit ? 'text-ink' : 'text-stamp-red'}`}>
              {e.message}
              {!e.limit && !e.refused && e.count > 1 ? ` (×${e.count})` : ''}
            </Text>
          ))}
      </View>
    );
  }

  // A small pill floating above the bottom bar, on the left (the Ask button has the right): it takes no room, so the page
  // never jumps down and back as saves come and go.
  if (saving && slowSave) {
    return (
      <View pointerEvents="none" accessibilityRole="alert" style={{ position: 'absolute', left: 16, bottom: safeBottom + 76, zIndex: 50 }}>
        <View
          className="flex-row items-center rounded-full border border-ink/10 bg-paper-card px-3.5 py-2"
          style={{ gap: 8, ...shadowStyle({ color: '#000000', x: 0, y: 4, blur: 14, opacity: 0.18 }) }}
        >
          <ActivityIndicator size="small" color={themeColor('ledgerGreen', colorScheme === 'dark')} />
          <Text className="font-body-medium text-xs text-ink">Saving…</Text>
        </View>
      </View>
    );
  }

  return null;
}
