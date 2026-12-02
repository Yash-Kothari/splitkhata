import { parseDevice } from './utils';
import { APP_VERSION } from './version';

// This browser, as the shared edition's device list records it. Web only: where there is no browser (tests, native) it
// answers null and nothing is recorded.
const ID_KEY = 'splitkhata.deviceId';

// Not a secret, only a name for this browser that should not clash with another's.
function newId() {
  try {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }
}

// One random id per browser profile, kept in its storage: the same browser is always the same device, a cleared one is new.
export function getDeviceId() {
  try {
    let id = window.localStorage.getItem(ID_KEY);
    if (!id || id.length < 8) {
      id = newId();
      window.localStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

export function currentDeviceInfo() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  const deviceId = getDeviceId();
  if (!deviceId) return null;
  let standalone = false;
  try {
    standalone = Boolean(window.matchMedia?.('(display-mode: standalone)').matches || /** @type {any} */ (navigator).standalone);
  } catch {
    standalone = false;
  }
  const parsed = parseDevice(navigator.userAgent, { touchPoints: navigator.maxTouchPoints, standalone });
  return { deviceId, ...parsed, appVersion: APP_VERSION, origin: String(window.location?.host || '').slice(0, 100) };
}
