import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeltaSync, canTopUp, storageKey, FULL_EVERY_MS, OVERLAP_MS } from '../lib/deltaSync.js';

const NOW = Date.parse('2026-12-05T00:00:00Z');
const tick = () => new Promise((r) => setImmediate(r));

// A stand-in for Firestore: records what was asked for and lets the test answer.
function rig({ state = null, cached = 0, counts = [{ server: 0, cached: 0 }] } = {}) {
  const store = new Map(state ? [[storageKey('expenses'), JSON.stringify(state)]] : []);
  const log = { all: [], changed: [], deletions: [], dropped: [], stopped: 0, warnings: [] };
  const listen = (list, extra) => (...args) => {
    const [next, error] = args.slice(-2);
    list.push({ next, error, ...extra(args) });
    return () => {
      log.stopped += 1;
    };
  };
  let countIndex = 0;
  const sync = createDeltaSync({
    now: () => NOW,
    wait: async () => {},
    later: () => 0,
    warn: (m) => log.warnings.push(m),
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    io: {
      listenAll: listen(log.all, () => ({})),
      listenChanged: listen(log.changed, (a) => ({ since: a[1] })),
      listenDeletions: listen(log.deletions, (a) => ({ since: a[0] })),
      dropIfGone: async (coll, id) => log.dropped.push(`${coll}/${id}`),
      cachedCount: async () => cached,
      counts: async () => counts[Math.min(countIndex++, counts.length - 1)],
      settled: async () => {},
    },
  });
  const seen = { ready: 0, errors: [] };
  const subscribe = () => sync.subscribe('expenses', { ready: () => (seen.ready += 1), error: (e) => seen.errors.push(e) });
  const saved = () => JSON.parse(store.get(storageKey('expenses')) || 'null');
  return { sync, log, seen, subscribe, saved, store };
}

const fresh = { fullAt: NOW - 1000, since: 5_000_000, deletedSince: NOW - 5000, count: 100 };

test('the saved copy is topped up only while it is recent and still all there', () => {
  assert.equal(canTopUp(null, 100, NOW), false);
  assert.equal(canTopUp(fresh, 100, NOW), true);
  assert.equal(canTopUp(fresh, 40, NOW), false, 'the browser threw it away');
  assert.equal(canTopUp({ ...fresh, fullAt: NOW - FULL_EVERY_MS }, 100, NOW), false, 'a week old');
  assert.equal(canTopUp({ ...fresh, fullAt: NOW + 3 * 86_400_000 }, 100, NOW), false, 'a clock that jumped');
});

test('a first visit loads everything, then asks only for changes', async () => {
  const r = rig({ counts: [{ server: 3, cached: 3 }] });
  r.subscribe();
  await tick();
  assert.equal(r.log.all.length, 1);
  assert.equal(r.seen.ready, 0, 'nothing is shown before the load');
  r.log.all[0].next({ fromCache: false, size: 3, maxChanged: 0 });
  assert.equal(r.seen.ready, 1);
  assert.equal(r.saved().count, 3);
  assert.equal(r.log.changed[0].since, 0);
});

test('a saved copy shows at once and only changes since the last one are asked for', async () => {
  const r = rig({ state: fresh, cached: 100, counts: [{ server: 100, cached: 100 }] });
  r.subscribe();
  await tick();
  assert.equal(r.seen.ready, 1);
  assert.equal(r.log.all.length, 0);
  assert.equal(r.log.changed[0].since, fresh.since - OVERLAP_MS);
  r.log.changed[0].next({ fromCache: false, maxChanged: 9_000_000 });
  r.log.deletions[0].next({ fromCache: false, maxChanged: NOW, items: [{ coll: 'expenses', id: 'a' }, { coll: 'cardTransactions', id: 'b' }] });
  await tick();
  await tick();
  assert.equal(r.saved().since, 9_000_000);
  assert.equal(r.saved().deletedSince, NOW);
  assert.deepEqual(r.log.dropped, ['expenses/a']);
  assert.equal(r.log.all.length, 0, 'the counts agree');
  // A second screen joins the same listeners.
  r.subscribe();
  assert.equal(r.log.changed.length, 1);
  assert.equal(r.seen.ready, 2);
});

test('what is read from the saved copy alone moves nothing on', async () => {
  const r = rig({ state: fresh, cached: 100 });
  r.subscribe();
  await tick();
  r.log.changed[0].next({ fromCache: true, maxChanged: 9_000_000 });
  assert.equal(r.saved().since, fresh.since);
});

test('counts that differ cause one full load, and only one', async () => {
  const r = rig({ state: fresh, cached: 100, counts: [{ server: 99, cached: 100 }] });
  r.subscribe();
  await tick();
  const hear = async (i) => {
    r.log.changed[i].next({ fromCache: false, maxChanged: 0 });
    r.log.deletions[i].next({ fromCache: false, maxChanged: 0, items: [] });
    for (let n = 0; n < 6; n += 1) await tick();
  };
  await hear(0);
  assert.equal(r.log.all.length, 1);
  assert.equal(r.saved(), null);
  r.log.all[0].next({ fromCache: false, size: 99, maxChanged: 0 });
  await hear(1);
  assert.equal(r.log.all.length, 1, 'still different, but not loaded again');
  assert.equal(r.log.warnings.length, 2);
});

test('a count that catches up on a second look costs nothing', async () => {
  const r = rig({ state: fresh, cached: 100, counts: [{ server: 101, cached: 100 }, { server: 101, cached: 101 }] });
  r.subscribe();
  await tick();
  r.log.changed[0].next({ fromCache: false, maxChanged: 0 });
  r.log.deletions[0].next({ fromCache: false, maxChanged: 0, items: [] });
  for (let n = 0; n < 6; n += 1) await tick();
  assert.equal(r.log.all.length, 0);
  assert.equal(r.saved().count, 101);
});

test('a failed listener is reported and started again by the next screen; signing out stops everything', async () => {
  const r = rig({ state: fresh, cached: 100 });
  r.subscribe();
  await tick();
  r.log.changed[0].error(new Error('no'));
  assert.equal(r.seen.errors.length, 1);
  assert.equal(r.log.stopped, 2);
  r.subscribe();
  await tick();
  assert.equal(r.log.changed.length, 2);
  r.sync.stop();
  assert.equal(r.log.stopped, 4);
});

test('reload all forgets what was fetched', async () => {
  const r = rig({ state: fresh, cached: 100 });
  r.sync.forget();
  assert.equal(r.saved(), null);
});
