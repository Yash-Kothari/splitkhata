// react-native-web's Alert.alert is an empty function, so every message goes through here.
export function notify(title, message) {
  window.alert(message ? `${title}\n\n${message}` : title);
}

// Confirmations are drawn by the app (components/ConfirmHost.js), not by the browser: a browser pane that blocks pop-ups,
// or a "stop asking" tick, answers a window.confirm with "no" at once, and the button that asked seemed to do nothing.
// With no host mounted (a test) it falls back to the browser's own box.
let host = null;

// Called by ConfirmHost while it is on screen. Returns a function that removes it again.
export function registerConfirmHost(show) {
  host = show;
  return () => {
    if (host === show) host = null;
  };
}

// Resolves true only when the person explicitly confirms. `destructive: false` draws the button as an ordinary one.
/** @param {{ title: string, message?: string, confirmLabel?: string, destructive?: boolean }} options */
export function confirmAsync({ title, message, confirmLabel = 'Confirm', destructive = true }) {
  if (host) return host({ title, message, confirmLabel, destructive });
  return Promise.resolve(window.confirm(message ? `${title}\n\n${message}` : title));
}
