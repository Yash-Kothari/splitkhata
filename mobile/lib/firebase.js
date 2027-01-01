import { reportError } from './errorReporting';
import { getDeviceId } from './deviceInfo';
import { IS_SHARED_EDITION } from './edition';
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import {
  initializeAuth,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  connectAuthEmulator,
  deleteUser,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from '@firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  CACHE_SIZE_UNLIMITED,
  getCountFromServer,
  getDocFromCache,
  getDocsFromCache,
  waitForPendingWrites,
  Timestamp,
  clearIndexedDbPersistence,
  terminate,
  connectFirestoreEmulator,
  collection,
  addDoc as rawAddDoc,
  deleteDoc as rawDeleteDoc,
  updateDoc as rawUpdateDoc,
  deleteField,
  setDoc as rawSetDoc,
  doc,
  getDocs,
  getDocsFromServer,
  getDocFromServer,
  getDoc,
  onSnapshot,
  serverTimestamp,
  query,
  where,
  orderBy,
  writeBatch as rawWriteBatch,
  runTransaction as rawRunTransaction,
  FieldPath,
} from 'firebase/firestore';
import {
  DEFAULT_CATEGORIES as CATEGORIES,
  DEFAULT_TRAVEL_CATEGORIES as TRAVEL_CATEGORIES,
  DEFAULT_PERSONS as PERSONS,
  googleFirstName,
  applyProfileNames,
  personRenameUpdates,
  checkMemberRemoval,
  describeSettlements,
  groupsToCheckForDeletion,
  accountDeletionPlan,
  isExpiredDevice,
  evenSplitsToPin,
  DEFAULT_CURRENCIES as CURRENCIES,
  DEFAULT_PAYMENT_METHODS as PAYMENT_METHODS,
  normalizeLedger,
  getCardBillingCycleKey,
  computeRecurringEntriesToGenerate,
  buildPaymentInstruments,
  resolveInstrument,
  isStatementOnlyCard,
  resolveStrategyParamsForDate,
  inferCardRewardFields,
} from './utils';
import { createDeltaSync, SYNCED_COLLECTIONS } from './deltaSync';

// Admin edition: the same project the web app (yash-kothari.github.io/splitkhata) uses - public
// client config, not a secret; access is enforced by firestore.rules, not by hiding these
// values. Pulled from the deployed web bundle.
// Shared edition: its own, separate Firebase project, configured through EXPO_PUBLIC_FIREBASE_*
// (see docs/SHARED_EDITION.md) - it never touches the admin project's data or rules.
// The expression is spelled out here (not read from edition.js) so the bundler sees a literal and drops
// the admin-only values below from a shared build, instead of shipping another app's identifiers.
const BUILDING_SHARED = process.env.EXPO_PUBLIC_EDITION === 'shared';
const adminFirebaseConfig = BUILDING_SHARED
  ? null
  : {
      apiKey: 'AIzaSyBTKCJR836AU5RwRgNnd8JmHpdDCjHwk6g',
      authDomain: 'splitkhata-96cbd.firebaseapp.com',
      projectId: 'splitkhata-96cbd',
      storageBucket: 'splitkhata-96cbd.firebasestorage.app',
      messagingSenderId: '833405553997',
      appId: '1:833405553997:web:eac064e35ec9f0d0b87b04',
    };
const sharedFirebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};
const firebaseConfig = IS_SHARED_EDITION ? sharedFirebaseConfig : adminFirebaseConfig;

const ALLOWED_EMAILS = new Set(BUILDING_SHARED ? [] : ['yash.sk.kothari@gmail.com', 'kruti.v.sheth@gmail.com']);

// --- Read only (the owner looking at the app as someone else) -----------------------------------
// While set, every write below is refused before it leaves this device. firestore.shared.rules refuses them too; this
// keeps the screens from queuing a change that could never be saved.
let readOnlyReason = null;
export function setReadOnly(reason) {
  readOnlyReason = reason || null;
}
export function isReadOnly() {
  return readOnlyReason !== null;
}
const refuseWrite = () => {
  return Promise.reject(Object.assign(new Error(`Read only: ${readOnlyReason}`), { code: 'read-only' }));
};
// --- Stamps for "fetch only what changed" (lib/deltaSync.js) -------------------------------------
// Every write to a synced collection goes through the functions below, which stamp it `changedAt`; every delete also
// leaves a note in `deletions`, so another device knows to drop its copy. A write that skipped these would not be seen
// by other devices until their weekly full load. The collections are top-level in your own app and under
// groups/{groupId} in the shared one, and each group has its own `deletions`.
const SYNCED_PATH = new RegExp(`^(groups/[^/]+/)?(${SYNCED_COLLECTIONS.join('|')})$`);
const isSyncedCollection = (ref) => SYNCED_PATH.test(ref?.path || '');
const isSyncedDoc = (ref) => isSyncedCollection(ref?.parent);
// The `deletions` list that sits beside a synced collection.
const deletionsBeside = (ref) => (ref.parent ? collection(ref.parent, 'deletions') : collection(ref.firestore, 'deletions'));
const stamped = (data) => ({ ...data, changedAt: serverTimestamp() });
const setArgs = (ref, data, options) => {
  if (!isSyncedDoc(ref)) return options === undefined ? [ref, data] : [ref, data, options];
  if (options === undefined) return [ref, stamped(data)];
  return [ref, stamped(data), options.mergeFields ? { ...options, mergeFields: [...options.mergeFields, 'changedAt'] } : options];
};
// updateDoc takes either an object or field, value pairs.
const updateArgs = (ref, rest) => {
  if (!isSyncedDoc(ref)) return [ref, ...rest];
  return rest.length === 1 ? [ref, stamped(rest[0])] : [ref, ...rest, 'changedAt', serverTimestamp()];
};
// One note for each place (each group) that records were deleted from.
function noteDeletions(writer, refs) {
  const byPlace = new Map();
  refs.forEach((ref) => {
    const beside = deletionsBeside(ref.parent);
    if (!byPlace.has(beside.path)) byPlace.set(beside.path, { beside, items: [] });
    byPlace.get(beside.path).items.push({ coll: ref.parent.id, id: ref.id });
  });
  byPlace.forEach(({ beside, items }) => writer.set(doc(beside), { items, changedAt: serverTimestamp() }));
}

const setDoc = (ref, data, options) => (readOnlyReason ? refuseWrite() : Reflect.apply(rawSetDoc, undefined, setArgs(ref, data, options)));
const addDoc = (ref, data) => (readOnlyReason ? refuseWrite() : rawAddDoc(ref, isSyncedCollection(ref) ? stamped(data) : data));
const updateDoc = (ref, ...rest) => (readOnlyReason ? refuseWrite() : Reflect.apply(rawUpdateDoc, undefined, updateArgs(ref, rest)));
const deleteDoc = (ref) => {
  if (readOnlyReason) return refuseWrite();
  if (!isSyncedDoc(ref)) return rawDeleteDoc(ref);
  const batch = writeBatch(ref.firestore);
  batch.delete(ref);
  return batch.commit();
};
/** @type {typeof rawRunTransaction} */
const runTransaction = (db, update, options) => {
  if (readOnlyReason) return refuseWrite();
  return rawRunTransaction(
    db,
    async (tx) => {
      const deleted = [];
      const wrapped = /** @type {any} */ ({
        get: (ref) => tx.get(ref),
        set: (ref, data, opts) => (Reflect.apply(tx.set, tx, setArgs(ref, data, opts)), wrapped),
        update: (ref, ...rest) => (Reflect.apply(tx.update, tx, updateArgs(ref, rest)), wrapped),
        delete: (ref) => {
          tx.delete(ref);
          if (isSyncedDoc(ref)) deleted.push(ref);
          return wrapped;
        },
      });
      const result = await update(wrapped);
      noteDeletions(tx, deleted);
      return result;
    },
    options,
  );
};
function writeBatch(db) {
  const raw = rawWriteBatch(db);
  const deleted = [];
  const batch = /** @type {any} */ ({
    set: (ref, data, options) => (Reflect.apply(raw.set, raw, setArgs(ref, data, options)), batch),
    update: (ref, ...rest) => (Reflect.apply(raw.update, raw, updateArgs(ref, rest)), batch),
    delete: (ref) => {
      raw.delete(ref);
      if (isSyncedDoc(ref)) deleted.push(ref);
      return batch;
    },
    commit: () => {
      if (readOnlyReason) return refuseWrite();
      // One note for the whole batch, so deleting hundreds of records stays within a batch's size.
      noteDeletions(raw, deleted.splice(0));
      return raw.commit();
    },
  });
  return /** @type {import('firebase/firestore').WriteBatch} */ (batch);
}

const app = initializeApp(firebaseConfig);
// App Check: every database request carries a token that says it came from this app on a real browser, not from a script
// using the public Firebase keys. Switched on by a reCAPTCHA Enterprise site key (EXPO_PUBLIC_APPCHECK_SITE_KEY, set in the
// deploy: SHARED_APPCHECK_SITE_KEY for the shared app, HOME_APPCHECK_SITE_KEY for your own); with none, nothing changes. It
// only blocks anything once "Enforce" is turned on in the Firebase console (docs/SHARED_EDITION.md). Never against the emulator.
const APP_CHECK_SITE_KEY = process.env.EXPO_PUBLIC_APPCHECK_SITE_KEY;
if (APP_CHECK_SITE_KEY && process.env.EXPO_PUBLIC_USE_FIRESTORE_EMULATOR !== 'true') {
  try {
    // (Imported at the top, not with require(): require() picks the CommonJS build, a second copy of firebase/app that the
    // app-check component then registers itself with, and "Component app-check has not been registered" follows.)
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(APP_CHECK_SITE_KEY), isTokenAutoRefreshEnabled: true });
  } catch (err) {
    // The app works without it until enforcement is on; say so rather than stop.
    reportError(err, 'App Check did not start');
  }
}
// No popupRedirectResolver here on purpose. getAuth() installs one, and on startup the SDK
// then waits for Google's hidden sign-in iframe (firebaseapp.com/__/auth/iframe) before it will
// say whether you are signed in - always for the redirect check, and proactively on Safari and
// phones. This app only ever signs in with a popup, so that wait bought nothing, and when the
// iframe never answers (Safari blocking third-party frames, a content blocker) the app stayed
// blank forever. The resolver is handed to signInWithPopup at the moment you sign in instead.
// Persistence is the list getAuth() would have used.
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });
const dbInstance = initializeFirestore(app, {
  // Multi-tab: with the default single-tab manager, a second open tab (or an
  // old page still closing during a reload) failed to get the IndexedDB lock
  // with failed-precondition and silently fell back to a memory-only cache.
  // Unlimited: the default trims the saved copy past 40 MB, and records dropped from it would drop out of the totals.
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager(), cacheSizeBytes: CACHE_SIZE_UNLIMITED }),
});

// A count of writes still in flight, for ConnectionBanner to show "N changes
// waiting to sync" - there was previously no way to tell a stuck save from a
// successful one apart from watching the spinner never stop. `track` never
// swallows the write's own outcome (the returned promise still rejects the
// same way); it only observes it to keep the count and to report a failure
// that nothing else is watching for.
let pendingWriteCount = 0;
let pendingWriteListeners = [];
function notifyPendingWrites() {
  pendingWriteListeners.forEach((listener) => listener(pendingWriteCount));
}
export function subscribeToPendingWrites(listener) {
  pendingWriteListeners.push(listener);
  listener(pendingWriteCount);
  return () => {
    pendingWriteListeners = pendingWriteListeners.filter((l) => l !== listener);
  };
}
function track(promise, context) {
  pendingWriteCount += 1;
  notifyPendingWrites();
  promise
    .catch(() => {}) // the caller's own await/catch still sees the rejection - this just stops it becoming an unhandled one here
    .finally(() => {
      pendingWriteCount -= 1;
      notifyPendingWrites();
    });
  return promise;
}

// Opt-in only (EXPO_PUBLIC_USE_FIRESTORE_EMULATOR=true in mobile/.env) - lets
// development point at a disposable local Firestore + Auth (`firebase
// emulators:start --only firestore,auth` from the repo root) instead of the
// real household's data and a real Google account. Default stays off so a
// plain `npx expo run:ios` always talks to prod, matching the web app's
// behavior.
export const IS_DEV_EMULATOR = __DEV__ && process.env.EXPO_PUBLIC_USE_FIRESTORE_EMULATOR === 'true';

if (IS_DEV_EMULATOR) {
  connectFirestoreEmulator(dbInstance, 'localhost', IS_SHARED_EDITION ? 8090 : 8080); // the shared edition's emulators run on their own ports (firebase.shared.json)
  // disableWarnings: the emulator's own "do not use in production" banner is
  // noise here since IS_DEV_EMULATOR already guarantees __DEV__.
  connectAuthEmulator(auth, IS_SHARED_EDITION ? 'http://localhost:9199' : 'http://localhost:9099', { disableWarnings: true });
}

// --- Where data lives -------------------------------------------------------------------------
// Admin edition: top-level collections ('expenses', 'settings', ...), exactly as always.
// Shared edition: every collection sits under groups/{groupId}/..., and firestore.shared.rules only
// lets that group's members read or write it. The open group is chosen in the Groups tab (setTenant)
// and every ref below is built per call, so it always follows the current group. In the shared
// edition a call made with no group open throws instead of ever falling back to a top-level path.
let tenantId = null;
export function setTenant(id) {
  if ((id || null) !== tenantId) {
    // Per-household "already seeded" memory (below) must not carry over to another household.
    categoriesSeededFlag = false;
    membersSeededFlag = false;
    paymentMethodsSeededFlag = false;
    currenciesSeededFlag = false;
  }
  tenantId = id || null;
}
export function getTenant() {
  return tenantId;
}
function col(name, groupId = tenantId) {
  if (IS_SHARED_EDITION) {
    if (!groupId) throw new Error('No group selected yet');
    return collection(dbInstance, 'groups', groupId, name);
  }
  return collection(dbInstance, name);
}
function docAt(name, id) {
  return id === undefined ? doc(col(name)) : doc(col(name), id);
}
const expensesRef = () => col('expenses');
const categoriesRef = () => col('categories');
const membersRef = () => col('members');
const tripsRef = () => col('trips');
const cashMovementsRef = () => col('cashMovements');
const paymentMethodsRef = () => col('paymentMethods');
const guestsRef = () => col('guests');
const currenciesRef = () => col('currencies');
const creditCardsRef = () => col('creditCards');
const cardTransactionsRef = () => col('cardTransactions');
const cardBillingCyclesRef = () => col('cardBillingCycles');
const cardStatementSummariesRef = () => col('cardStatementSummaries');

// --- Keeping the saved copy current (lib/deltaSync.js) -----------------------------------------
const millis = (docs) => docs.reduce((max, d) => Math.max(max, d.data().changedAt?.toMillis?.() || 0), 0);
const heard = { includeMetadataChanges: true };
const since = (ref, ms) => query(ref, where('changedAt', '>', Timestamp.fromMillis(ms)));
/** @param {import('firebase/firestore').Query} ref */
const listenFor = (ref, next, error) =>
  onSnapshot(ref, heard, (snap) => next({ fromCache: snap.metadata.fromCache, size: snap.size, maxChanged: millis(snap.docs), snap }), error);

// A synced collection is named by its full path: 'expenses', or 'groups/{groupId}/expenses'.
const at = (path) => collection(dbInstance, path);
const deltaSync = createDeltaSync({
  storage: {
    getItem: (key) => globalThis.localStorage?.getItem(key) ?? null,
    setItem: (key, value) => globalThis.localStorage?.setItem(key, value),
    removeItem: (key) => globalThis.localStorage?.removeItem(key),
    keys: () => Object.keys(globalThis.localStorage || {}),
  },
  io: {
    listenAll: (path, next, error) => listenFor(at(path), next, error),
    listenChanged: (path, ms, next, error) => listenFor(since(at(path), ms), next, error),
    listenDeletions: (path, ms, next, error) =>
      listenFor(since(deletionsBeside(at(path)), ms), ({ snap, ...rest }) => next({ ...rest, items: snap.docs.flatMap((d) => d.data().items || []) }), error),
    // Asked for only if this device still holds it; the answer "gone" takes it out of the saved copy.
    dropIfGone: async (path, id) => {
      let saved;
      try {
        saved = await getDocFromCache(doc(at(path), id));
      } catch {
        return;
      }
      if (saved.exists()) await getDocFromServer(doc(at(path), id));
    },
    cachedCount: async (path) => (await getDocsFromCache(at(path))).size,
    counts: async (path) => ({ server: (await getCountFromServer(at(path))).data().count, cached: (await getDocsFromCache(at(path))).size }),
    settled: () => waitForPendingWrites(dbInstance),
  },
});
onAuthStateChanged(auth, (user) => !user && deltaSync.stop());

// A live view of a synced collection, read from the saved copy once that copy is current enough to show.
function onSyncedSnapshot(ref, view, next, onError) {
  let stopView = null;
  const leave = deltaSync.subscribe(ref.path, {
    ready: () => {
      if (!stopView) stopView = onSnapshot(view, { source: 'cache' }, next, onError);
    },
    error: onError,
  });
  return () => {
    leave();
    stopView?.();
  };
}

// Settings > Data & Backup: forget what has been fetched, so the next load reads everything again.
export function reloadAllData() {
  deltaSync.forget();
  globalThis.location?.reload();
}

// Always true on mobile - the Firebase config above is hardcoded, not
// environment-gated the way web's "no config, run in a local-only demo
// mode" branch is. Exists so Settings can share the exact same
// `hasFirebase` check web uses, without needing its local-mode UI at all.
export function isFirebaseConfigured() {
  return true;
}

// Web gates AI Logic behind App Check (reCAPTCHA v3) on top of the base
// config - React Native can't use reCAPTCHA (it's a browser challenge), and
// the native equivalents (App Attest/Play Integrity) need their own Apple/
// Google developer enrollment, so mobile skips App Check entirely for now
// (a deliberate call - not pursuing an Apple Developer Program membership
// just for this, see P1-15). AI Logic still works without it today, since
// App Check only blocks requests once Enforce mode is turned on for the API
// in Firebase Console, which isn't on here - but Firebase's own docs
// (https://firebase.google.com/docs/ai-logic/models, read 2026-09-29) say
// App Check enforcement becomes REQUIRED for Firebase AI Logic across the
// board starting 2026-11-02, not just an opt-in Enforce-mode setting - after
// that date every AI feature here (Ask, Quick Add, receipt scan, category
// suggestion, trip digest) may stop working regardless of this project's own
// Enforce-mode setting, until App Check is added (at minimum for web/
// Android, which don't need a paid Apple enrollment - App Attest is
// iOS-only).
export function isAiConfigured() {
  return isFirebaseConfigured();
}

// A dated, stable model id, not the 'gemini-flash-latest' rolling alias this
// used to point at - "latest" is Google's own moving target, repointed to a
// newer generation on their own schedule with no warning to this app, so
// behavior (prompt adherence, JSON schema strictness, receipt-reading
// accuracy) could silently drift underneath every AI feature at once.
// Confirmed current/GA via Firebase's own supported-models list as of
// 2026-09-29 (https://firebase.google.com/docs/ai-logic/models) - bump this
// by hand (and re-test Ask/Quick Add/receipt scan) when it's time to move
// to a newer generation, rather than it happening automatically. See also
// the App Check note below.
const AI_MODEL_ID = 'gemini-3.8-flash';

// Every AI feature shares one "the network never answered" ceiling - none of
// them had one before, so a stalled request left that feature's spinner
// spinning forever with no way out short of reloading the app.
const AI_TIMEOUT_MS = 25000;
function withAiTimeout(promise) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The AI didn't respond in time - check your connection and try again.")), AI_TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

// The Gemini service regularly answers "high demand" (HTTP 500/503) for a few
// seconds at a time - retry a couple of times before giving up, and say so in
// plain words instead of surfacing the raw API error. A 429/quota error is a
// different situation (retrying immediately just spends the same exhausted
// quota again) - recognized separately and surfaced as its own plain-words
// message with no retry, instead of falling through to whatever raw text the
// SDK happened to produce for it.
async function withAiRetry(call) {
  const delays = [1500, 3500];
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await withAiTimeout(call());
    } catch (err) {
      const message = err?.message || '';
      if (/\b429\b|quota|resource[_-]exhausted|rate.?limit/i.test(message)) {
        throw new Error("You've hit the AI usage limit for now - try again in a few minutes.");
      }
      const busy = /\b(500|503)\b|high demand|overloaded|unavailable/i.test(message);
      if (!busy) throw err;
      if (attempt >= delays.length) throw new Error('The AI service is busy right now - try again in a moment.');
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
  }
}

let aiInitPromise = null;
function ensureAi() {
  if (!isAiConfigured()) return Promise.resolve(null);
  if (!aiInitPromise) {
    aiInitPromise = import('firebase/ai').then(({ getAI, GoogleAIBackend, getGenerativeModel }) => {
      const ai = getAI(app, { backend: new GoogleAIBackend() });
      const model = getGenerativeModel(ai, { model: AI_MODEL_ID });
      return { ai, model, getGenerativeModel };
    }).catch((err) => {
      // Don't cache a failed load (e.g. a flaky network fetching the module) -
      // every AI feature stayed broken until a full reload.
      aiInitPromise = null;
      throw err;
    });
  }
  return aiInitPromise;
}

// Narrates an already-computed summary (see buildTripDigestPrompt in
// utils.js) into plain English - the app does the math, Gemini just writes
// it up, so there's no risk of the AI inventing numbers that don't match
// the ledger.
export async function generateDigest(prompt) {
  const ctx = await ensureAi();
  if (!ctx) throw new Error('AI Logic is not configured.');
  const result = await withAiRetry(() => ctx.model.generateContent(prompt));
  return result.response.text();
}

// Constrains Gemini to return JSON matching the given schema (see
// buildQuickAddSchema / buildCategorySuggestionSchema in utils.js) - a
// fresh model is built per call since the schema differs every time
// (categories/members vary by ledger/trip).
export async function generateStructured(prompt, schema) {
  const ctx = await ensureAi();
  if (!ctx) throw new Error('AI Logic is not configured.');
  const jsonModel = ctx.getGenerativeModel(ctx.ai, {
    model: AI_MODEL_ID,
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
  });
  const result = await withAiRetry(() => jsonModel.generateContent(prompt));
  return JSON.parse(result.response.text());
}

// Same schema-constrained approach as generateStructured, but with an image
// part alongside the text prompt (see buildReceiptExtractionSchema/Prompt in
// utils.js).
export async function extractReceiptFromImage(base64Data, mimeType, prompt, schema) {
  const ctx = await ensureAi();
  if (!ctx) throw new Error('AI Logic is not configured.');
  const jsonModel = ctx.getGenerativeModel(ctx.ai, {
    model: AI_MODEL_ID,
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
  });
  const result = await withAiRetry(() =>
    jsonModel.generateContent([
      { text: prompt },
      { inlineData: { data: base64Data, mimeType } },
    ]),
  );
  return JSON.parse(result.response.text());
}

export function isAllowedUser(user) {
  if (IS_SHARED_EDITION) return Boolean(user?.email && user.emailVerified); // anyone with a verified Google account; their data is scoped by household
  return Boolean(user?.email && user.emailVerified && ALLOWED_EMAILS.has(user.email.toLowerCase()));
}

// --- Groups (shared edition only) ------------------------------------------------------------
// groups/{id} = { ownerUid, memberEmails: [lowercase emails], name, kind: 'group' | 'direct', createdAt }.
// A 'direct' group is the hidden two-person ledger behind "you and Raj" (id direct~<a>~<b>, emails
// sorted). Membership is by verified Google email, so someone can be added before they have ever
// signed in. firestore.shared.rules is what enforces it; this code only reads and writes through it.
// Every member also has a doc in the group's `members` collection ({ name, email }), keyed by their
// email: entries store the member's NAME (as always), and the email is what lets one person be
// recognised across groups for the Personal tab.
export const MAX_GROUP_MEMBERS = 20;

function cleanEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new Error('Enter a valid email address.');
  return clean;
}

const toGroup = (d) => {
  const createdAt = d.data().createdAt?.toDate?.()?.toISOString() ?? null;
  const pending = d.metadata.hasPendingWrites;
  // fromCache: this device's saved copy, not yet confirmed by the server. After a group is deleted, a device that has
  // not heard yet still lists it, and anything that reads inside it is refused.
  return { id: d.id, ...d.data(), createdAt, pending, unsaved: pending && !createdAt, fromCache: d.metadata.fromCache };
};

// Whether this account may look at every group (read only): an admins/{email} record, added by hand in the
// Firebase console. firestore.shared.rules is what enforces it.
export function subscribeToAdmin(email, onData) {
  if (!IS_SHARED_EDITION) return () => {};
  return onSnapshot(doc(dbInstance, 'admins', String(email).toLowerCase()), (snap) => onData(snap.exists()), () => onData(false));
}

// Every group, for the admin screen only: refused for any other account.
export function subscribeToAllGroups(onData, onError) {
  if (!IS_SHARED_EDITION) return () => {};
  return onSnapshot(collection(dbInstance, 'groups'), (snap) => onData(snap.docs.map(toGroup)), onError);
}

export function subscribeToMyGroups(email, onData, onError) {
  if (!IS_SHARED_EDITION) return () => {};
  const q = query(collection(dbInstance, 'groups'), where('memberEmails', 'array-contains', String(email).toLowerCase()));
  return onSnapshot(
    q,
    // Metadata changes too: `pending` is true while the group has changes the server has not taken, and `unsaved`
    // while it has never had the group at all (a new one has no server time yet). Anything that reads INSIDE a group
    // (the rules look the group up) must wait for that - a listener started earlier is rejected and Firestore then
    // drops it for good.
    { includeMetadataChanges: true },
    (snap) => onData(snap.docs.map(toGroup)),
    onError,
  );
}

// Starts a group (or a direct ledger) with the creator as owner and member, plus anyone named in
// `others` ([{ email }]). Records name nobody: each person's name is their own profile (see ensureOwnProfile). Returns { id, saved } at once: `saved` settles when the server has
// answered, which offline is only after reconnecting (see waitForSave). The group doc has to exist
// before its members can be written (the rules look the group up), so these are two writes, queued
// in that order: if the second is lost the group opens with no member docs and ensureOwnMemberDoc
// fills in the creator's.
export function createGroup({ name, kind = 'group', owner, others = [], id }) {
  const ownerEmail = cleanEmail(owner.email);
  const people = [{ email: ownerEmail }];
  for (const o of others) {
    const email = cleanEmail(o.email);
    if (!people.some((p) => p.email === email)) people.push({ email });
  }
  if (people.length > MAX_GROUP_MEMBERS) throw new Error(`A group can have at most ${MAX_GROUP_MEMBERS} people.`);
  const groupRef = id ? doc(dbInstance, 'groups', id) : doc(collection(dbInstance, 'groups'));
  const groupSaved = track(
    setDoc(groupRef, { ownerUid: owner.uid, memberEmails: people.map((p) => p.email), name: String(name).trim(), kind, createdAt: serverTimestamp() }),
    'Could not create the group',
  );
  const batch = writeBatch(dbInstance);
  people.forEach((p) =>
    batch.set(doc(col('members', groupRef.id), p.email), { email: p.email, createdAt: serverTimestamp() }),
  );
  batch.set(doc(col('settings', groupRef.id), 'seed_state'), { members: true }, { merge: true });
  const saved = Promise.all([groupSaved, track(batch.commit(), 'Could not save the group\'s people')]);
  saved.catch(() => {}); // a caller that does not wait still learns of it: whatever it writes to the group is refused too
  return { id: groupRef.id, saved };
}

// Adds someone to the open group (any member may). They see the group as soon as they sign in.
export async function addGroupMember({ email }) {
  if (!tenantId) throw new Error('No group selected yet');
  const clean = cleanEmail(email);
  const ref = doc(dbInstance, 'groups', tenantId);
  await runTransaction(dbInstance, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Group no longer exists.');
    const emails = snap.data().memberEmails || [];
    if (emails.includes(clean)) return;
    if (emails.length >= MAX_GROUP_MEMBERS) throw new Error(`A group can have at most ${MAX_GROUP_MEMBERS} people.`);
    tx.update(ref, { memberEmails: [...emails, clean] });
  });
  await addMemberDocIfMissing(clean);
}

// The person record for an email in the open group. One that exists is never renamed (past entries carry
// that name). Two people may share a name: they are told apart by Gmail (memberLabels).
async function addMemberDocIfMissing(email) {
  const people = (await getDocsFromServer(col('members'))).docs.map((d) => d.data());
  if (people.some((p) => p.email === email)) return;
  // First name the people (their Gmails) on every even split that names nobody, so the newcomer is not counted into past expenses.
  const toPin = evenSplitsToPin(await readOpenGroupExpenses(), people.map((p) => p.email));
  await inBatches(toPin, (batch, { id, updates }) => batch.update(docAt('expenses', id), updates), 'Could not update past expenses');
  await setDoc(doc(col('members'), email), { email, createdAt: serverTimestamp() });
}

// Server reads: a stale or partial copy on this device must not decide who owes what, or leave data behind.
async function readOpenGroupExpenses() {
  return (await getDocsFromServer(expensesRef())).docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function inBatches(items, write, context) {
  for (let i = 0; i < items.length; i += 400) {
    const batch = writeBatch(dbInstance);
    items.slice(i, i + 400).forEach((item) => write(batch, item));
    await track(batch.commit(), context);
  }
}

// Whether someone can be removed from, or leave, the open group (see checkMemberRemoval).
export async function checkGroupMemberRemoval(email) {
  const members = await getDocsFromServer(query(col('members'), orderBy('createdAt', 'asc')));
  const docs = members.docs.map((d) => ({ id: d.id, ...d.data() }));
  return checkMemberRemoval(await readOpenGroupExpenses(), applyProfileNames(docs, await readProfileNames(docs.map((m) => m.id))), cleanEmail(email));
}

// Throws, naming the payments still needed, unless they are settled up. Removing and leaving call it after
// their confirmation too: expenses can change while that is open.
async function requireSettled(email) {
  const check = await checkGroupMemberRemoval(email);
  if (check.openLines.length) throw new Error(`Settle up first:\n${describeSettlements(check.openLines)}`);
  return check;
}

// The owner removes someone who is settled up. Their record stays if any expense counts them, so past
// balances still add up; someone added by mistake leaves no trace.
export async function removeGroupMember(email) {
  if (!tenantId) throw new Error('No group selected yet');
  const clean = cleanEmail(email);
  const check = await requireSettled(clean);
  const ref = doc(dbInstance, 'groups', tenantId);
  const record = doc(col('members'), clean);
  await runTransaction(dbInstance, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Group no longer exists.');
    tx.update(ref, { memberEmails: (snap.data().memberEmails || []).filter((e) => e !== clean) });
    if (!check.onEntries) tx.delete(record);
  });
}

// Everything a group can hold. Deleting a group's document leaves what is under it, so each is cleared.
const GROUP_COLLECTIONS = [
  'expenses', 'categories', 'settings', 'trips', 'cashMovements', 'paymentMethods', 'guests', 'currencies',
  'creditCards', 'cardTransactions', 'cardBillingCycles', 'cardStatementSummaries', 'portfolio', 'members',
  // Last: clearing the records above leaves notes here.
  'deletions',
];

// The owner deletes a group and all of its data, for everyone. Safe to run again if it is interrupted.
export async function deleteGroup(groupId, ownerEmail) {
  const ref = doc(dbInstance, 'groups', groupId);
  // First everyone else loses access, so nothing new arrives while it is cleared. A transaction needs a
  // connection, so offline this stops here with nothing changed.
  await runTransaction(dbInstance, async (tx) => {
    await tx.get(ref);
    tx.update(ref, { memberEmails: [cleanEmail(ownerEmail)] });
  });
  for (const name of GROUP_COLLECTIONS.filter((c) => c !== 'members')) {
    const { docs } = await getDocsFromServer(col(name, groupId));
    await inBatches(docs, (batch, d) => batch.delete(d.ref), 'Could not delete the group\'s data');
  }
  // The people and the group itself go together: at most 20 records, in one commit.
  const members = await getDocsFromServer(col('members', groupId));
  const batch = writeBatch(dbInstance);
  members.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(ref);
  await track(batch.commit(), 'Could not delete the group');
}

// A non-owner who is settled up leaves the open group. Their name stays on past entries, so balances still add up.
export async function leaveGroup(email) {
  const clean = cleanEmail(email);
  await requireSettled(clean);
  const ref = doc(dbInstance, 'groups', tenantId);
  await runTransaction(dbInstance, async (tx) => {
    const snap = await tx.get(ref);
    tx.update(ref, { memberEmails: (snap.data().memberEmails || []).filter((e) => e !== clean) });
  });
}

// ---- Deleting your own account (shared edition) --------------------------------------------------------------
// Whether this account can go, and what would happen group by group (accountDeletionPlan). Reads the server: a stale copy
// on this device must not decide whether you owe anyone.
async function settleCheckFor(groupId, email) {
  const [members, expenses] = await Promise.all([
    getDocsFromServer(query(col('members', groupId), orderBy('createdAt', 'asc'))),
    getDocsFromServer(col('expenses', groupId)),
  ]);
  const docs = members.docs.map((d) => ({ id: d.id, ...d.data() }));
  const named = applyProfileNames(docs, await readProfileNames(docs.map((m) => m.id)));
  return checkMemberRemoval(expenses.docs.map((d) => ({ id: d.id, ...d.data() })), named, email);
}

export async function checkAccountDeletion(user, groups) {
  const email = cleanEmail(user.email);
  const mine = (groups || []).filter((g) => !g.unsaved);
  const checks = {};
  await Promise.all(
    groupsToCheckForDeletion(mine, user.uid, email).map(async (g) => {
      checks[g.id] = await settleCheckFor(g.id, email);
    }),
  );
  return accountDeletionPlan(mine, user.uid, email, checks);
}

// Google asks for a sign-in within the last few minutes before it will delete an account.
const RECENT_SIGN_IN_MS = 4 * 60 * 1000;
async function confirmItIsYou(current) {
  const last = Date.parse(current.metadata?.lastSignInTime || '');
  if (last && Date.now() - last < RECENT_SIGN_IN_MS) return;
  try {
    await reauthenticateWithPopup(current, new GoogleAuthProvider(), browserPopupRedirectResolver);
  } catch (err) {
    if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
      throw new Error('Deleting your account needs you to confirm with Google. Try again and finish the Google window.');
    }
    throw new Error('Could not confirm with Google from here. Sign out, sign in again, then delete your account straight away.');
  }
}

// Removes the account and what is its own: groups only you were in, your place in every other group, your devices, your
// name, then the sign-in itself. Expenses you shared stay for the people you shared them with (they still add up), under the
// first part of your Gmail; one-to-one tabs stay on the other person's side. Safe to run again if it stops part way.
// Needs a connection. The first thing it does is the Google confirmation, so call it straight from the button press.
export async function deleteMyAccount(user, groups) {
  if (isReadOnly()) throw new Error('This account is only being viewed.');
  const email = cleanEmail(user.email);
  const current = auth.currentUser;
  if (!current || String(current.email || '').toLowerCase() !== email) throw new Error('Sign in again first.');
  await confirmItIsYou(current);
  // Re-read the user's groups from the server so a group joined on another device is never orphaned.
  const freshSnap = await getDocsFromServer(query(collection(dbInstance, 'groups'), where('memberEmails', 'array-contains', email)));
  const freshGroups = freshSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const plan = await checkAccountDeletion(user, freshGroups.length ? freshGroups : groups);
  if (plan.blockers.length) throw new Error(plan.blockers.map((b) => b.text).join('\n\n'));
  setTenant(null);
  for (const id of plan.toDelete) await deleteGroup(id, email);
  for (const id of plan.toLeave) {
    const ref = doc(dbInstance, 'groups', id);
    await runTransaction(dbInstance, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      tx.update(ref, { memberEmails: (snap.data().memberEmails || []).filter((e) => e !== email) });
    });
  }
  const devices = await getDocsFromServer(query(collection(dbInstance, 'devices'), where('email', '==', email)));
  await inBatches(devices.docs, (batch, d) => batch.delete(d.ref), 'Could not remove your devices');
  await track(deleteDoc(profileRef(email)), 'Could not remove your name');
  await deleteUser(current);
  // Nothing of the account is left on this device either. Best effort: the page reloads after this anyway.
  try {
    await terminate(dbInstance);
    await clearIndexedDbPersistence(dbInstance);
  } catch {
    // the copy goes when the browser's site data is cleared
  }
}

export async function renameGroup(name) {
  if (!tenantId) throw new Error('No group selected yet');
  await updateDoc(doc(dbInstance, 'groups', tenantId), { name: String(name).trim() });
}

// ---- Profiles: one name per account --------------------------------------------------------------------------------
// A person's name is their account's profile (profiles/{lowercase Gmail}), the same in every group and one-to-one tab. Only
// the account writes it; anyone signed in can look it up by Gmail. A person nobody has signed in as yet has none and shows
// as a placeholder (applyProfileNames).
const profileRef = (email) => doc(dbInstance, 'profiles', cleanEmail(email));

// One listener per Gmail however many groups name them (the Personal tab reads every group at once).
// email -> { unsub, value (undefined until the first answer; null: no profile), callbacks }
const profileListeners = new Map();
function subscribeProfile(email, callback) {
  const key = cleanEmail(email);
  let entry = profileListeners.get(key);
  if (!entry) {
    const created = { value: undefined, callbacks: new Set(), unsub: () => {} };
    entry = created;
    profileListeners.set(key, created);
    created.unsub = onSnapshot(
      profileRef(key),
      (snap) => {
        created.value = snap.exists() ? String(snap.data().name || '').trim() || null : null;
        created.callbacks.forEach((cb) => cb(created.value));
      },
      () => {
        // Not readable: show the placeholder rather than wait for ever.
        created.value = null;
        created.callbacks.forEach((cb) => cb(null));
      },
    );
  }
  const mine = entry;
  mine.callbacks.add(callback);
  if (mine.value !== undefined) callback(mine.value);
  return () => {
    mine.callbacks.delete(callback);
    if (!mine.callbacks.size && profileListeners.get(key) === mine) {
      mine.unsub();
      profileListeners.delete(key);
    }
  };
}

// The names of these Gmails as the server has them now: Map of Gmail -> name (null: no profile).
async function readProfileNames(emails) {
  const names = new Map();
  await Promise.all(
    [...new Set(emails.map(cleanEmail))].map(async (email) => {
      try {
        const snap = await getDocFromServer(profileRef(email));
        names.set(email, snap.exists() ? String(snap.data().name || '').trim() || null : null);
      } catch {
        names.set(email, null);
      }
    }),
  );
  return names;
}

// Your own profile exists once you have signed in: your Google first name to begin with, yours to change after that.
// Never overwrites one that exists. Offline it simply tries again next time.
export async function ensureOwnProfile(user) {
  const email = cleanEmail(user.email);
  const snap = await getDocFromServer(profileRef(email));
  if (snap.exists()) return;
  await track(setDoc(profileRef(email), { name: googleFirstName(user), updatedAt: serverTimestamp() }), 'Could not save your name');
}

// You changing your name, everywhere at once.
export async function setOwnName(email, newName) {
  const name = String(newName || '').trim().slice(0, 40);
  if (!name) throw new Error('Enter a name.');
  await track(setDoc(profileRef(email), { name, updatedAt: serverTimestamp() }), 'Could not rename');
}

// Your own name as it is now (null when you have none yet).
export function subscribeToOwnName(email, onData) {
  return subscribeProfile(email, onData);
}

// A group's person records with each person's profile name attached: [{ id, email, name, provisional, ... }], in the order
// the records were made. It answers once every person's profile has, so a name never flashes as a placeholder first.
/** @param {import('firebase/firestore').Query} q */
function subscribeToMemberProfiles(q, onData, onError, snapshotOptions = {}) {
  let docs = [];
  const names = new Map();
  const unsubs = new Map();
  const emit = () => {
    if (docs.every((d) => names.has(d.email))) onData(applyProfileNames(docs, names));
  };
  const stop = onSnapshot(
    q,
    snapshotOptions,
    (snapshot) => {
      docs = snapshot.docs.map((d) => ({ id: d.id, ...d.data(), email: String(d.data().email || d.id).toLowerCase() }));
      const wanted = new Set(docs.map((d) => d.email));
      for (const [email, unsub] of [...unsubs]) {
        if (wanted.has(email)) continue;
        unsub();
        unsubs.delete(email);
        names.delete(email);
      }
      for (const email of wanted) {
        if (unsubs.has(email)) continue;
        unsubs.set(
          email,
          subscribeProfile(email, (name) => {
            names.set(email, name);
            emit();
          }),
        );
      }
      emit();
    },
    onError,
  );
  return () => {
    stop();
    unsubs.forEach((unsub) => unsub());
    unsubs.clear();
  };
}

// Makes sure the signed-in person has their own member doc in the open group (for a group whose
// creation was interrupted, or one they were added to by someone else).
export async function ensureOwnMemberDoc(user) {
  await addMemberDocIfMissing(String(user.email).toLowerCase());
}

// ---- Devices: where an account is signed in --------------------------------------------------------------------------
// One record per browser (devices/{gmail}~{random device id}): browser, system, app version, first and last time it was
// open. You read, name and remove your own; the owner's admin screen reads all of them. Content is never in them.
const deviceRef = (email, deviceId) => doc(dbInstance, 'devices', `${cleanEmail(email)}~${deviceId}`);

// Called whenever the app opens signed in (and now and then while it stays open). `info` is currentDeviceInfo().
export async function recordDevice(user, info) {
  if (!info) return;
  const email = cleanEmail(user.email);
  const ref = deviceRef(email, info.deviceId);
  const fields = { browser: info.browser, browserVersion: info.browserVersion, os: info.os, kind: info.kind, standalone: info.standalone, appVersion: info.appVersion, origin: info.origin };
  // Not counted as a pending change (no track()): this happens by itself on every open, so the "Syncing 1 change..."
  // banner would show each time for something the person did not do.
  const snap = await getDocFromServer(ref);
  if (snap.exists()) {
    // Everything but the first-seen time and the name you gave it.
    await updateDoc(ref, { ...fields, lastSeen: serverTimestamp() });
    return;
  }
  await setDoc(ref, { email, deviceId: info.deviceId, ...fields, firstSeen: serverTimestamp(), lastSeen: serverTimestamp() });
}

function toDevice(d) {
  const data = d.data();
  return {
    id: d.id,
    ...data,
    firstSeenMs: data.firstSeen?.toMillis?.() ?? null,
    lastSeenMs: data.lastSeen?.toMillis?.() ?? null,
    signOutRequestedMs: data.signOutRequestedAt?.toMillis?.() ?? null,
  };
}
const newestFirst = (a, b) => (b.lastSeenMs || 0) - (a.lastSeenMs || 0);

// Your own devices, most recently open first.
export function subscribeToMyDevices(email, onData, onError) {
  if (!IS_SHARED_EDITION) return () => {};
  const q = query(collection(dbInstance, 'devices'), where('email', '==', cleanEmail(email)));
  return onSnapshot(q, (snap) => onData(snap.docs.map(toDevice).sort(newestFirst)), onError);
}

// Every account's devices, for the admin screen only: refused for any other account.
export function subscribeToAllDevices(onData, onError) {
  if (!IS_SHARED_EDITION) return () => {};
  return onSnapshot(collection(dbInstance, 'devices'), (snap) => onData(snap.docs.map(toDevice).sort(newestFirst)), onError);
}

// Owner only (Admin tab): asks that browser to sign itself out. It does so while it is open and online, or the next time it
// opens (see watchOwnDeviceSignOut); nothing locks the account, so the person can sign straight back in.
export async function requestDeviceSignOut(deviceDocId) {
  await track(updateDoc(doc(dbInstance, 'devices', deviceDocId), { signOutRequestedAt: serverTimestamp() }), 'Could not ask the device to sign out');
}

// Owner only: clears records nobody has opened for DEVICE_EXPIRY_DAYS. Returns how many were cleared. A record that has
// just been refreshed by its browser is refused by the rules and simply skipped.
export async function removeExpiredDevices(devices, nowMs) {
  const expired = devices.filter((d) => isExpiredDevice(d, nowMs));
  let cleared = 0;
  await Promise.all(
    expired.map((d) =>
      deleteDoc(doc(dbInstance, 'devices', d.id))
        .then(() => {
          cleared += 1;
        })
        .catch(() => {}),
    ),
  );
  return cleared;
}

// This browser's own record: calls `onRequested` when the owner has asked it to sign out.
export function watchOwnDeviceSignOut(user, onRequested) {
  const deviceId = getDeviceId();
  if (!deviceId || !user?.email) return () => {};
  return onSnapshot(
    deviceRef(user.email, deviceId),
    (snap) => {
      if (snap.exists() && snap.data().signOutRequestedAt && !snap.metadata.hasPendingWrites) onRequested();
    },
    () => {},
  );
}

// Gives one of your devices a name ("Work laptop"); an empty name takes it off.
export async function nameDevice(email, deviceId, label) {
  const clean = String(label || '').trim().slice(0, 40);
  await track(updateDoc(deviceRef(email, deviceId), { label: clean || deleteField(), lastSeen: serverTimestamp() }), 'Could not name the device');
}

// Takes a device off your list (it comes back, as new, the next time that browser opens the app signed in).
export async function removeDevice(email, deviceId) {
  await track(deleteDoc(deviceRef(email, deviceId)), 'Could not remove the device');
}

// Read-only listeners on a specific group (not necessarily the open one) - the Personal tab adds up
// balances across every group you are in.
export function subscribeToGroupExpenses(groupId, onData, onError) {
  const ref = col('expenses', groupId);
  const q = query(ref, where('ledger', '==', 'household'), orderBy('date', 'desc'));
  const toEntry = (d) => {
    const { changedAt: _stamp, ...data } = d.data();
    return { id: d.id, ...data };
  };
  return onSyncedSnapshot(ref, q, (snapshot) => onData(snapshot.docs.map(toEntry)), onError);
}
// Same order as the open group's own list (subscribeToMembers): who is matched with whom depends on it.
export function subscribeToGroupMembers(groupId, onData, onError) {
  return subscribeToMemberProfiles(query(col('members', groupId), orderBy('createdAt', 'asc')), onData, onError);
}
// One payment recorded across several groups (the Personal tab's Settle Up), all or nothing.
// lines: [{ groupId, entry }].
export async function addExpensesToGroups(lines) {
  const batch = writeBatch(dbInstance);
  lines.forEach(({ groupId, entry }) => batch.set(doc(col('expenses', groupId)), { ...entry, createdAt: serverTimestamp() }));
  await track(batch.commit(), 'Could not record the payment');
}

export function subscribeToAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

// Firebase's own pop-up flow, which returns through the project's firebaseapp.com auth handler. The one exception is an
// iPhone Home Screen app, where the pop-up never reports back: it signs in with the id_token from lib/googleRedirect.js,
// checked against the same firestore.rules allowlist.
export async function signInWithGooglePopup() {
  return signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver);
}

export async function signInWithGoogleIdToken(idToken) {
  const credential = GoogleAuthProvider.credential(idToken);
  return signInWithCredential(auth, credential);
}

// Dev-only shortcut so local testing (IS_DEV_EMULATOR) never has to click
// through a real Google OAuth popup. The Auth emulator's documented "fake
// IdP" format - a JSON blob passed as the id_token - creates/signs in a user
// with these claims without contacting Google, so sign_in_provider and
// email_verified still satisfy firestore.rules' isAllowedUser() check
// against the emulator's own copy of the rules. Throws if pointed at the
// real Auth service, since GoogleAuthProvider.credential(<this JSON blob>)
// isn't a real Google ID token.
export async function signInDevTestUser(email = process.env.EXPO_PUBLIC_DEV_TEST_EMAIL || (BUILDING_SHARED ? 'test@example.com' : 'yash.sk.kothari@gmail.com')) {
  if (!IS_DEV_EMULATOR) throw new Error('signInDevTestUser only works against the Auth emulator (IS_DEV_EMULATOR).');
  const fakeIdToken = JSON.stringify({
    sub: `dev-${email}`,
    email,
    email_verified: true,
    name: email.split('@')[0].split('.')[0].replace(/^./, (c) => c.toUpperCase()),
  });
  const credential = GoogleAuthProvider.credential(fakeIdToken);
  return signInWithCredential(auth, credential);
}

export async function signOutUser() {
  // Shared edition: signing out takes this browser off the account's device list (Admin > All Devices), so the list shows
  // where an account is signed in now. Never holds the sign-out up: offline, or on a slow connection, it gives up after a
  // few seconds and the record simply stays, as it did before.
  if (IS_SHARED_EDITION && auth.currentUser?.email) {
    const deviceId = getDeviceId();
    if (deviceId) {
      const removal = deleteDoc(deviceRef(auth.currentUser.email, deviceId)).catch(() => {});
      await Promise.race([removal, new Promise((resolve) => setTimeout(resolve, 4000))]);
    }
  }
  setTenant(null);
  await signOut(auth);
}

let categoriesSeededFlag = false;
let membersSeededFlag = false;

// Firestore hands over a whole snapshot each time one document changes, and
// mapping it with `snapshot.docs.map(...)` builds a new object for every
// document - so every list row and every sum downstream sees "new" data and
// redoes its work (about 50 ms for a month of entries, on a laptop). This keeps
// the same object for a document until that document actually changes, so
// React.memo and useMemo can skip everything that did not.
function createStableDocs(mapDoc) {
  const cache = new Map();
  return (snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'removed') cache.delete(change.doc.id);
      else cache.set(change.doc.id, mapDoc(change.doc));
    });
    return snapshot.docs.map((d) => {
      let item = cache.get(d.id);
      if (!item) {
        item = mapDoc(d);
        cache.set(d.id, item);
      }
      return item;
    });
  };
}

export function subscribeToExpenses(ledger, onData, onError) {
  const targetLedger = normalizeLedger(ledger);
  const q = query(expensesRef(), where('ledger', '==', targetLedger), orderBy('date', 'desc'));
  const toEntries = createStableDocs((d) => {
    const { changedAt: _stamp, ...data } = d.data();
    return { id: d.id, ...data, createdAt: data.createdAt?.toDate?.()?.toISOString() ?? null };
  });
  return onSyncedSnapshot(expensesRef(), q, (snapshot) => onData(toEntries(snapshot)), onError);
}

// Default lists are seeded at most once per list, ever: a flag doc records
// it in the same batch as the defaults. Without it, an empty snapshot from
// the offline cache (first launch with no network) or two devices starting
// at once seeded a second set, and deleting every item in a list brought
// the defaults back on the next launch.
async function seedOnce(key, writeDefaults) {
  const seedStateRef = docAt('settings', 'seed_state');
  await runTransaction(dbInstance, async (tx) => {
    const state = await tx.get(seedStateRef);
    if (state.exists() && state.data()[key]) return;
    writeDefaults(tx);
    tx.set(seedStateRef, { [key]: true }, { merge: true });
  });
}

async function seedDefaultCategories() {
  await seedOnce('categories', (batch) => {
    // sortOrder keeps the list's order: written in one batch, they all share a creation time.
    const add = (names, ledger) =>
      names.forEach((name, sortOrder) => batch.set(doc(categoriesRef()), { name, ledger, sortOrder, createdAt: serverTimestamp() }));
    add(CATEGORIES, 'household');
    if (!IS_SHARED_EDITION) add(TRAVEL_CATEGORIES, 'travel');
  });
}

// Lists keep their creation order unless a saved sortOrder says otherwise (see
// saveSortOrder); anything added later has no sortOrder and lands at the end.
function sortByOrder(items) {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ao = a.item.sortOrder;
      const bo = b.item.sortOrder;
      if (ao == null && bo == null) return a.index - b.index;
      if (ao == null) return 1;
      if (bo == null) return -1;
      return ao - bo || a.index - b.index;
    })
    .map(({ item }) => item);
}

export async function saveSortOrder(collectionName, orderedIds) {
  const batch = writeBatch(dbInstance);
  orderedIds.forEach((id, index) => batch.update(docAt(collectionName, id), { sortOrder: index }));
  await batch.commit();
}

export function subscribeToCategories(onData, onError) {
  const q = query(categoriesRef(), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    // Metadata changes too, so a cache-only empty result is followed by the
    // server's answer even when that answer is also empty.
    { includeMetadataChanges: true },
    (snapshot) => {
      // An empty result straight from the local cache says nothing about the
      // server: show the defaults, but don't seed until the server confirms.
      if (snapshot.empty && snapshot.metadata.fromCache) {
        onData({ household: [...CATEGORIES], travel: [...TRAVEL_CATEGORIES], rawDocs: [] });
        return;
      }
      if (snapshot.empty && !snapshot.metadata.fromCache && !categoriesSeededFlag) {
        categoriesSeededFlag = true;
        seedDefaultCategories().catch(() => {});
        onData({ household: [...CATEGORIES], travel: [...TRAVEL_CATEGORIES], rawDocs: [] });
        return;
      }
      const household = [];
      const travel = [];
      const rawDocs = [];
      sortByOrder(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))).forEach((item) => {
        rawDocs.push(item);
        if (item.ledger === 'travel') {
          if (item.name) travel.push(item.name);
        } else if (item.name) household.push(item.name);
      });
      onData({ household, travel, rawDocs });
    },
    onError,
  );
}

async function seedDefaultMembers() {
  await seedOnce('members', (batch) => {
    for (const name of PERSONS) {
      batch.set(doc(membersRef()), { name, createdAt: serverTimestamp() });
    }
  });
}

export function subscribeToMembers(onData, onError) {
  const q = query(membersRef(), orderBy('createdAt', 'asc'));
  // Shared edition: a group's people are exactly its member docs (created with the group) - never the admin app's
  // built-in names, and nothing to seed. People are their Gmail (the record's id) everywhere in a group; their names come
  // from their profiles and are only shown (PeopleContext).
  if (IS_SHARED_EDITION) {
    return subscribeToMemberProfiles(q, (rawDocs) => onData({ members: rawDocs.map((m) => m.id), rawDocs }), onError, { includeMetadataChanges: true });
  }
  return onSnapshot(
    q,
    // Metadata changes too, so a cache-only empty result is followed by the
    // server's answer even when that answer is also empty.
    { includeMetadataChanges: true },
    (snapshot) => {
      // An empty result straight from the local cache says nothing about the
      // server: show the defaults, but don't seed until the server confirms.
      if (snapshot.empty && snapshot.metadata.fromCache) {
        onData({ members: [...PERSONS], rawDocs: [] });
        return;
      }
      if (snapshot.empty && !snapshot.metadata.fromCache && !membersSeededFlag) {
        membersSeededFlag = true;
        seedDefaultMembers().catch(() => {});
        onData({ members: [...PERSONS], rawDocs: [] });
        return;
      }
      const members = [];
      const rawDocs = [];
      snapshot.docs.forEach((d) => {
        /** @type {{id: string, name?: string}} */
        const item = { id: d.id, ...d.data() };
        rawDocs.push(item);
        if (item.name) members.push(item.name);
      });
      onData({ members, rawDocs });
    },
    onError,
  );
}

export async function addExpense(entry) {
  const docRef = await track(addDoc(expensesRef(), { ...entry, createdAt: serverTimestamp() }), 'Could not save entry');
  return docRef.id;
}

// Writes multiple expenses as one atomic operation - used for the
// multi-month split, where a single "Add Entry" submit can create a dozen+
// docs. Returns each new doc's id, in the same order as `entries`, so a
// caller can do something per-entry afterward (AddEntryForm's installment
// card-linking pass needs each installment's own id).
export async function addExpensesBatch(entries, cardTransactions = []) {
  if (!entries.length) return [];
  const batch = writeBatch(dbInstance);
  const refs = entries.map(() => doc(expensesRef()));
  entries.forEach((entry, i) => {
    const cardTransaction = cardTransactions[i];
    if (cardTransaction) {
      // The card side rides in the same commit, so an installment set needs one
      // round trip instead of one per installment.
      const cardRef = doc(cardTransactionsRef());
      batch.set(cardRef, { ...cardTransaction, linkedEntryId: refs[i].id, createdAt: serverTimestamp() });
      batch.set(refs[i], { ...entry, cardTransactionId: cardRef.id, createdAt: serverTimestamp() });
    } else {
      batch.set(refs[i], { ...entry, createdAt: serverTimestamp() });
    }
  });
  await track(batch.commit(), 'Could not save entries');
  return refs.map((r) => r.id);
}

// An entry and the card transaction it carries, in one commit - Add Entry used
// to save the entry, wait for the server, then create and link the card
// transaction and wait again. Returns the new entry's id.
export async function addExpenseWithCard(entry, cardTransaction = null) {
  const [id] = await addExpensesBatch([entry], [cardTransaction]);
  return id;
}

export async function updateExpense(id, updates) {
  await track(updateDoc(docAt('expenses', id), updates), 'Could not save changes');
}

// Edit Entry's save as one commit: the entry's own fields plus whatever its
// linked card transaction needs (previously the card side was written and
// awaited first, then the entry - two server round trips back to back).
// cardChange is { kind: 'update', id, updates } (same card, new amount/date),
// { kind: 'replace', oldId, newData } (drop the old one and/or create a new
// one) or { kind: 'none', id } (leave the link as it is). The entry's
// cardTransactionId is set to match.
export async function updateExpenseWithCard(entryId, updates, cardChange = { kind: 'none', id: null }) {
  const batch = writeBatch(dbInstance);
  let cardTransactionId = cardChange.id ?? null;
  if (cardChange.kind === 'update' && cardChange.id) {
    batch.update(docAt('cardTransactions', cardChange.id), cardChange.updates);
  } else if (cardChange.kind === 'replace') {
    if (cardChange.oldId) batch.delete(docAt('cardTransactions', cardChange.oldId));
    cardTransactionId = null;
    if (cardChange.newData) {
      const newRef = doc(cardTransactionsRef());
      batch.set(newRef, { ...cardChange.newData, createdAt: serverTimestamp() });
      cardTransactionId = newRef.id;
    }
  }
  batch.update(docAt('expenses', entryId), { ...updates, cardTransactionId });
  try {
    await track(batch.commit(), 'Could not save changes');
  } catch (err) {
    // The entry points at a card transaction that no longer exists (deleted in
    // the Cards tab): updating it fails the whole commit. Save the entry
    // itself as it was before this change, and say so.
    if (err?.code === 'not-found' && cardChange.kind === 'update') {
      await updateExpense(entryId, { ...updates, cardTransactionId: null });
      reportError(err, 'Saved the entry, but its linked card transaction no longer exists (link cleared)');
      return;
    }
    throw err;
  }
}

export async function deleteExpense(id) {
  await track(deleteDoc(docAt('expenses', id)), 'Could not delete entry');
}

// P1-14: an installment set shares no doc, only a common
// installmentGroupId stamped on each sibling at creation - these look that
// set up and act on every member at once, instead of the user editing/
// deleting each of the N rows one at a time.
export async function updateInstallmentGroup(installmentGroupId, updates) {
  const snap = await getDocs(query(expensesRef(), where('installmentGroupId', '==', installmentGroupId)));
  if (snap.empty) return;
  await inBatches(snap.docs, (batch, d) => batch.update(d.ref, updates), 'Could not update the installment set');
}

// Also cleans up each installment's own linked CardTransaction in the same
// chunked batches so a partial failure never leaves orphaned card rows.
export async function deleteInstallmentGroup(installmentGroupId) {
  const snap = await getDocs(query(expensesRef(), where('installmentGroupId', '==', installmentGroupId)));
  if (snap.empty) return;
  const refs = [];
  snap.docs.forEach((d) => {
    refs.push(d.ref);
    const cardTxnId = d.data().cardTransactionId;
    if (cardTxnId) refs.push(docAt('cardTransactions', cardTxnId));
  });
  await inBatches(refs, (batch, ref) => batch.delete(ref), 'Could not delete the installment set');
}

export function subscribeToHouseholdBudgets(callback) {
  const budgetsDocRef = docAt('settings', 'household_budgets');
  return onSnapshot(
    budgetsDocRef,
    (docSnap) => callback(docSnap.exists() && docSnap.data().budgets ? docSnap.data().budgets : {}),
    (err) => { reportError(err, 'Could not load household budgets'); callback({}); },
  );
}

export function subscribeToPaymentReminderConfig(callback) {
  const configDocRef = docAt('settings', 'payment_reminder_config');
  return onSnapshot(
    configDocRef,
    (docSnap) => {
      const config = docSnap.exists()
        ? {
            enabled: docSnap.data().enabled !== false,
            amountThreshold: Number(docSnap.data().amountThreshold) || 2000,
          }
        : { enabled: true, amountThreshold: 2000 };
      callback(config);
    },
    (err) => { reportError(err, 'Could not load payment reminder settings'); callback({ enabled: true, amountThreshold: 2000 }); },
  );
}

// --- Portfolio (admin edition only; engine in lib/portfolio.js, flow in docs/PORTFOLIO.md) ---
// One small collection, one document per thing:
//   catalog / overlap            the fund list (and benchmark scheme), top holdings for the overlap view
//   sip                          { schedule: [{ from, plan }], plan }: the daily SIP plan over time (plan = the latest)
//   limits                       { items: [...] }: the concentration limits you set
//   txn_<fundKey>                { fundKey, asOf, items: [{ d, u, a }] }: a fund's full transaction history
//   fundinfo                     { funds: { [holdingsKey]: { ter, exitLoad, taxClass, asset, asOf } } }
//   goals / insurance            { items }: goals and insurance policies
//   networth                     { items, log, months }: hand-kept balances and net worth over time
//   targets                      { mix: { equity, international, debt, gold } | null, slabPct }
//   state                        { lastSync: { kite|cas|manual: { date, at } }, lastNavFetchAt }
//   snap_<date>_<source>         one imported snapshot of units and average cost per fund
//   trade_<date>_<id>            a purchase or sale you recorded by hand: { fundKey, kind, date, units, amount }
//   nav_<schemeCode>_<year>      { series: { 'YYYY-MM-DD': nav } }, filled in by the app from the AMFI mirror
// Holdings are only ever imported by the signed-in user from the Portfolio tab; nothing else writes here.
const portfolioRef = () => col('portfolio');

// One read of the whole collection, for the full backup.
export async function getPortfolioDocs() {
  const snapshot = await getDocs(portfolioRef());
  return Object.fromEntries(snapshot.docs.map((d) => [d.id, d.data()]));
}

// Just the policies, for the premium count on the Portfolio tab.
export function subscribeToInsurance(onData, onError) {
  return onSnapshot(doc(portfolioRef(), 'insurance'), (snapshot) => onData(snapshot.data() || null), onError);
}

export function subscribeToPortfolio(onData, onError) {
  return onSnapshot(
    portfolioRef(),
    (snapshot) => {
      const docs = {};
      snapshot.docs.forEach((d) => {
        docs[d.id] = d.data();
      });
      onData(docs);
    },
    onError,
  );
}

// One commit for one confirmed import: the snapshot, which sync record it updates, and (when the file carried them) the catalog,
// overlap data and SIP plan. `writes` comes from buildImportWrites, already merged with what is stored, so one person's import
// never overwrites another's funds, overlap or SIP schedule.
export async function importPortfolioSnapshot({ snapshot, syncKey, syncDate, catalog = null, overlap = null, sip = null, prices = [] }) {
  const batch = writeBatch(dbInstance);
  // Same-day imports from different places or people have different ids, so they do not overwrite each other.
  batch.set(docAt('portfolio', snapshot.id), { ...snapshot.data, createdAt: serverTimestamp() });
  batch.set(docAt('portfolio', 'state'), { lastSync: { [syncKey]: { date: syncDate, at: serverTimestamp() } } }, { merge: true });
  if (catalog) batch.set(docAt('portfolio', 'catalog'), catalog);
  if (overlap) batch.set(docAt('portfolio', 'overlap'), overlap);
  if (sip) batch.set(docAt('portfolio', 'sip'), { ...sip, updatedAt: serverTimestamp() });
  // A stock's price at the import date, saved like a NAV (merged, so earlier prices stay).
  for (const pr of prices) batch.set(docAt('portfolio', `nav_${pr.code}_${pr.year}`), { schemeCode: pr.code, year: Number(pr.year), series: pr.series }, { merge: true });
  await track(batch.commit(), 'Could not save the portfolio snapshot');
}

// A confirmed transaction history: each fund's history is replaced whole, and the units it ends on are saved as a snapshot.
export async function importPortfolioHistory({ histories, snapshot, syncKey = null, syncDate = null }) {
  const batch = writeBatch(dbInstance);
  histories.forEach((h) => batch.set(docAt('portfolio', `txn_${h.key}`), { fundKey: h.key, asOf: h.asOf, items: h.items, createdAt: serverTimestamp() }));
  batch.set(docAt('portfolio', snapshot.id), { ...snapshot.data, createdAt: serverTimestamp() });
  if (syncKey) batch.set(docAt('portfolio', 'state'), { lastSync: { [syncKey]: { date: syncDate, at: serverTimestamp() } } }, { merge: true });
  await track(batch.commit(), 'Could not save the transaction history');
}

// Fund details (expense ratio, exit load, tax and asset class), merged by fund so a partial file keeps the rest.
export async function savePortfolioFundInfo(funds) {
  await track(setDoc(docAt('portfolio', 'fundinfo'), { funds, updatedAt: serverTimestamp() }, { merge: true }), 'Could not save the fund details');
}

export async function savePortfolioTargets({ mix, slabPct, slabPctByOwner }) {
  // Written whole, so a person's rate left blank is cleared.
  await track(setDoc(docAt('portfolio', 'targets'), { mix, slabPct, ...(slabPctByOwner ? { slabPctByOwner } : {}), updatedAt: serverTimestamp() }), 'Could not save the targets');
}

// The hand-kept balances behind Net Worth, written whole, with the totals per person on each day they changed.
export async function savePortfolioNetWorth({ items, log }) {
  // Only these fields are replaced: the monthly figures kept beside them stay.
  const fields = { mergeFields: ['items', 'log', 'updatedAt'] };
  await track(setDoc(docAt('portfolio', 'networth'), { items, log, updatedAt: serverTimestamp() }, fields), 'Could not save the balances');
}

// This month's net worth per person, saved by the app as the Portfolio tab is looked at: { owner: { d, v } }.
export async function savePortfolioNetWorthMonth(month, values) {
  await track(setDoc(docAt('portfolio', 'networth'), { months: { [month]: values } }, { merge: true }), 'Could not save this month’s net worth');
}

// One person's coins on the exchange, replaced whole; anyone else's stay as they are.
export async function savePortfolioCrypto(owner, data) {
  const fields = { mergeFields: [new FieldPath('people', owner), 'updatedAt'] };
  await track(setDoc(docAt('portfolio', 'crypto'), { people: { [owner]: data }, updatedAt: serverTimestamp() }, fields), 'Could not save the crypto holdings');
}

// Monthly pay and assumptions for the Health section, replaced whole; the saved months beside them stay.
export async function savePortfolioHealth({ income, settings }) {
  const fields = { mergeFields: ['income', 'settings', 'updatedAt'] };
  await track(setDoc(docAt('portfolio', 'health'), { income, settings, updatedAt: serverTimestamp() }, fields), 'Could not save the settings');
}

// This month's health scores for one person (or everyone), saved by the app as the section is looked at.
export async function savePortfolioHealthMonth(month, who, record) {
  const fields = { mergeFields: [new FieldPath('months', month, who)] };
  await track(setDoc(docAt('portfolio', 'health'), { months: { [month]: { [who]: record } } }, fields), 'Could not save this month’s health figures');
}

// Goals and insurance policies, each one list typed in Settings.
export async function savePortfolioList(id, items) {
  await track(setDoc(docAt('portfolio', id), { items, updatedAt: serverTimestamp() }), 'Could not save');
}

// NAVs for one scheme, grouped by year: { '2026': { '2026-11-20': 49.2266 } }. Merged, so re-running is harmless.
export async function savePortfolioNavs(schemeCode, byYear) {
  const batch = writeBatch(dbInstance);
  Object.entries(byYear).forEach(([year, series]) => {
    batch.set(docAt('portfolio', `nav_${schemeCode}_${year}`), { schemeCode: String(schemeCode), year: Number(year), series }, { merge: true });
  });
  await track(batch.commit(), 'Could not save NAVs');
}

// A purchase or sale made outside the SIPs. It counts from the day after the latest snapshot, so the next sync
// (which already contains it) never double-counts it.
export async function addPortfolioTrade(trade) {
  const id = `trade_${trade.date}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await track(setDoc(docAt('portfolio', id), { ...trade, createdAt: serverTimestamp() }), 'Could not save the trade');
  return id;
}

export async function deletePortfolioTrade(id) {
  await track(deleteDoc(docAt('portfolio', id)), 'Could not delete the trade');
}

// The SIP plan as a dated schedule (see applySipChange): a change only affects days from its own date.
export async function saveSipSchedule(schedule) {
  const latest = schedule.length ? schedule[schedule.length - 1].plan : {};
  await track(setDoc(docAt('portfolio', 'sip'), { schedule, plan: latest, updatedAt: serverTimestamp() }), 'Could not save the SIP plan');
}

export async function savePortfolioLimits(items) {
  await track(setDoc(docAt('portfolio', 'limits'), { items, updatedAt: serverTimestamp() }), 'Could not save the limits');
}

export async function markPortfolioNavFetched() {
  await track(setDoc(docAt('portfolio', 'state'), { lastNavFetchAt: serverTimestamp() }, { merge: true }), 'Could not save the NAV check time');
}

// --- Trips ---

export function subscribeToTrips(onData, onError) {
  const q = query(tripsRef(), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => onData(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError,
  );
}

// Returns the new trip's id (or null if it was a no-op) so a caller can
// select it right away without relying on its name (P1-4 - tripId is the
// real join key; the name is just a label).
export async function addTripToDb(name, currency, year, existingTrips = [], startDate = null, endDate = null) {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const exists = existingTrips.some((t) => t.name?.trim().toLowerCase() === trimmed.toLowerCase());
  if (exists) return null;
  const ref = await addDoc(tripsRef(), { name: trimmed, currency, year, startDate, endDate, createdAt: serverTimestamp() });
  return ref.id;
}

export async function updateTripInDb(tripId, updates) {
  if (!tripId) return;
  await updateDoc(docAt('trips', tripId), updates);
}

// A rename has zero cascading writes, unlike everything else that used to
// touch a trip's name (deleteTripCascade, saveStartingCash, every travel entry)
// - now that tripId is the real join key (P1-4), the name is purely a label
// on the trip doc itself. Still guarded against colliding with another
// trip's name, the same guard TripPicker's create form already has -
// otherwise a rename could quietly recreate the exact ambiguity this
// migration exists to remove, just for new data instead of old.
export async function renameTripInDb(tripId, newName, existingTrips = []) {
  if (!tripId) return;
  const trimmed = newName.trim();
  if (!trimmed) return;
  const collides = existingTrips.some((t) => t.id !== tripId && t.name?.trim().toLowerCase() === trimmed.toLowerCase());
  if (collides) throw new Error(`"${trimmed}" is already a trip.`);
  await updateTripInDb(tripId, { name: trimmed });
}

// Archiving only hides a trip from TripPicker's default browse list - its
// entries stay fully searchable, askable and exportable. Reversible, unlike
// delete.
export async function archiveTripInDb(tripId, archived) {
  await updateTripInDb(tripId, { archived: Boolean(archived) });
}

// Deleting a trip's household rollup line from Payment History left the trip
// still pointing at it - "Add to Main Ledger" never came back and "Update"
// failed on the missing entry. Clears the pointer on whichever trip holds it
// (normally at most one) in a single write, rather than one updateDoc per
// match with no shared all-or-nothing outcome between them.
export async function clearTripRollupPointer(entryId) {
  if (!entryId) return;
  const snap = await getDocs(query(tripsRef(), where('rolledUpEntryId', '==', entryId)));
  if (snap.empty) return;
  const batch = writeBatch(dbInstance);
  snap.docs.forEach((d) => batch.update(d.ref, { rolledUpEntryId: null, rolledUpAmount: null, rolledUpDebtor: null, rolledUpCreditor: null }));
  await track(batch.commit(), "Could not reset the trip's rollup");
}

// Atomic: the household "rollup" entry for a trip and the trip's own
// rolledUpEntryId/Amount/Debtor/Creditor pointer must always agree - these
// three helpers replace what used to be a separate expense write (create,
// update, or delete) followed by a separate updateTripInDb call, which on a
// mid-way failure left the two out of sync (a deleted rollup entry the trip
// still pointed at, or a newly created one the trip never learned the id of).

export async function clearTripRollupEntry(tripId, entryId) {
  const batch = writeBatch(dbInstance);
  batch.delete(docAt('expenses', entryId));
  if (tripId) {
    batch.update(docAt('trips', tripId), { rolledUpEntryId: null, rolledUpAmount: null, rolledUpDebtor: null, rolledUpCreditor: null });
  }
  await track(batch.commit(), 'Could not update the trip rollup');
}

export async function updateTripRollupEntry(tripId, entryId, entryUpdates, pointerUpdates) {
  const batch = writeBatch(dbInstance);
  batch.update(docAt('expenses', entryId), entryUpdates);
  if (tripId) {
    batch.update(docAt('trips', tripId), pointerUpdates);
  }
  await track(batch.commit(), 'Could not update the trip rollup');
}

export async function createTripRollupEntry(tripId, entryData, pointerData) {
  const entryRef = doc(expensesRef());
  const batch = writeBatch(dbInstance);
  batch.set(entryRef, { ...entryData, createdAt: serverTimestamp() });
  if (tripId) {
    batch.update(docAt('trips', tripId), { ...pointerData, rolledUpEntryId: entryRef.id });
  }
  await track(batch.commit(), 'Could not update the trip rollup');
  return entryRef.id;
}

export async function deleteTripFromDb(tripId) {
  if (!tripId) return;
  await deleteDoc(docAt('trips', tripId));
}

// Deleting a trip used to remove only the trip doc: its entries stayed (still
// counted by search, Ask, exports and the points balance, and adopted by any
// new trip with the same name), its household rollup line stayed in the
// balance for good, and its cash records stayed too. This removes all of it:
// the trip's travel entries and their linked card transactions, its cash
// movements, its household rollup line, then the trip. Needs the server.
export async function deleteTripCascade(trip) {
  if (!trip?.id) return;
  // tripId is the real join key (P1-4), but a legacy entry the backfill
  // missed may still only carry tripName - a single Firestore query can't OR
  // across two different fields, so this runs both and dedupes by doc id,
  // rather than trusting tripId alone and silently leaving orphans behind.
  const dedupeById = (snaps) => {
    const byId = new Map();
    snaps.forEach((snap) => snap.docs.forEach((d) => byId.set(d.id, d)));
    return [...byId.values()];
  };
  const [entriesById, entriesByName, movementsById, movementsByName] = await Promise.all([
    getDocs(query(expensesRef(), where('tripId', '==', trip.id))),
    getDocs(query(expensesRef(), where('tripName', '==', trip.name))),
    getDocs(query(cashMovementsRef(), where('tripId', '==', trip.id))),
    getDocs(query(cashMovementsRef(), where('tripName', '==', trip.name))),
  ]);
  const entryDocs = dedupeById([entriesById, entriesByName]);
  const movementDocs = dedupeById([movementsById, movementsByName]);
  const refs = [];
  entryDocs.forEach((d) => {
    const data = d.data();
    if (normalizeLedger(data.ledger) !== 'travel') return;
    refs.push(d.ref);
    if (data.cardTransactionId) refs.push(docAt('cardTransactions', data.cardTransactionId));
  });
  movementDocs.forEach((d) => refs.push(d.ref));
  if (trip.rolledUpEntryId) refs.push(doc(expensesRef(), trip.rolledUpEntryId));
  refs.push(docAt('trips', trip.id));
  // Batches cap at 500 writes; the trip doc goes last so a partial failure
  // leaves the trip visible to delete again.
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(dbInstance);
    refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

// --- Cash movements (travel ledger - opening balance + ATM withdrawals per trip) ---

export function subscribeToCashMovements(onData, onError) {
  const q = query(cashMovementsRef(), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snapshot) =>
      onData(
        snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
          createdAt: d.data().createdAt?.toDate?.()?.toISOString() ?? null,
        })),
      ),
    onError,
  );
}

// Atomic: an ATM withdrawal is really two records at once - the cash
// movement (what left the card/account) and the shared expense entry
// (where that cash went) - previously two separate calls, which on a
// mid-way failure left a withdrawal in the cash ledger with no matching
// expense (the trip's cash balance and its spend total would disagree).
export async function addWithdrawal(movement, entry) {
  const batch = writeBatch(dbInstance);
  const movementRef = doc(cashMovementsRef());
  batch.set(movementRef, { ...movement, createdAt: serverTimestamp() });
  batch.set(doc(expensesRef()), { ...entry, cashMovementId: movementRef.id, createdAt: serverTimestamp() });
  await track(batch.commit(), 'Could not record the withdrawal');
}

// Starting cash is one record per trip, currency and owner (without a rupee rate there is no owner: one per currency). Each
// lives at a fixed id, so saving again corrects it instead of adding to it; `replacedIds` (see startingCashReplaced) are the
// older records it takes the place of. The caller passes them from the records already on screen, so this works offline.
export async function saveStartingCash(record, replacedIds = []) {
  const id = ['opening', record.tripId, record.currency, record.owner].filter(Boolean).join('_');
  const batch = writeBatch(dbInstance);
  replacedIds.filter((old) => old !== id).forEach((old) => batch.delete(docAt('cashMovements', old)));
  batch.set(doc(cashMovementsRef(), id), { ...record, type: 'opening', createdAt: serverTimestamp() });
  await track(batch.commit(), 'Could not save starting cash');
}

export async function deleteCashMovementFromDb(id) {
  await track(deleteDoc(docAt('cashMovements', id)), 'Could not remove the cash record');
}

// --- Payment methods (travel ledger - "Cash", "Yash Forex", "Kruti Diners", etc.) ---

let paymentMethodsSeededFlag = false;

export function subscribeToPaymentMethods(onData, onError) {
  const q = query(paymentMethodsRef(), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    // Metadata changes too, so a cache-only empty result is followed by the
    // server's answer even when that answer is also empty.
    { includeMetadataChanges: true },
    (snapshot) => {
      // An empty result straight from the local cache says nothing about the
      // server: show the defaults, but don't seed until the server confirms.
      if (snapshot.empty && snapshot.metadata.fromCache) {
        onData({ methods: [...PAYMENT_METHODS], rawDocs: [] });
        return;
      }
      if (snapshot.empty && !snapshot.metadata.fromCache && !paymentMethodsSeededFlag) {
        paymentMethodsSeededFlag = true;
        seedDefaultPaymentMethods().catch(() => {});
        onData({ methods: [...PAYMENT_METHODS], rawDocs: [] });
        return;
      }
      const methods = [];
      const rawDocs = [];
      sortByOrder(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))).forEach((item) => {
        rawDocs.push(item);
        if (item.name) methods.push(item.name);
      });
      onData({ methods, rawDocs });
    },
    onError,
  );
}

async function seedDefaultPaymentMethods() {
  await seedOnce('paymentMethods', (batch) => {
    for (const name of PAYMENT_METHODS) {
      batch.set(doc(paymentMethodsRef()), { name, createdAt: serverTimestamp() });
    }
  });
}

/**
 * @param {string} name
 * @param {Array<{name?: string}>} [existingRawDocs]
 * @param {{type?: string, owner?: string}} [options]
 */
export async function addPaymentMethodToDb(name, existingRawDocs = [], { type, owner } = {}) {
  const trimmed = name.trim();
  if (!trimmed) return;
  const exists = existingRawDocs.some((d) => d.name?.trim().toLowerCase() === trimmed.toLowerCase());
  if (!exists) {
    const docRef = await addDoc(paymentMethodsRef(), {
      name: trimmed,
      ...(type ? { type } : {}),
      ...(owner ? { owner } : {}),
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  }
  return null;
}

// Links each unlinked card to the payment method with the same name (making
// it a Credit method), creating the method when none exists yet.
export async function linkCardsToPaymentMethods(cards, methodDocs) {
  const claimed = new Set(cards.map((c) => c.paymentMethodId).filter(Boolean));
  const docs = [...methodDocs];
  for (const card of cards) {
    const match = docs.find((d) => !claimed.has(d.id) && d.name?.trim().toLowerCase() === card.name.trim().toLowerCase());
    let methodId;
    if (match) {
      methodId = match.id;
      await updateDoc(docAt('paymentMethods', methodId), {
        type: 'credit',
        ...(match.owner || !card.owner ? {} : { owner: card.owner }),
      });
    } else {
      const ref = await addDoc(paymentMethodsRef(), {
        name: card.name.trim(),
        type: 'credit',
        ...(card.owner ? { owner: card.owner } : {}),
        createdAt: serverTimestamp(),
      });
      methodId = ref.id;
      docs.push({ id: methodId, name: card.name });
    }
    claimed.add(methodId);
    await updateDoc(docAt('creditCards', card.id), { paymentMethodId: methodId });
  }
}

export async function updatePaymentMethodInDb(id, { name, type, owner }) {
  if (!id) return;
  await updateDoc(docAt('paymentMethods', id), { name: name.trim(), type: type || 'other', owner: owner || '' });
}

// By id - two methods can share a name (told apart by owner), and deleting
// by name removed whichever came first, not the one tapped.
export async function deletePaymentMethodFromDb(id) {
  if (!id) return;
  await deleteDoc(docAt('paymentMethods', id));
}

// --- Rename / usage guards (P1-5): a category/member/guest historically
// couldn't be renamed at all - deleting and re-adding left every past
// record saying the old name forever - and deleting one still in use
// silently orphaned that history instead of refusing. These read the
// relevant collections once (this app's scale - a household plus
// occasional trip guests, not enterprise volume - makes that fine, and
// Firestore can't query "does this map have key X" or combine an
// array-contains with other filters in one query anyway) and batch every
// doc that needs a change, chunked at 400 writes per commit (Firestore's
// real cap is 500).

async function batchUpdateDocs(collectionRef, computeUpdates) {
  const snap = await getDocs(collectionRef);
  const toUpdate = [];
  snap.docs.forEach((d) => {
    const updates = computeUpdates(d.data(), d);
    if (updates) toUpdate.push({ ref: d.ref, updates });
  });
  for (let i = 0; i < toUpdate.length; i += 400) {
    const batch = writeBatch(dbInstance);
    toUpdate.slice(i, i + 400).forEach(({ ref, updates }) => batch.update(ref, updates));
    await track(batch.commit(), 'Could not update some records');
  }
  return toUpdate.length;
}

// backfillTripIds (P1-4) used to live here - a one-time migration that
// tagged every pre-existing expenses/cashMovements doc with its trip's
// stable id. Removed once it had run successfully in production
// (settings/seed_state.tripIdBackfillV1 - see its summary field for the
// final counts): it was self-gating on that same flag, so leaving it in
// bought nothing further, and every ongoing write already stamps tripId
// directly (AddEntryForm, BalanceStrip, TripSettings). Every read-side
// join still keeps its own permanent tripId-first/tripName-fallback
// (travel.js, TripSettings.js, computeTripCashStats, resolveAskQuery) -
// that safety net doesn't depend on this function existing.

// Shared by members and guests - both are just "a person" as far as
// entries, trips, cards and payment methods are concerned. A guest rename
// additionally touches trip.guests arrays (a member never appears there);
// a member rename touches nothing extra, so one function covers both.
async function renamePersonEverywhere(oldName, newName) {
  const entriesUpdated = await batchUpdateDocs(expensesRef(), (entry) => personRenameUpdates(entry, oldName, newName));

  await batchUpdateDocs(tripsRef(), (trip) => {
    const updates = {};
    let changed = false;
    if (trip.rolledUpDebtor === oldName) {
      updates.rolledUpDebtor = newName;
      changed = true;
    }
    if (trip.rolledUpCreditor === oldName) {
      updates.rolledUpCreditor = newName;
      changed = true;
    }
    if (Array.isArray(trip.guests) && trip.guests.includes(oldName)) {
      updates.guests = trip.guests.map((g) => (g === oldName ? newName : g));
      changed = true;
    }
    if (Array.isArray(trip.notGoing) && trip.notGoing.includes(oldName)) {
      updates.notGoing = trip.notGoing.map((m) => (m === oldName ? newName : m));
      changed = true;
    }
    return changed ? updates : null;
  });

  await batchUpdateDocs(creditCardsRef(), (card) => (card.owner === oldName ? { owner: newName } : null));
  await batchUpdateDocs(paymentMethodsRef(), (pm) => (pm.owner === oldName ? { owner: newName } : null));

  const rulesRef = docAt('settings', 'recurring_rules');
  await track(
    runTransaction(dbInstance, async (tx) => {
      const snap = await tx.get(rulesRef);
      const rules = snap.exists() && Array.isArray(snap.data().rules) ? snap.data().rules : [];
      let changed = false;
      const nextRules = rules.map((r) => {
        if (r.payer !== oldName && r.owedBy !== oldName && !(r.splitShares && Object.prototype.hasOwnProperty.call(r.splitShares, oldName))) {
          return r;
        }
        changed = true;
        const next = { ...r };
        if (r.payer === oldName) next.payer = newName;
        if (r.owedBy === oldName) next.owedBy = newName;
        if (r.splitShares && Object.prototype.hasOwnProperty.call(r.splitShares, oldName)) {
          const { [oldName]: value, ...rest } = r.splitShares;
          next.splitShares = { ...rest, [newName]: value };
        }
        return next;
      });
      if (!changed) return;
      tx.set(rulesRef, { rules: nextRules, updatedAt: serverTimestamp() }, { merge: true });
    }),
    'Could not rename on recurring rules',
  );

  return entriesUpdated;
}

// Counts every record anywhere that still names this person - members and
// guests share the same check, since both are just "a person" in the data.
export async function countRecordsUsingPerson(name) {
  const [entriesSnap, tripsSnap, cardsSnap, pmSnap, rulesSnap] = await Promise.all([
    getDocs(expensesRef()),
    getDocs(tripsRef()),
    getDocs(creditCardsRef()),
    getDocs(paymentMethodsRef()),
    getDoc(docAt('settings', 'recurring_rules')),
  ]);
  let count = 0;
  entriesSnap.docs.forEach((d) => {
    const e = d.data();
    if (e.payer === name || e.owedBy === name) count += 1;
    else if (Array.isArray(e.splitAmong) && e.splitAmong.includes(name)) count += 1;
    else if (e.splitShares && Object.prototype.hasOwnProperty.call(e.splitShares, name)) count += 1;
  });
  tripsSnap.docs.forEach((d) => {
    const t = d.data();
    if (t.rolledUpDebtor === name || t.rolledUpCreditor === name) count += 1;
    if (Array.isArray(t.guests) && t.guests.includes(name)) count += 1;
  });
  cardsSnap.docs.forEach((d) => {
    if (d.data().owner === name) count += 1;
  });
  pmSnap.docs.forEach((d) => {
    if (d.data().owner === name) count += 1;
  });
  if (rulesSnap.exists()) {
    const rules = rulesSnap.data().rules || [];
    rules.forEach((r) => {
      if (r.payer === name || r.owedBy === name || (r.splitShares && Object.prototype.hasOwnProperty.call(r.splitShares, name))) count += 1;
    });
  }
  return count;
}

// --- Guests (a reusable directory, not scoped to one trip - lets a trip
// guest be added by picking their name back up on a later trip instead of
// re-typing it, matching the reuse members/payment methods already get) ---

export function subscribeToGuests(onData, onError) {
  const q = query(guestsRef(), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const guests = [];
      const rawDocs = [];
      snapshot.docs.forEach((d) => {
        const item = { id: d.id, ...d.data() };
        rawDocs.push(item);
        if (item.name) guests.push(item.name);
      });
      onData({ guests, rawDocs });
    },
    onError,
  );
}

export async function addGuestToDb(name, existingRawDocs = []) {
  const trimmed = name.trim();
  if (!trimmed) return;
  const exists = existingRawDocs.some((d) => d.name?.trim().toLowerCase() === trimmed.toLowerCase());
  if (!exists) {
    await addDoc(guestsRef(), { name: trimmed, createdAt: serverTimestamp() });
  }
}

// Renames the guest everywhere - the directory doc, every entry/trip/card/
// payment method that already named them (see renamePersonEverywhere), and
// every trip's guests array that includes them (a guest can be reused
// across trips via this same directory).
export async function renameGuestInDb(oldName, newName, existingRawDocs = []) {
  const trimmedOld = oldName.trim();
  const trimmedNew = newName.trim();
  if (!trimmedOld || !trimmedNew || trimmedOld === trimmedNew) return 0;
  const guestDoc = existingRawDocs.find((d) => d.name?.trim().toLowerCase() === trimmedOld.toLowerCase());
  if (guestDoc?.id) {
    await track(updateDoc(docAt('guests', guestDoc.id), { name: trimmedNew }), 'Could not rename guest');
  }
  return renamePersonEverywhere(trimmedOld, trimmedNew);
}

export async function deleteGuestFromDb(name, rawDocs = []) {
  const trimmed = name.trim();
  if (!trimmed) return;
  const inUseCount = await countRecordsUsingPerson(trimmed);
  if (inUseCount > 0) {
    throw new Error(`"${trimmed}" is still used by ${inUseCount} ${inUseCount === 1 ? 'record' : 'records'} - rename them instead, or edit those first.`);
  }
  const docToDelete = rawDocs.find((d) => d.name?.trim().toLowerCase() === trimmed.toLowerCase());
  if (docToDelete?.id) {
    await deleteDoc(docAt('guests', docToDelete.id));
  }
}

// --- Currencies (read-only for now - management UI is a Settings-screen feature, deferred) ---

let currenciesSeededFlag = false;

export function subscribeToCurrencies(onData, onError) {
  const q = query(currenciesRef(), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    // Metadata changes too, so a cache-only empty result is followed by the
    // server's answer even when that answer is also empty.
    { includeMetadataChanges: true },
    (snapshot) => {
      // An empty result straight from the local cache says nothing about the
      // server: show the defaults, but don't seed until the server confirms.
      if (snapshot.empty && snapshot.metadata.fromCache) {
        onData({ currencies: [...CURRENCIES], rawDocs: [] });
        return;
      }
      if (snapshot.empty && !snapshot.metadata.fromCache && !currenciesSeededFlag) {
        currenciesSeededFlag = true;
        seedDefaultCurrencies().catch(() => {});
        onData({ currencies: [...CURRENCIES], rawDocs: [] });
        return;
      }
      const currencies = [];
      const rawDocs = [];
      snapshot.docs.forEach((d) => {
        /** @type {{id: string, name?: string}} */
        const item = { id: d.id, ...d.data() };
        rawDocs.push(item);
        if (item.name) currencies.push(item.name);
      });
      onData({ currencies, rawDocs });
    },
    onError,
  );
}

async function seedDefaultCurrencies() {
  await seedOnce('currencies', (batch) => {
    for (const name of CURRENCIES) {
      batch.set(doc(currenciesRef()), { name, createdAt: serverTimestamp() });
    }
  });
}

// --- Currencies (add/delete) ---

export async function addCurrencyToDb(name, existingRawDocs = []) {
  const trimmed = name.trim().toUpperCase();
  if (!trimmed) return;
  const exists = existingRawDocs.some((d) => d.name && d.name.trim().toUpperCase() === trimmed);
  if (!exists) {
    await addDoc(currenciesRef(), { name: trimmed, createdAt: serverTimestamp() });
  }
}

export async function deleteCurrencyFromDb(name, rawDocs = []) {
  const trimmed = name.trim().toUpperCase();
  if (!trimmed) return;
  const docToDelete = rawDocs.find((d) => d.name && d.name.trim().toUpperCase() === trimmed);
  if (docToDelete?.id) {
    await deleteDoc(docAt('currencies', docToDelete.id));
    return;
  }
  const q = query(currenciesRef(), where('name', '==', trimmed));
  const snap = await getDocs(q);
  if (!snap.empty) {
    await Promise.all(snap.docs.map((d) => deleteDoc(docAt('currencies', d.id))));
  }
}

// --- Members (add/delete - subscribeToMembers already exists above) ---

export async function addMemberToDb(name, existingRawDocs = []) {
  const trimmed = name.trim();
  if (!trimmed) return;
  const exists = existingRawDocs.some((d) => d.name && d.name.trim().toLowerCase() === trimmed.toLowerCase());
  if (!exists) {
    await addDoc(membersRef(), { name: trimmed, createdAt: serverTimestamp() });
  }
}

// Renames the member everywhere - the roster doc, every entry/trip/card/
// payment method that already named them, and any recurring rule (see
// renamePersonEverywhere).
export async function renameMemberInDb(oldName, newName, existingRawDocs = []) {
  const trimmedOld = oldName.trim();
  const trimmedNew = newName.trim();
  if (!trimmedOld || !trimmedNew || trimmedOld === trimmedNew) return 0;
  const memberDoc = existingRawDocs.find((d) => d.name?.trim().toLowerCase() === trimmedOld.toLowerCase());
  if (memberDoc?.id) {
    await track(updateDoc(docAt('members', memberDoc.id), { name: trimmedNew }), 'Could not rename member');
  }
  return renamePersonEverywhere(trimmedOld, trimmedNew);
}

export async function deleteMemberFromDb(name, rawDocs = []) {
  const trimmed = name.trim();
  if (!trimmed) return;
  const inUseCount = await countRecordsUsingPerson(trimmed);
  if (inUseCount > 0) {
    throw new Error(`"${trimmed}" is still used by ${inUseCount} ${inUseCount === 1 ? 'record' : 'records'} - rename them instead, or edit those first.`);
  }
  const docToDelete = rawDocs.find((d) => d.name && d.name.trim().toLowerCase() === trimmed.toLowerCase());
  if (docToDelete?.id) {
    await deleteDoc(docAt('members', docToDelete.id));
    return;
  }
  const q = query(membersRef(), where('name', '==', trimmed));
  const snap = await getDocs(q);
  if (!snap.empty) {
    await Promise.all(snap.docs.map((d) => deleteDoc(docAt('members', d.id))));
  }
}

// --- Household budgets (save - subscribeToHouseholdBudgets already exists above) ---

// Field-path writes: each only touches its own category's key inside the
// `budgets` map (Firestore deep-merges a nested object under `{merge:
// true}`), rather than overwriting the whole map with whatever this device
// last saw - two people editing different categories at the same time used
// to have the second save silently drop the first's change.
export async function saveHouseholdBudget(category, amount) {
  const budgetsDocRef = docAt('settings', 'household_budgets');
  await track(
    setDoc(budgetsDocRef, { budgets: { [category]: amount }, updatedAt: serverTimestamp() }, { merge: true }),
    'Could not save budget',
  );
}

export async function deleteHouseholdBudget(category) {
  const budgetsDocRef = docAt('settings', 'household_budgets');
  await track(
    setDoc(budgetsDocRef, { budgets: { [category]: deleteField() }, updatedAt: serverTimestamp() }, { merge: true }),
    'Could not remove budget',
  );
}

// A single whole-month cap, separate from the per-category `budgets` map
// above (same doc, sibling field) - "can we afford this month overall,"
// not just per-category. A dedicated listener rather than folding it into
// subscribeToHouseholdBudgets's callback, which every existing caller
// already treats as a flat {category: limit} map.
export function subscribeToOverallBudget(callback) {
  const budgetsDocRef = docAt('settings', 'household_budgets');
  return onSnapshot(
    budgetsDocRef,
    (docSnap) => callback(docSnap.exists() && Number(docSnap.data().overallBudget) > 0 ? Number(docSnap.data().overallBudget) : null),
    (err) => { reportError(err, 'Could not load overall budget'); callback(null); },
  );
}

export async function saveOverallBudget(amount) {
  const budgetsDocRef = docAt('settings', 'household_budgets');
  await track(
    setDoc(budgetsDocRef, { overallBudget: amount, updatedAt: serverTimestamp() }, { merge: true }),
    'Could not save overall budget',
  );
}

export async function deleteOverallBudget() {
  const budgetsDocRef = docAt('settings', 'household_budgets');
  await track(
    setDoc(budgetsDocRef, { overallBudget: deleteField() }, { merge: true }),
    'Could not remove overall budget',
  );
}

// --- Payment reminder config (save - subscribeToPaymentReminderConfig already exists above) ---

// Takes only the field(s) actually changing (e.g. just {enabled}) and
// merges them in, rather than overwriting the whole two-field config with
// this device's full local copy - toggling "enabled" on one phone used to
// be able to revert a threshold edit made moments earlier on the other.
export async function savePaymentReminderConfigToDb(updates) {
  const configDocRef = docAt('settings', 'payment_reminder_config');
  await track(setDoc(configDocRef, { ...updates, updatedAt: serverTimestamp() }, { merge: true }), 'Could not save reminder settings');
}

// --- Recurring expense rules (rent, subscriptions, utilities) - one settings
// doc holding the whole array, matching web's shape exactly. ---

export function subscribeToRecurringRules(callback) {
  const rulesDocRef = docAt('settings', 'recurring_rules');
  return onSnapshot(
    rulesDocRef,
    (docSnap) => callback(docSnap.exists() && Array.isArray(docSnap.data().rules) ? docSnap.data().rules : []),
    (err) => { reportError(err, 'Could not load recurring rules'); callback([]); },
  );
}

// Generates every recurring entry that's due, inside one transaction that
// re-reads the rules from the server: the entries (fixed ids per rule and
// month, see recurringEntryId) and the rules' lastGeneratedMonth commit
// together or not at all, and an entry that already exists - made by the
// other phone, or edited since - is never written over. The old runner
// wrote entries with random ids and saved the rules separately, so two
// devices opening at once, a stale cached snapshot, or a failed rules save
// all produced duplicate rent entries. Needs the server; returns how many
// entries it created.
export async function runRecurringGeneration(currentMonthKey) {
  const rulesRef = docAt('settings', 'recurring_rules');
  const { created, linkable } = await runTransaction(dbInstance, async (tx) => {
    const rulesSnap = await tx.get(rulesRef);
    const rules = rulesSnap.exists() && Array.isArray(rulesSnap.data().rules) ? rulesSnap.data().rules : [];
    const { toCreate, updatedRules } = computeRecurringEntriesToGenerate(rules, currentMonthKey);
    if (!updatedRules) return { created: 0, linkable: [] };
    const refs = toCreate.map((item) => doc(expensesRef(), item.id));
    const existing = await Promise.all(refs.map((ref) => tx.get(ref)));
    let createdCount = 0;
    const linkableEntries = [];
    toCreate.forEach(({ id, ...entry }, index) => {
      if (existing[index].exists()) return;
      tx.set(refs[index], { ...entry, createdAt: serverTimestamp() });
      createdCount += 1;
      if (entry.paymentInstrumentId) linkableEntries.push({ id, ...entry });
    });
    tx.update(rulesRef, { rules: updatedRules, updatedAt: serverTimestamp() });
    return { created: createdCount, linkable: linkableEntries };
  });

  // Best-effort card linking, same reasoning as AddEntryForm's own card
  // link (see addCardTransactionAndLink's call sites): a failure here
  // shouldn't undo entries that already saved fine, and a writeBatch can't
  // safely be combined with the runTransaction above.
  if (linkable.length > 0) {
    try {
      const [paymentMethodsSnap, creditCardsSnap] = await Promise.all([getDocs(paymentMethodsRef()), getDocs(creditCardsRef())]);
      const rawPaymentMethods = paymentMethodsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const creditCardDocs = creditCardsSnap.docs.map((d) => /** @type {import('./types').Card} */ ({ id: d.id, ...d.data() }));
      const instruments = buildPaymentInstruments(rawPaymentMethods, creditCardDocs);
      for (const entry of linkable) {
        const instrument = resolveInstrument(instruments, entry);
        const linkedCard = instrument?.cardId ? creditCardDocs.find((c) => c.id === instrument.cardId) : null;
        const matchedCard = linkedCard && !isStatementOnlyCard(linkedCard) ? linkedCard : null;
        if (!matchedCard) continue;
        try {
          const params = resolveStrategyParamsForDate(matchedCard.strategyParamsHistory, entry.date);
          const fields = inferCardRewardFields(matchedCard, entry.category, params, undefined, { date: entry.date });
          await addCardTransactionAndLink(entry.id, {
            cardId: matchedCard.id,
            amount: entry.amount,
            date: entry.date,
            description: entry.note || entry.category,
            ...fields,
          });
        } catch (err) {
          reportError(err, 'Created a recurring entry, but could not link it to the card');
        }
      }
    } catch (err) {
      reportError(err, 'Created recurring entries, but could not check their card links');
    }
  }

  return created;
}

// Both re-read the rules array from the server inside a transaction rather
// than trusting this device's possibly-stale local copy, then apply the
// add/remove against that fresh copy - adding one rule on one phone while
// deleting a different one on the other used to have whichever save landed
// second silently overwrite the first's change with its own stale snapshot.
export async function addRecurringRule(rule) {
  const rulesRef = docAt('settings', 'recurring_rules');
  await track(
    runTransaction(dbInstance, async (tx) => {
      const snap = await tx.get(rulesRef);
      const rules = snap.exists() && Array.isArray(snap.data().rules) ? snap.data().rules : [];
      tx.set(rulesRef, { rules: [...rules, rule], updatedAt: serverTimestamp() }, { merge: true });
    }),
    'Could not save the recurring rule',
  );
}

// Edits an existing rule in place (category, amount, payer, split, payment
// method, day, frequency, end date, note) - or just flips `active` for
// pause/resume. Re-reads from the server first, same reasoning as
// add/delete above. Editing never touches lastGeneratedMonth, so it can't
// accidentally re-create or skip a month the rule already generated.
export async function updateRecurringRule(ruleId, updates) {
  const rulesRef = docAt('settings', 'recurring_rules');
  await track(
    runTransaction(dbInstance, async (tx) => {
      const snap = await tx.get(rulesRef);
      const rules = snap.exists() && Array.isArray(snap.data().rules) ? snap.data().rules : [];
      tx.set(
        rulesRef,
        { rules: rules.map((r) => (r.id === ruleId ? { ...r, ...updates } : r)), updatedAt: serverTimestamp() },
        { merge: true },
      );
    }),
    'Could not save the recurring rule',
  );
}

export async function deleteRecurringRule(ruleId) {
  const rulesRef = docAt('settings', 'recurring_rules');
  await track(
    runTransaction(dbInstance, async (tx) => {
      const snap = await tx.get(rulesRef);
      const rules = snap.exists() && Array.isArray(snap.data().rules) ? snap.data().rules : [];
      tx.set(rulesRef, { rules: rules.filter((r) => r.id !== ruleId), updatedAt: serverTimestamp() }, { merge: true });
    }),
    'Could not delete the recurring rule',
  );
}

// --- PIN lock config - stored as plain text (not hashed), matching web's
// own storage exactly (a 4-digit device passcode, not an account credential). ---

// Reports enough for decideInitialLock (utils.js) to fail closed instead of
// reading an unproven snapshot as "PIN disabled": `fromCache`/`exists` on a
// normal read, or `{error:true}` when the listener itself fails (offline
// with nothing cached, permission-denied). `pinHash` is the current hashed
// PIN (see lib/pinAuth.js); `legacyPin` is a plaintext PIN saved before
// hashing existed, kept working until the next save overwrites it.
export function subscribeToPinConfig(callback) {
  const pinDocRef = docAt('settings', 'pin_config');
  return onSnapshot(
    pinDocRef,
    { includeMetadataChanges: true },
    (docSnap) => {
      const data = docSnap.exists() ? docSnap.data() : {};
      callback({
        enabled: Boolean(data.enabled),
        pinHash: typeof data.pinHash === 'string' ? data.pinHash : null,
        legacyPin: typeof data.pin === 'string' && data.pin ? data.pin : null,
        fromCache: docSnap.metadata.fromCache,
        exists: docSnap.exists(),
        error: false,
      });
    },
    (err) => {
      reportError(err, 'Could not load security PIN settings');
      callback({ enabled: false, pinHash: null, legacyPin: null, fromCache: false, exists: false, error: true });
    },
  );
}

// `pinHash` (see lib/pinAuth.js's hashPin) replaces the old plaintext `pin`
// field on every save - deleteField() clears it rather than leaving a stale
// plaintext copy next to the hash once a device that still has the PIN
// disabled saves again.
export async function savePinConfigToDb({ pinHash, enabled }) {
  const pinDocRef = docAt('settings', 'pin_config');
  await setDoc(pinDocRef, { pinHash: pinHash || null, pin: deleteField(), enabled: Boolean(enabled), updatedAt: serverTimestamp() }, { merge: true });
}

// --- Credit cards - a handful of user-managed entities, one doc per card. ---

export function subscribeToCreditCards(onData, onError) {
  const q = query(creditCardsRef(), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => onData(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError,
  );
}

export async function addCreditCardToDb(card) {
  const docRef = await addDoc(creditCardsRef(), { ...card, createdAt: serverTimestamp() });
  return docRef.id;
}

export async function updateCreditCardInDb(cardId, updates) {
  if (!cardId) return;
  await updateDoc(docAt('creditCards', cardId), updates);
}

export async function deleteCreditCardFromDb(cardId) {
  if (!cardId) return;
  await deleteDoc(docAt('creditCards', cardId));
}

// --- Card transactions - potentially large over time, a real collection
// like expenses rather than a single settings doc. ---

export function subscribeToCardTransactions(onData, onError) {
  const q = query(cardTransactionsRef(), orderBy('date', 'desc'));
  const toTransactions = createStableDocs((d) => {
    const { changedAt: _stamp, ...data } = d.data();
    return { id: d.id, ...data, createdAt: data.createdAt?.toDate?.()?.toISOString() ?? null };
  });
  return onSyncedSnapshot(cardTransactionsRef(), q, (snapshot) => onData(toTransactions(snapshot)), onError);
}

export async function addCardTransaction(transaction) {
  const docRef = await track(addDoc(cardTransactionsRef(), { ...transaction, createdAt: serverTimestamp() }), 'Could not save card transaction');
  return docRef.id;
}

export async function updateCardTransaction(id, updates) {
  if (!id) return;
  await track(updateDoc(docAt('cardTransactions', id), updates), 'Could not save card transaction');
}

export async function deleteCardTransaction(id) {
  if (!id) return;
  await track(deleteDoc(docAt('cardTransactions', id)), 'Could not delete card transaction');
}

// Atomic: creates a card transaction and stamps the entry it belongs to
// with the new id, in one write - previously two separate calls (create,
// then update the entry), which could leave a card transaction with no
// back-reference on its entry if the connection dropped in between. Callers
// keep their own best-effort try/catch around this (the entry itself was
// already saved by a separate, earlier call) - this only makes the "create
// the card side and link it" pair atomic with each other.
export async function addCardTransactionAndLink(entryId, cardTransaction) {
  const cardTxnRef = doc(cardTransactionsRef());
  const batch = writeBatch(dbInstance);
  batch.set(cardTxnRef, { ...cardTransaction, linkedEntryId: entryId, createdAt: serverTimestamp() });
  batch.update(docAt('expenses', entryId), { cardTransactionId: cardTxnRef.id });
  await track(batch.commit(), 'Could not link the card transaction');
  return cardTxnRef.id;
}

// Atomic swap of a linked card transaction: deletes `oldId` (if given) and
// creates `newData` as one card transaction (if given) in a single write -
// previously a delete followed by a separate create, which on a mid-way
// failure left the entry's old cardTransactionId pointing at a transaction
// that no longer existed (not "kept the old link" the way the catch-and-
// keep-oldTxnId error handling around this assumed). Returns the new
// transaction's id, or null if newData wasn't given (a pure removal).
export async function replaceCardTransaction(oldId, newData) {
  if (!oldId && !newData) return null;
  const batch = writeBatch(dbInstance);
  if (oldId) batch.delete(docAt('cardTransactions', oldId));
  let newId = null;
  if (newData) {
    const newRef = doc(cardTransactionsRef());
    batch.set(newRef, { ...newData, createdAt: serverTimestamp() });
    newId = newRef.id;
  }
  await track(batch.commit(), 'Could not update the linked card transaction');
  return newId;
}

// --- Billing-cycle confirmation records - "did the real statement match
// what we expected, and have the points actually landed." Keyed
// deterministically by `${cardId}|${cycleStart}` so confirming the same
// cycle twice updates the same record instead of creating a duplicate. ---

export function subscribeToCardBillingCycles(onData, onError) {
  return onSnapshot(
    cardBillingCyclesRef(),
    (snapshot) => onData(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError,
  );
}

// Closed statements' headline numbers (shadow phase - written and checked, not yet shown). Its own
// collection, not cardBillingCycles, so it can never shadow a bill/reward you confirmed there.
export function subscribeToStatementSummaries(onData, onError) {
  return onSnapshot(cardStatementSummariesRef(), (snapshot) => onData(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))), onError);
}

export async function saveStatementSummaries(summaries) {
  if (!summaries.length) return;
  const batch = writeBatch(dbInstance);
  summaries.forEach((item) => {
    batch.set(docAt('cardStatementSummaries', getCardBillingCycleKey(item.cardId, item.cycleStart)), { ...item, computedAt: serverTimestamp() });
  });
  await track(batch.commit(), 'Could not save statement summaries');
}

export async function saveCardBillingCycle(cardId, cycleStart, updates) {
  const key = getCardBillingCycleKey(cardId, cycleStart);
  await track(
    setDoc(docAt('cardBillingCycles', key), { cardId, cycleStart, ...updates, updatedAt: serverTimestamp() }, { merge: true }),
    'Could not save card billing cycle',
  );
}

// --- Categories (add/delete - subscribeToCategories already exists above) ---

export async function addCategoryToDb(ledger, name, existingRawDocs = []) {
  const trimmed = name.trim();
  if (!trimmed) return;
  const targetKey = ledger === 'travel' ? 'travel' : 'household';
  const exists = existingRawDocs.some(
    (d) => d.name && d.name.trim().toLowerCase() === trimmed.toLowerCase() && (d.ledger === targetKey || (!d.ledger && targetKey === 'household')),
  );
  if (!exists) {
    await addDoc(categoriesRef(), { name: trimmed, ledger: targetKey, createdAt: serverTimestamp() });
  }
}

// Counts expenses in this ledger still using this category - categories are
// per-ledger, so a household "Rent" and a travel "Rent" are unrelated.
export async function countEntriesUsingCategory(ledger, name) {
  const targetKey = ledger === 'travel' ? 'travel' : 'household';
  const snap = await getDocs(expensesRef());
  return snap.docs.filter((d) => (d.data().ledger || 'household') === targetKey && d.data().category === name).length;
}

// Renames the category doc, every matching entry's category field, the
// household budget (or every trip's per-trip category budget, for travel),
// and any recurring rule using it.
export async function renameCategoryInDb(ledger, oldName, newName, existingRawDocs = []) {
  const trimmedOld = oldName.trim();
  const trimmedNew = newName.trim();
  if (!trimmedOld || !trimmedNew || trimmedOld === trimmedNew) return 0;
  const targetKey = ledger === 'travel' ? 'travel' : 'household';

  const catDoc = existingRawDocs.find(
    (d) => d.name?.trim().toLowerCase() === trimmedOld.toLowerCase() && (d.ledger === targetKey || (!d.ledger && targetKey === 'household')),
  );
  if (catDoc?.id) {
    await track(updateDoc(docAt('categories', catDoc.id), { name: trimmedNew }), 'Could not rename category');
  }

  const entriesUpdated = await batchUpdateDocs(expensesRef(), (entry) =>
    (entry.ledger || 'household') === targetKey && entry.category === trimmedOld ? { category: trimmedNew } : null,
  );

  if (targetKey === 'household') {
    const budgetsDocRef = docAt('settings', 'household_budgets');
    const budgetsSnap = await getDoc(budgetsDocRef);
    const budgets = budgetsSnap.exists() ? budgetsSnap.data().budgets || {} : {};
    if (Object.prototype.hasOwnProperty.call(budgets, trimmedOld)) {
      await track(
        setDoc(
          budgetsDocRef,
          { budgets: { [trimmedOld]: deleteField(), [trimmedNew]: budgets[trimmedOld] }, updatedAt: serverTimestamp() },
          { merge: true },
        ),
        'Could not rename category on the household budget',
      );
    }
  } else {
    await batchUpdateDocs(tripsRef(), (trip) => {
      const cb = trip.categoryBudgets;
      if (!cb || !Object.prototype.hasOwnProperty.call(cb, trimmedOld)) return null;
      const nextBudgets = { ...cb };
      nextBudgets[trimmedNew] = nextBudgets[trimmedOld];
      delete nextBudgets[trimmedOld];
      return { categoryBudgets: nextBudgets };
    });
  }

  if (targetKey === 'household') {
    const rulesRef = docAt('settings', 'recurring_rules');
    await track(
      runTransaction(dbInstance, async (tx) => {
        const snap = await tx.get(rulesRef);
        const rules = snap.exists() && Array.isArray(snap.data().rules) ? snap.data().rules : [];
        if (!rules.some((r) => r.category === trimmedOld)) return;
        tx.set(
          rulesRef,
          { rules: rules.map((r) => (r.category === trimmedOld ? { ...r, category: trimmedNew } : r)), updatedAt: serverTimestamp() },
          { merge: true },
        );
      }),
      'Could not rename category on recurring rules',
    );
  }

  return entriesUpdated;
}

export async function deleteCategoryFromDb(ledger, categoryName, rawDocs = []) {
  const trimmed = categoryName.trim();
  if (!trimmed) return;
  const targetKey = ledger === 'travel' ? 'travel' : 'household';
  const inUseCount = await countEntriesUsingCategory(ledger, trimmed);
  if (inUseCount > 0) {
    throw new Error(`"${trimmed}" is still used by ${inUseCount} ${inUseCount === 1 ? 'entry' : 'entries'} - rename it instead, or edit those entries first.`);
  }
  const docToDelete = rawDocs.find(
    (d) => d.name && d.name.trim().toLowerCase() === trimmed.toLowerCase() && (d.ledger === targetKey || (!d.ledger && targetKey === 'household')),
  );
  if (docToDelete?.id) {
    await deleteDoc(docAt('categories', docToDelete.id));
    return;
  }
  // Fallback by name, limited to this ledger - it used to delete a same-named
  // category from the other ledger too (e.g. travel "Food" and household "Food").
  const q = query(categoriesRef(), where('name', '==', trimmed));
  const snap = await getDocs(q);
  const matches = snap.docs.filter((d) => {
    const docLedger = d.data().ledger;
    return docLedger === targetKey || (!docLedger && targetKey === 'household');
  });
  await Promise.all(matches.map((d) => deleteDoc(docAt('categories', d.id))));
}
