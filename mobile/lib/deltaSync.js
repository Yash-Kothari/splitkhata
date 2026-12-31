// "Fetch only what changed" for the collections that grow without end (see lib/firebase.js). A collection is named by its
// path: 'expenses' in your own app, 'groups/{groupId}/expenses' in the shared one, so each group is tracked on its own.
// The screens read the copy saved on the device (free); this keeps that copy current:
//   1. a full load the first time, and again every week;
//   2. otherwise, only records stamped `changedAt` since the last one seen, plus a short list of what was deleted;
//   3. a count of the database against the copy, and one full load if they differ.
// Firestore itself is passed in as `io`, so the rules here are tested without it (tests/deltaSync.test.mjs).

export const SYNCED_COLLECTIONS = ['expenses', 'cardTransactions'];
export const FULL_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
// Changes are asked for from a little before the last one seen, so nothing falls between two moments.
export const OVERLAP_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
// A first load with nothing saved and no network: stop holding the screens back after this.
export const GIVE_UP_WAITING_MS = 5000;
export const RECOUNT_AFTER_MS = 3000;

const KEY_PREFIX = 'splitkhata_sync_';
export const storageKey = (coll) => `${KEY_PREFIX}${coll}`;
const lastPart = (path) => path.split('/').pop();

// Whether the saved copy can be shown and topped up, or must be loaded again. `cached` is how many records the device holds:
// far fewer than last time means the browser threw the copy away.
export function canTopUp(state, cached, now) {
  if (!state || !(now - state.fullAt < FULL_EVERY_MS) || state.fullAt > now + DAY_MS) return false;
  return cached >= Math.floor(state.count * 0.9);
}

export function createDeltaSync({ io, storage, now = Date.now, wait = (ms) => new Promise((r) => setTimeout(r, ms)), later = setTimeout, warn = console.warn }) {
  const feeds = new Map();

  const load = (coll) => {
    try {
      return JSON.parse(storage.getItem(storageKey(coll))) || null;
    } catch {
      return null;
    }
  };
  const save = (coll, state) => {
    try {
      storage.setItem(storageKey(coll), JSON.stringify(state));
    } catch {
      // No storage: the next visit loads in full, which is only dearer.
    }
  };

  const feedFor = (coll) => {
    if (!feeds.has(coll)) feeds.set(coll, { subscribers: new Set(), ready: false, running: false, run: 0, stops: [], recounted: false });
    return feeds.get(coll);
  };

  const teardown = (feed) => {
    feed.run += 1;
    feed.running = false;
    feed.stops.splice(0).forEach((stop) => stop());
  };

  const markReady = (feed) => {
    if (feed.ready) return;
    feed.ready = true;
    feed.subscribers.forEach((s) => s.ready());
  };

  const fail = (feed, err) => {
    teardown(feed);
    // Subscribing again starts afresh, so someone let back into a group is not shown a copy that was never topped up.
    feed.ready = false;
    feed.subscribers.forEach((s) => s.error?.(err));
  };

  function loadAll(coll, feed) {
    teardown(feed);
    feed.running = true;
    const { run } = feed;
    const live = () => feed.run === run;
    let stop = null;
    let done = false;
    const timer = later(() => live() && markReady(feed), GIVE_UP_WAITING_MS);
    stop = io.listenAll(
      coll,
      (snap) => {
        if (!live() || done) return;
        if (snap.fromCache) {
          if (snap.size > 0) markReady(feed);
          return;
        }
        done = true;
        clearTimeout(timer);
        const state = { fullAt: now(), since: snap.maxChanged || 0, deletedSince: now() - DAY_MS, count: snap.size };
        save(coll, state);
        markReady(feed);
        teardown(feed);
        topUp(coll, feed, state);
      },
      (err) => {
        clearTimeout(timer);
        if (live()) fail(feed, err);
      },
    );
    if (done) stop?.();
    else feed.stops.push(stop);
  }

  async function check(coll, feed, state, run) {
    try {
      await io.settled();
      let counts = await io.counts(coll);
      if (feed.run === run && counts.server !== counts.cached) {
        // Something may simply be on its way: look again before paying for a full load.
        await wait(RECOUNT_AFTER_MS);
        if (feed.run === run) counts = await io.counts(coll);
      }
      if (feed.run !== run) return;
      if (counts.server === counts.cached) {
        state.count = counts.cached;
        save(coll, state);
        return;
      }
      warn(`${coll}: ${counts.cached} on this device, ${counts.server} in the database`);
      // Once a visit, so a difference a full load cannot mend never loads over and over.
      if (feed.recounted) return;
      feed.recounted = true;
      storage.removeItem(storageKey(coll));
      loadAll(coll, feed);
    } catch {
      // Offline or refused: the next visit checks again.
    }
  }

  function topUp(coll, feed, state) {
    feed.running = true;
    const { run } = feed;
    const live = () => feed.run === run;
    const heard = { changes: false, deletions: false };
    let checked = false;
    const maybeCheck = () => {
      if (checked || !heard.changes || !heard.deletions) return;
      checked = true;
      check(coll, feed, state, run);
    };
    const add = (stop) => (live() ? feed.stops.push(stop) : stop());

    add(
      io.listenChanged(
        coll,
        Math.max(0, state.since - OVERLAP_MS),
        (snap) => {
          if (!live() || snap.fromCache) return;
          state.since = Math.max(state.since, snap.maxChanged || 0);
          save(coll, state);
          heard.changes = true;
          maybeCheck();
        },
        (err) => live() && fail(feed, err),
      ),
    );
    add(
      io.listenDeletions(
        coll,
        Math.max(0, state.deletedSince - OVERLAP_MS),
        async (snap) => {
          if (!live() || snap.fromCache) return;
          try {
            await io.settled();
            await Promise.all(snap.items.filter((i) => i.coll === lastPart(coll)).map((i) => io.dropIfGone(coll, i.id)));
          } catch {
            return; // not advanced, so these are looked at again next time
          }
          if (!live()) return;
          state.deletedSince = Math.max(state.deletedSince, snap.maxChanged || 0);
          save(coll, state);
          heard.deletions = true;
          maybeCheck();
        },
        (err) => live() && fail(feed, err),
      ),
    );
  }

  async function start(coll, feed) {
    feed.running = true;
    const { run } = feed;
    let cached = 0;
    try {
      cached = await io.cachedCount(coll);
    } catch {
      cached = 0;
    }
    if (feed.run !== run) return;
    const state = load(coll);
    if (canTopUp(state, cached, now())) {
      markReady(feed);
      topUp(coll, feed, state);
    } else {
      loadAll(coll, feed);
    }
  }

  return {
    // `ready()` is called once the saved copy is fit to show; `error(err)` if keeping it current fails.
    subscribe(coll, subscriber) {
      const feed = feedFor(coll);
      feed.subscribers.add(subscriber);
      if (feed.ready) subscriber.ready();
      if (!feed.running) start(coll, feed);
      // The listeners stay for the visit: opening them again after a long gap would be charged again.
      return () => feed.subscribers.delete(subscriber);
    },
    // Signing out: nothing may keep listening.
    stop() {
      feeds.forEach(teardown);
      feeds.clear();
    },
    // The next visit loads everything again.
    forget() {
      storage.keys().filter((key) => key.startsWith(KEY_PREFIX)).forEach((key) => storage.removeItem(key));
    },
  };
}
