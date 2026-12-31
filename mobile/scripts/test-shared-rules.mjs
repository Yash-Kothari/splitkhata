// Proves the shared edition's data isolation against the real Firestore + Auth emulators running
// firestore.shared.rules (repo root):
//
//   firebase emulators:start --only firestore,auth --config firebase.shared.json --project demo-shared
//   node scripts/test-shared-rules.mjs
//
// It signs in as several fake Google accounts and checks that one group's data can never be read or
// changed by someone who is not in it, and that membership changes follow the rules. Exits non-zero
// if any check fails.
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc,
  collection, query, where, writeBatch, disableNetwork, enableNetwork,
} from 'firebase/firestore';

const FS_PORT = 8090;
const AUTH_PORT = 9199;
let failures = 0;
let checks = 0;

async function login(name, email, { verified = true } = {}) {
  const app = initializeApp({ apiKey: 'fake', projectId: 'demo-shared' }, `${name}-${Math.random()}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://127.0.0.1:${AUTH_PORT}`, { disableWarnings: true });
  const idToken = JSON.stringify({ sub: `uid-${name}`, email, email_verified: verified, name });
  const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', FS_PORT);
  return { db, uid: user.uid, email };
}

async function allowed(label, fn) {
  checks += 1;
  try { await fn(); console.log(`  ok    ${label}`); } catch (err) { failures += 1; console.log(`  FAIL  ${label} - should have worked: ${err.code || err.message}`); }
}
async function denied(label, fn) {
  checks += 1;
  try { await fn(); failures += 1; console.log(`  FAIL  ${label} - should have been denied`); } catch (err) {
    if (err.code === 'permission-denied') console.log(`  ok    ${label}`);
    else { failures += 1; console.log(`  FAIL  ${label} - wrong error: ${err.code || err.message}`); }
  }
}

const group = (owner, name, emails, kind = 'group') => ({ ownerUid: owner.uid, memberEmails: emails, name, kind, createdAt: new Date() });
const directId = (a, b) => { const [x, y] = [a, b].sort(); return `direct~${x}~${y}`; };

const A = await login('alice', 'alice@example.com');
const B = await login('bob', 'bob@example.com');
const C = await login('carol', 'carol@example.com');
const D = await login('dave', 'dave@example.com');
const U = await login('unverified', 'eve@example.com', { verified: false });

console.log('Creating groups');
await allowed('alice creates a group', () => setDoc(doc(A.db, 'groups', 'flat'), group(A, 'Flat', [A.email])));
await allowed('alice creates a group already naming bob', () => setDoc(doc(A.db, 'groups', 'trip'), group(A, 'Goa trip', [A.email, B.email])));
await allowed('bob creates his own group', () => setDoc(doc(B.db, 'groups', 'bobs'), group(B, 'Bob solo', [B.email])));
await denied('a group must list its creator as a member', () => setDoc(doc(C.db, 'groups', 'sneaky'), group(C, 'Sneaky', [A.email])));
await denied('a group cannot name someone else as its owner', () => setDoc(doc(C.db, 'groups', 'sneaky2'), { ...group(C, 'X', [C.email]), ownerUid: A.uid }));
await denied('a group cannot have extra fields', () => setDoc(doc(C.db, 'groups', 'extra'), { ...group(C, 'X', [C.email]), admin: true }));
await denied('a group needs a name', () => setDoc(doc(C.db, 'groups', 'noname'), group(C, '', [C.email])));
await denied('a group cannot start with more than 20 people', () => setDoc(doc(C.db, 'groups', 'big'), group(C, 'Big', [C.email, ...Array.from({ length: 20 }, (_, i) => `p${i}@example.com`)])));
await denied('an unverified email cannot create a group', () => setDoc(doc(U.db, 'groups', 'unv'), group(U, 'Unv', [U.email])));

await allowed('a group and its people queued together offline are both accepted on reconnecting', async () => {
  await disableNetwork(D.db);
  const group$ = setDoc(doc(D.db, 'groups', 'offline'), group(D, 'Offline', [D.email]));
  const people = writeBatch(D.db);
  people.set(doc(D.db, 'groups', 'offline', 'members', D.email), { name: 'Dave', email: D.email });
  people.set(doc(D.db, 'groups', 'offline', 'settings', 'seed_state'), { members: true }, { merge: true });
  const both = Promise.all([group$, people.commit()]);
  await enableNetwork(D.db);
  await both;
});

console.log('Direct (1:1) ledgers');
await allowed('alice starts a direct ledger with carol', () => setDoc(doc(A.db, 'groups', directId(A.email, C.email)), group(A, 'Alice & Carol', [A.email, C.email], 'direct')));
await denied('a direct ledger id must match its two emails', () => setDoc(doc(A.db, 'groups', 'direct~wrong~id'), group(A, 'x', [A.email, D.email], 'direct')));
await denied('dave cannot squat on alice & carol\'s direct id', () => setDoc(doc(D.db, 'groups', directId(A.email, C.email)), group(D, 'x', [D.email, C.email], 'direct')));
await denied('a direct ledger has exactly two people', () => setDoc(doc(A.db, 'groups', directId(A.email, D.email)), group(A, 'x', [A.email, D.email, B.email], 'direct')));
await denied('nobody can overwrite an existing direct ledger', () => setDoc(doc(A.db, 'groups', directId(A.email, C.email)), group(A, 'Alice & Carol again', [A.email, C.email], 'direct')));
await allowed('carol reads the direct ledger alice started', () => getDoc(doc(C.db, 'groups', directId(A.email, C.email))));
await allowed('carol writes an expense in it', () => setDoc(doc(C.db, 'groups', directId(A.email, C.email), 'expenses', 'x1'), { amount: 50 }));
await denied('dave cannot read the direct ledger', () => getDoc(doc(D.db, 'groups', directId(A.email, C.email))));
await denied('dave cannot read its expenses', () => getDoc(doc(D.db, 'groups', directId(A.email, C.email), 'expenses', 'x1')));
await denied('carol cannot add a third person to a direct ledger', () => updateDoc(doc(C.db, 'groups', directId(A.email, C.email)), { memberEmails: [A.email, C.email, D.email] }));

console.log('Isolation between groups');
await allowed('alice writes an expense in the flat', () => setDoc(doc(A.db, 'groups', 'flat', 'expenses', 'e1'), { amount: 100, note: 'alice private' }));
await allowed('alice writes settings in the flat', () => setDoc(doc(A.db, 'groups', 'flat', 'settings', 'seed_state'), { categories: true }));
await allowed('alice reads her expense', () => getDoc(doc(A.db, 'groups', 'flat', 'expenses', 'e1')));
await denied('bob cannot read the flat\'s expense', () => getDoc(doc(B.db, 'groups', 'flat', 'expenses', 'e1')));
await denied('bob cannot list the flat\'s expenses', () => getDocs(collection(B.db, 'groups', 'flat', 'expenses')));
await denied('bob cannot write into the flat', () => setDoc(doc(B.db, 'groups', 'flat', 'expenses', 'evil'), { amount: 1 }));
await denied('bob cannot delete the flat\'s expense', () => deleteDoc(doc(B.db, 'groups', 'flat', 'expenses', 'e1')));
await denied('bob cannot batch-write into the flat', async () => { const b = writeBatch(B.db); b.set(doc(B.db, 'groups', 'flat', 'members', 'm'), { name: 'x' }); await b.commit(); });
await denied('bob cannot read the flat\'s group document', () => getDoc(doc(B.db, 'groups', 'flat')));
await denied('bob cannot add himself to the flat', () => updateDoc(doc(B.db, 'groups', 'flat'), { memberEmails: [A.email, B.email] }));
await denied('carol (not in the flat) cannot read its expense', () => getDoc(doc(C.db, 'groups', 'flat', 'expenses', 'e1')));
await denied('an unverified email cannot read the flat\'s expense', () => getDoc(doc(U.db, 'groups', 'flat', 'expenses', 'e1')));
await allowed('bob (named at creation) reads the goa trip', () => getDoc(doc(B.db, 'groups', 'trip', 'settings', 'x')).catch((e) => { if (e.code === 'permission-denied') throw e; }));

console.log('Finding your own groups');
await allowed('bob finds exactly his groups by his email', async () => {
  const snap = await getDocs(query(collection(B.db, 'groups'), where('memberEmails', 'array-contains', B.email)));
  const ids = snap.docs.map((d) => d.id).sort().join(',');
  if (ids !== 'bobs,trip') throw new Error(`expected bobs,trip got ${ids}`);
});
await denied('bob cannot search for groups that contain alice', () => getDocs(query(collection(B.db, 'groups'), where('memberEmails', 'array-contains', A.email))));
await denied('bob cannot list every group', () => getDocs(collection(B.db, 'groups')));

console.log('Nothing outside groups');
await denied('alice cannot write a top-level expenses doc', () => setDoc(doc(A.db, 'expenses', 'x'), { amount: 1 }));
await denied('alice cannot read a top-level settings doc', () => getDoc(doc(A.db, 'settings', 'pin_config')));
await denied('alice cannot write a users doc', () => setDoc(doc(A.db, 'users', A.uid), { email: A.email }));

console.log('Adding people');
await allowed('a member (bob) adds carol to the goa trip', () => updateDoc(doc(B.db, 'groups', 'trip'), { memberEmails: [A.email, B.email, C.email] }));
await allowed('carol can now read the goa trip', () => getDoc(doc(C.db, 'groups', 'trip')));
await denied('a member cannot remove another member', () => updateDoc(doc(B.db, 'groups', 'trip'), { memberEmails: [A.email, B.email] }));
await denied('a member cannot add and remove in one go', () => updateDoc(doc(B.db, 'groups', 'trip'), { memberEmails: [A.email, B.email, D.email] }));
await denied('a member cannot rename the group', () => updateDoc(doc(B.db, 'groups', 'trip'), { name: 'Hijacked' }));
await denied('a member cannot take ownership', () => updateDoc(doc(B.db, 'groups', 'trip'), { ownerUid: B.uid }));
await denied('nobody can change a group\'s kind', () => updateDoc(doc(A.db, 'groups', 'trip'), { kind: 'direct' }));
await denied('a group cannot grow past 20 people', () => updateDoc(doc(A.db, 'groups', 'trip'), { memberEmails: [A.email, B.email, C.email, ...Array.from({ length: 18 }, (_, i) => `q${i}@example.com`)] }));
await allowed('the owner renames the group', () => updateDoc(doc(A.db, 'groups', 'trip'), { name: 'Goa 2026' }));
await denied('the owner cannot remove herself', () => updateDoc(doc(A.db, 'groups', 'trip'), { memberEmails: [B.email, C.email] }));
await denied('a member cannot delete the group', () => deleteDoc(doc(B.db, 'groups', 'trip')));
await denied('the owner cannot delete a group while others are still in it', () => deleteDoc(doc(A.db, 'groups', 'trip')));
await denied('the owner cannot rename the group to empty text', () => updateDoc(doc(A.db, 'groups', 'trip'), { name: '' }));
await denied('someone cannot create a direct ledger with themselves', () => setDoc(doc(A.db, 'groups', directId(A.email, A.email)), { ...group(A, 'Self', [A.email, A.email]), kind: 'direct' }));
await denied('someone outside cannot delete the group', () => deleteDoc(doc(D.db, 'groups', 'trip')));
await denied('nobody can delete a one-to-one ledger', () => deleteDoc(doc(A.db, 'groups', directId(A.email, C.email))));

console.log('Leaving and removing');
await allowed('carol leaves the goa trip', () => updateDoc(doc(C.db, 'groups', 'trip'), { memberEmails: [A.email, B.email] }));
await denied('carol is locked out of the goa trip', () => getDoc(doc(C.db, 'groups', 'trip')));
await denied('the owner cannot leave her own group', () => updateDoc(doc(A.db, 'groups', 'trip'), { memberEmails: [B.email] }));
await allowed('the owner removes bob', () => updateDoc(doc(A.db, 'groups', 'trip'), { memberEmails: [A.email] }));
await denied('bob is locked out after removal', () => getDoc(doc(B.db, 'groups', 'trip')));
await allowed('bob still reads his own group', () => getDoc(doc(B.db, 'groups', 'bobs')));

console.log('Deleting a group');
await setDoc(doc(A.db, 'groups', 'old'), group(A, 'Old flat', [A.email, B.email]));
await setDoc(doc(A.db, 'groups', 'old', 'members', A.email), { name: 'Alice', email: A.email });
await setDoc(doc(A.db, 'groups', 'old', 'members', B.email), { name: 'Bob', email: B.email });
for (let i = 0; i < 45; i += 1) await setDoc(doc(B.db, 'groups', 'old', 'expenses', `e${i}`), { amount: i + 1 });
await allowed('the owner removes everyone else first', () => updateDoc(doc(A.db, 'groups', 'old'), { memberEmails: [A.email] }));
await denied('a removed person cannot add to it meanwhile', () => setDoc(doc(B.db, 'groups', 'old', 'expenses', 'late'), { amount: 1 }));
await allowed('the owner clears many expenses in one batch', async () => {
  const batch = writeBatch(A.db);
  (await getDocs(collection(A.db, 'groups', 'old', 'expenses'))).docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
});
await allowed('the owner deletes the people and the group together', async () => {
  const batch = writeBatch(A.db);
  (await getDocs(collection(A.db, 'groups', 'old', 'members'))).docs.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(A.db, 'groups', 'old'));
  await batch.commit();
});
await denied('nothing under a deleted group can be read', () => getDocs(collection(A.db, 'groups', 'old', 'expenses')));
await allowed('the deleted group is gone from the owner\'s list', async () => {
  const snap = await getDocs(query(collection(A.db, 'groups'), where('memberEmails', 'array-contains', A.email)));
  if (snap.docs.some((d) => d.id === 'old')) throw new Error('still listed');
});

console.log('Profiles (one name per account)');
await allowed('alice creates her own profile', () => setDoc(doc(A.db, 'profiles', A.email), { name: 'Alice', updatedAt: new Date() }));
await allowed('alice renames herself', () => setDoc(doc(A.db, 'profiles', A.email), { name: 'Alice K', updatedAt: new Date() }));
await denied('bob cannot write alice\'s profile', () => setDoc(doc(B.db, 'profiles', A.email), { name: 'Not Alice', updatedAt: new Date() }));
await denied('bob cannot change alice\'s profile', () => updateDoc(doc(B.db, 'profiles', A.email), { name: 'Not Alice' }));
await denied('bob cannot delete alice\'s profile', () => deleteDoc(doc(B.db, 'profiles', A.email)));
await allowed('bob looks up alice\'s profile by Gmail', async () => {
  const snap = await getDoc(doc(B.db, 'profiles', A.email));
  if (snap.data().name !== 'Alice K') throw new Error('wrong name');
});
await denied('profiles cannot be listed', () => getDocs(collection(B.db, 'profiles')));
await denied('a profile needs a name', () => setDoc(doc(B.db, 'profiles', B.email), { updatedAt: new Date() }));
await denied('a profile name cannot be empty', () => setDoc(doc(B.db, 'profiles', B.email), { name: '', updatedAt: new Date() }));
await denied('a profile name cannot be huge', () => setDoc(doc(B.db, 'profiles', B.email), { name: 'x'.repeat(41), updatedAt: new Date() }));
await denied('a profile cannot hold anything else', () => setDoc(doc(B.db, 'profiles', B.email), { name: 'Bob', updatedAt: new Date(), phone: '1' }));
await denied('a profile name must be text', () => setDoc(doc(B.db, 'profiles', B.email), { name: 5, updatedAt: new Date() }));
await denied('signed-out lookups are refused', async () => {
  const res = await fetch(`http://127.0.0.1:${FS_PORT}/v1/projects/demo-shared/databases/(default)/documents/profiles/${A.email}`);
  if (res.status !== 403) throw Object.assign(new Error('open'), { code: 'open' });
  throw Object.assign(new Error('denied'), { code: 'permission-denied' });
});
await denied('an unverified email cannot write a profile', () => setDoc(doc(U.db, 'profiles', U.email), { name: 'Eve', updatedAt: new Date() }));
await allowed('bob creates his own profile', () => setDoc(doc(B.db, 'profiles', B.email), { name: 'Bob', updatedAt: new Date() }));
await allowed('alice deletes her own profile', () => deleteDoc(doc(A.db, 'profiles', A.email)));
await allowed('alice makes it again', () => setDoc(doc(A.db, 'profiles', A.email), { name: 'Alice', updatedAt: new Date() }));

console.log('Devices (where an account is signed in)');
const ts = (await import('firebase/firestore')).serverTimestamp;
const device = (who, id = 'dev-12345678', extra = {}) => ({
  email: who.email, deviceId: id, browser: 'Chrome', browserVersion: '131', os: 'Windows', kind: 'computer', standalone: false,
  appVersion: '3.46.0', origin: 'splitkhata-app.web.app', firstSeen: ts(), lastSeen: ts(), ...extra,
});
const devId = (who, id = 'dev-12345678') => `${who.email}~${id}`;
await allowed('alice records her browser', () => setDoc(doc(A.db, 'devices', devId(A)), device(A)));
await allowed('alice refreshes it (last seen and version)', () => updateDoc(doc(A.db, 'devices', devId(A)), { lastSeen: ts(), appVersion: '3.46.1' }));
await allowed('alice names the device', () => updateDoc(doc(A.db, 'devices', devId(A)), { lastSeen: ts(), label: 'Work laptop' }));
await denied('first seen can never change', () => updateDoc(doc(A.db, 'devices', devId(A)), { lastSeen: ts(), firstSeen: new Date(2020, 1, 1) }));
await denied('last seen has to be the real time', () => updateDoc(doc(A.db, 'devices', devId(A)), { lastSeen: new Date(2020, 1, 1) }));
await denied('a device cannot be moved to another account', () => updateDoc(doc(A.db, 'devices', devId(A)), { lastSeen: ts(), email: B.email }));
await denied('bob cannot record a device for alice', () => setDoc(doc(B.db, 'devices', devId(A, 'dev-87654321')), device(A, 'dev-87654321')));
await denied('bob cannot record one under alice\'s id', () => setDoc(doc(B.db, 'devices', devId(A, 'dev-aaaaaaaa')), device(B, 'dev-aaaaaaaa')));
await denied('the id must match the email and device id', () => setDoc(doc(B.db, 'devices', 'whatever'), device(B)));
await denied('bob cannot change alice\'s device', () => updateDoc(doc(B.db, 'devices', devId(A)), { lastSeen: ts() }));
await denied('bob cannot delete alice\'s device', () => deleteDoc(doc(B.db, 'devices', devId(A))));
await denied('bob cannot read alice\'s device', () => getDoc(doc(B.db, 'devices', devId(A))));
await denied('bob cannot list everyone\'s devices', () => getDocs(collection(B.db, 'devices')));
await denied('bob cannot list alice\'s devices by asking for her email', () => getDocs(query(collection(B.db, 'devices'), where('email', '==', A.email))));
await allowed('alice reads her own devices', async () => {
  const snap = await getDocs(query(collection(A.db, 'devices'), where('email', '==', A.email)));
  if (snap.size !== 1) throw new Error(`expected 1 device, got ${snap.size}`);
});
await denied('a record cannot carry extra fields', () => setDoc(doc(B.db, 'devices', devId(B, 'dev-bbbbbbbb')), device(B, 'dev-bbbbbbbb', { ip: '1.2.3.4' })));
await denied('an unknown kind is refused', () => setDoc(doc(B.db, 'devices', devId(B, 'dev-bbbbbbbb')), device(B, 'dev-bbbbbbbb', { kind: 'fridge' })));
await denied('an oversize browser name is refused', () => setDoc(doc(B.db, 'devices', devId(B, 'dev-bbbbbbbb')), device(B, 'dev-bbbbbbbb', { browser: 'x'.repeat(41) })));
await denied('a short device id is refused', () => setDoc(doc(B.db, 'devices', devId(B, 'abc')), device(B, 'abc')));
await denied('first seen must be the real time when recording', () => setDoc(doc(B.db, 'devices', devId(B, 'dev-bbbbbbbb')), device(B, 'dev-bbbbbbbb', { firstSeen: new Date(2020, 1, 1) })));
await denied('an unverified email cannot record a device', () => setDoc(doc(U.db, 'devices', devId(U)), device(U)));
// The app looks a record up before writing it (recordDevice), and for a browser it has not seen there is nothing to read yet.
await allowed('bob looks up his own device record before it exists (this is what the app does first)', async () => {
  const snap = await getDoc(doc(B.db, 'devices', devId(B, 'dev-bbbbbbbb')));
  if (snap.exists()) throw new Error('should not exist yet');
});
await denied('bob cannot look up a record that would be alice\'s, even before it exists', () => getDoc(doc(B.db, 'devices', devId(A, 'dev-zzzzzzzz'))));
await allowed('bob records his browser', () => setDoc(doc(B.db, 'devices', devId(B, 'dev-bbbbbbbb')), device(B, 'dev-bbbbbbbb')));
await allowed('bob removes it', () => deleteDoc(doc(B.db, 'devices', devId(B, 'dev-bbbbbbbb'))));

console.log('The admin (read only)');
const admin = await login('olive', 'olive@example.com');
const fakeAdmin = await login('mallory', 'mallory@example.com', { verified: false });
await denied('before being listed, an outsider cannot list every group', () => getDocs(collection(admin.db, 'groups')));
await denied('nobody can add themselves to the admin list', () => setDoc(doc(admin.db, 'admins', admin.email), { note: 'me' }));
await denied('a member of a group cannot list every group', () => getDocs(collection(A.db, 'groups')));
// Added the way the owner does it, from the console (the emulator's owner token skips the rules).
for (const email of [admin.email, fakeAdmin.email]) {
  const res = await fetch(`http://127.0.0.1:${FS_PORT}/v1/projects/demo-shared/databases/(default)/documents/admins?documentId=${email}`, {
    method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: {} }),
  });
  if (!res.ok) throw new Error(`could not seed the admin record: ${res.status}`);
}
await allowed('a listed account sees it is listed', () => getDoc(doc(admin.db, 'admins', admin.email)));
await denied('nobody can read someone else\'s admin record', () => getDoc(doc(A.db, 'admins', admin.email)));
await denied('the admin list cannot be browsed', () => getDocs(collection(admin.db, 'admins')));
await allowed('the admin lists every group', () => getDocs(collection(admin.db, 'groups')));
await allowed('the admin opens a group they are not in', () => getDoc(doc(admin.db, 'groups', 'flat')));
await allowed('the admin reads its expenses', () => getDocs(collection(admin.db, 'groups', 'flat', 'expenses')));
await allowed('the admin reads its people', () => getDocs(collection(admin.db, 'groups', 'flat', 'members')));
await denied('the admin cannot add an expense', () => setDoc(doc(admin.db, 'groups', 'flat', 'expenses', 'admin'), { amount: 1 }));
await denied('the admin cannot change an expense', () => updateDoc(doc(admin.db, 'groups', 'flat', 'expenses', 'e1'), { amount: 1 }));
await denied('the admin cannot delete an expense', () => deleteDoc(doc(admin.db, 'groups', 'flat', 'expenses', 'e1')));
await denied('the admin cannot join the group', () => updateDoc(doc(admin.db, 'groups', 'flat'), { memberEmails: [A.email, admin.email] }));
await denied('the admin cannot rename the group', () => updateDoc(doc(admin.db, 'groups', 'flat'), { name: 'Mine' }));
await denied('the admin cannot delete the group', () => deleteDoc(doc(admin.db, 'groups', 'flat')));
await denied('an unverified email gains nothing from being listed', () => getDocs(collection(fakeAdmin.db, 'groups')));
await allowed('the admin lists everyone\'s devices', async () => {
  const snap = await getDocs(collection(admin.db, 'devices'));
  if (snap.size < 1) throw new Error('expected alice\'s device');
});
await allowed('the admin reads one device', () => getDoc(doc(admin.db, 'devices', devId(A))));
await denied('the admin cannot change a device\'s last seen time', () => updateDoc(doc(admin.db, 'devices', devId(A)), { lastSeen: ts() }));
await denied('the admin cannot change a device\'s name or account', () => updateDoc(doc(admin.db, 'devices', devId(A)), { label: 'Mine', signOutRequestedAt: ts() }));
await denied('the admin\'s sign-out request must carry the real time', () => updateDoc(doc(admin.db, 'devices', devId(A)), { signOutRequestedAt: new Date(2020, 1, 1) }));
await denied('bob cannot ask alice\'s device to sign out', () => updateDoc(doc(B.db, 'devices', devId(A)), { signOutRequestedAt: ts() }));
await denied('an unverified email cannot ask a device to sign out', () => updateDoc(doc(fakeAdmin.db, 'devices', devId(A)), { signOutRequestedAt: ts() }));
await allowed('the admin asks alice\'s browser to sign out', () => updateDoc(doc(admin.db, 'devices', devId(A)), { signOutRequestedAt: ts() }));
await allowed('alice\'s browser still refreshes its record with the request on it', () => updateDoc(doc(A.db, 'devices', devId(A)), { lastSeen: ts() }));
await allowed('alice\'s browser reads the request on its own record', async () => {
  const snap = await getDoc(doc(A.db, 'devices', devId(A)));
  if (!snap.data().signOutRequestedAt) throw new Error('expected the request');
});
await denied('the admin cannot delete a device that was opened recently', () => deleteDoc(doc(admin.db, 'devices', devId(A))));
// A record last opened 8 days ago (the rules insist on the real time when a browser writes, so it is planted directly).
const staleId = devId(A, 'dev-stale001');
const eightDaysAgo = new Date(Date.now() - 8 * 86400000).toISOString();
const planted = await fetch(`http://127.0.0.1:${FS_PORT}/v1/projects/demo-shared/databases/(default)/documents/devices/${encodeURIComponent(staleId)}`, {
  method: 'PATCH',
  headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields: { email: { stringValue: A.email }, deviceId: { stringValue: 'dev-stale001' }, lastSeen: { timestampValue: eightDaysAgo }, firstSeen: { timestampValue: eightDaysAgo } } }),
});
if (!planted.ok) throw new Error(`could not plant the old record: ${planted.status}`);
await denied('bob cannot delete an old record of alice\'s', () => deleteDoc(doc(B.db, 'devices', staleId)));
await denied('an unverified email cannot delete an old record', () => deleteDoc(doc(fakeAdmin.db, 'devices', staleId)));
await allowed('the admin clears a record nobody has opened for 8 days', () => deleteDoc(doc(admin.db, 'devices', staleId)));
await denied('the admin cannot record a device for someone', () => setDoc(doc(admin.db, 'devices', devId(A, 'dev-cccccccc')), device(A, 'dev-cccccccc')));
await denied('an unverified email gains nothing from being listed for devices', () => getDocs(collection(fakeAdmin.db, 'devices')));

console.log(`\n${checks - failures}/${checks} checks passed`);
process.exit(failures ? 1 : 0);
