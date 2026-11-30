// Small per-device key-value store used for state that must survive a
// relaunch but has no business living in Firestore (the PIN gate's last
// known lock state, later the appearance preference), in localStorage. It can
// throw (private browsing, storage quota), so every call is wrapped and a
// failure just means "nothing was remembered," never a crash.
export async function getJSON(key, fallback = null) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export async function setJSON(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Best-effort - a device with no writable storage just never remembers.
  }
}
