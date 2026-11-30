// react-native-web's Alert.alert is an empty function, so every confirm and
// error message goes through here, which uses the browser's own dialogs.
export function notify(title, message) {
  window.alert(message ? `${title}\n\n${message}` : title);
}

// Resolves true only when the user explicitly confirms. The browser's dialog has fixed buttons, so only the title and
// message are shown.
/** @param {{ title: string, message?: string, confirmLabel?: string, destructive?: boolean }} options */
export function confirmAsync({ title, message }) {
  return Promise.resolve(window.confirm(message ? `${title}\n\n${message}` : title));
}
