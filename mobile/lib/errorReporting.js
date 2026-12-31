import { captureException } from './sentry.js';

// A single, app-wide "something failed" surface. Every load (subscription),
// save, and delete failure across this app used to just console.warn and
// show nothing - real on real devices, since nobody watches the Metro log
// on their phone, so a broken sync or a rejected write looked identical to
// success. This is a plain pub-sub singleton (not a React Context) so any
// module - including lib/firebase.js itself, which has no component tree to
// thread a prop through - can report a failure with one call. ConnectionBanner
// is the one subscriber that renders it.
let currentMessage = null;
// The last few failures, newest first. With a single slot, a second failure
// replaced the first before anyone saw it (and failures raised while the
// offline banner was showing were simply lost).
const HISTORY_LIMIT = 5;
let history = [];
let listeners = [];

function notifyListeners() {
  listeners.forEach((listener) => listener(currentMessage, history));
}

// The database's free allowance resets at midnight US Pacific time; this says when that is on this device's clock.
export function limitResetText(now = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  });
  const parts = fmt.formatToParts(now);
  const part = (type) => Number(parts.find((p) => p.type === type).value);
  // Step forward in whole hours/minutes using the actual Pacific wall clock so DST transition days stay exact.
  const y = part('year');
  const m = part('month');
  const d = part('day');
  const nextMidnightUtcGuess = Date.UTC(y, m - 1, d + 1, 8, 0, 0);
  const guessParts = fmt.formatToParts(new Date(nextMidnightUtcGuess));
  const gp = (type) => Number(guessParts.find((p) => p.type === type).value);
  const offsetHours = gp('hour') >= 12 ? gp('hour') - 24 : gp('hour');
  const reset = new Date(nextMidnightUtcGuess - (offsetHours * 60 + gp('minute')) * 60000);
  const time = reset.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return reset.toDateString() === now.toDateString() ? time : `${time} tomorrow`;
}

const limitMessage = () =>
  `Today’s free database limit is used up. What is already on this device still shows; some updates wait until about ${limitResetText()}.`;

// What the database says when it turns a request away, usually one cause behind many failures at once: a browser that
// could not pass the app check, or a sign-in gone stale. A reload has cleared it in practice.
const REFUSED_MESSAGE =
  'The database turned this browser away, so some things may not have loaded or saved. Reload to fix it. If it comes back, sign out and in again, or turn off any VPN or content blocker.';

export function reportError(err, context) {
  const detail = err?.message || String(err);
  // Not something broken, and every failure it causes has the one explanation: one calm line, whatever was being done.
  const limit = err?.code === 'resource-exhausted';
  const refused = err?.code === 'permission-denied';
  currentMessage = limit ? limitMessage() : refused ? REFUSED_MESSAGE : context ? `${context}: ${detail}` : detail;
  console.warn(context ? `${context}: ${detail}` : detail, err);
  captureException(err, context);
  const [latest] = history;
  if (latest && latest.message === currentMessage) {
    history = [{ ...latest, count: latest.count + 1, at: Date.now() }, ...history.slice(1)];
  } else {
    history = [{ message: currentMessage, count: 1, at: Date.now(), limit, refused }, ...history].slice(0, HISTORY_LIMIT);
  }
  notifyListeners();
}

export function clearReportedError() {
  currentMessage = null;
  history = [];
  notifyListeners();
}

// listener(latestMessage, history) - history is [{ message, count, at, limit, refused }], newest first.
export function subscribeToReportedErrors(listener) {
  listeners.push(listener);
  listener(currentMessage, history);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}
