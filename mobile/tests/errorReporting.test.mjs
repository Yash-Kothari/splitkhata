import test from 'node:test';
import assert from 'node:assert/strict';
import { reportError, clearReportedError, subscribeToReportedErrors, limitResetText } from '../lib/errorReporting.js';
import { SENTRY_ENABLED } from '../lib/sentry.js';

// errorReporting.js imports lib/sentry.js, which has no RN/Metro __DEV__
// global to read in this plain-Node environment - the assertions above
// already prove importing it doesn't throw; this just also pins
// SENTRY_ENABLED to a real boolean (never reports from this test run, since
// EXPO_PUBLIC_SENTRY_DSN is unset here) rather than leaving it unchecked.
test('SENTRY_ENABLED is a boolean and stays off with no DSN configured (this test run)', () => {
  assert.equal(typeof SENTRY_ENABLED, 'boolean');
  assert.equal(SENTRY_ENABLED, false);
});

test('reported errors keep a short newest-first history, folding repeats', () => {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    clearReportedError();
    let latest = null;
    let history = [];
    const unsubscribe = subscribeToReportedErrors((m, h) => { latest = m; history = h; });
    reportError(new Error('first'), 'Save');
    reportError(new Error('second'), 'Load');
    reportError(new Error('second'), 'Load');
    assert.equal(latest, 'Load: second');
    assert.deepEqual(history.map((e) => [e.message, e.count]), [['Load: second', 2], ['Save: first', 1]]);
    for (let i = 0; i < 10; i++) reportError(new Error(`e${i}`));
    assert.equal(history.length, 5, 'capped');
    clearReportedError();
    assert.equal(latest, null);
    assert.deepEqual(history, []);
    unsubscribe();
  } finally {
    console.warn = originalWarn;
  }
});

test('the daily database limit reads as one plain notice, whatever failed', () => {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    clearReportedError();
    let latest = null;
    let history = [];
    const unsubscribe = subscribeToReportedErrors((m, h) => { latest = m; history = h; });
    const quota = Object.assign(new Error('Quota exceeded.'), { code: 'resource-exhausted' });
    reportError(quota, 'Recurring expense generation failed');
    reportError(quota, 'Could not load the portfolio');
    assert.match(latest, /^Today’s free database limit is used up\./);
    assert.doesNotMatch(latest, /Quota|failed/);
    assert.equal(history.length, 1);
    assert.equal(history[0].limit, true);
    clearReportedError();
    unsubscribe();
  } finally {
    console.warn = originalWarn;
  }
});

test('the limit resets at the next midnight US Pacific time, said on the local clock', () => {
  const local = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const said = (iso) => limitResetText(new Date(iso)).replace(' tomorrow', '');
  assert.equal(said('2026-12-04T18:40:30Z'), local('2026-12-05T08:00:00Z'));
  // Summer time moves it an hour earlier.
  assert.equal(said('2026-07-01T01:00:00Z'), local('2026-07-01T07:00:00Z'));
});

test('a refused database request reads as one plain notice that says what to do', () => {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    clearReportedError();
    let latest = null;
    let history = [];
    const unsubscribe = subscribeToReportedErrors((m, h) => { latest = m; history = h; });
    const refused = Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
    reportError(refused, 'Could not load credit cards');
    reportError(refused, 'Could not load categories');
    assert.match(latest, /Reload to fix it/);
    assert.doesNotMatch(latest, /insufficient|credit cards/);
    assert.equal(history.length, 1);
    assert.equal(history[0].refused, true);
    clearReportedError();
    unsubscribe();
  } finally {
    console.warn = originalWarn;
  }
});
