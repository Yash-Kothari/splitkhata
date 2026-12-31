import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Source-level guards for mistakes that only show up on one platform, so
// they can't come back unnoticed: both slipped through before because the
// web build and the phone build fail in opposite places.
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return full.endsWith('.js') ? [full] : [];
  });
}

const files = ['app', 'components', 'lib'].flatMap((d) => sourceFiles(join(root, d)));

test('no Alert.alert outside lib/dialogs.js (it is a no-op on the website)', () => {
  const offenders = files.filter((f) => !f.endsWith(join('lib', 'dialogs.js')) && readFileSync(f, 'utf8').includes('Alert.alert('));
  assert.deepEqual(offenders.map((f) => f.slice(root.length + 1)), []);
});

test('no global crypto.randomUUID (undefined on Hermes) - use expo-crypto', () => {
  const offenders = files.filter((f) => readFileSync(f, 'utf8').includes('crypto.randomUUID'));
  assert.deepEqual(offenders.map((f) => f.slice(root.length + 1)), []);
});


test('portfolio: personal holdings stay out of git (the repo is public) and the tab is admin-only', () => {
  const ignore = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.gitignore'), 'utf8');
  assert.ok(/^portfolio-private\/$/m.test(ignore), '.gitignore must ignore portfolio-private/');
  const firebase = readFileSync(join(root, 'lib', 'firebase.js'), 'utf8');
  assert.ok(!/collection\(dbInstance, 'portfolio'/.test(firebase), 'portfolio paths must go through col()/docAt()');
  const tabs = readFileSync(join(root, 'app', '(tabs)', 'portfolio.js'), 'utf8');
  assert.ok(tabs.includes('FEATURES.portfolio'), 'the Portfolio screen must be gated by FEATURES.portfolio');
});

test('offline support: service worker exists, is registered, and only touches same-origin files', () => {
  const sw = readFileSync(join(root, 'public', 'sw.js'), 'utf8');
  const html = readFileSync(join(root, 'public', 'index.html'), 'utf8');
  assert.ok(html.includes("register(base + '/sw.js'"), 'public/index.html must register sw.js');
  assert.ok(html.includes("location.protocol !== 'https:'"), 'registration must skip the local dev server');
  // Firestore/Auth/Sentry/AI calls are cross-origin; caching them would break sync.
  assert.ok(sw.includes('url.origin !== self.location.origin'), 'sw.js must ignore cross-origin requests');
  assert.ok(sw.includes("request.method !== 'GET'"), 'sw.js must ignore non-GET requests');
  assert.ok(sw.includes("request.mode === 'navigate'"), 'sw.js must serve the cached shell for page loads');
});

// --- Shared edition (see docs/SHARED_EDITION.md) -------------------------------------------------
// The admin app must stay exactly as it was, and the shared edition must never be able to touch a
// top-level path, whatever the code around it changes.
const repoRoot = join(root, '..');

test('shared edition: firebase.js builds every data path through the tenant-aware helpers', () => {
  const src = readFileSync(join(root, 'lib', 'firebase.js'), 'utf8');
  // Raw doc(dbInstance, 'x', ...) / collection(dbInstance, 'x') is only allowed for the groups collection itself and
  // the admins record, the account profiles (a person's name) and the devices list (where an account is signed in) that sit beside it.
  const raw = [...src.matchAll(/\b(?:doc|collection)\(dbInstance, '([^']+)'/g)].map((m) => m[1]).filter((name) => !['groups', 'admins', 'profiles', 'devices'].includes(name));
  assert.deepEqual(raw, [], 'use col()/docAt() so the shared edition scopes this path to a household');
  // The one place that may spell a top-level collection is col() itself, and it must refuse to run un-scoped.
  assert.ok(src.includes("throw new Error('No group selected yet')"), 'col() must throw in the shared edition when no group is open');
});

test('shared edition: deleting a group clears every collection the app can write under it', () => {
  const src = readFileSync(join(root, 'lib', 'firebase.js'), 'utf8');
  const used = new Set([...src.matchAll(/\bcol\('([A-Za-z]+)'|\bdocAt\('([A-Za-z]+)'/g)].map((m) => m[1] || m[2]));
  const list = src.match(/const GROUP_COLLECTIONS = \[([^\]]+)\]/)[1];
  const cleared = new Set([...list.matchAll(/'([A-Za-z]+)'/g)].map((m) => m[1]));
  assert.deepEqual([...used].filter((name) => !cleared.has(name)), [], 'add new collections to GROUP_COLLECTIONS');
  // Deleting records leaves notes in `deletions` (lib/deltaSync.js), so that is cleared after them.
  const order = [...cleared];
  assert.ok(order.indexOf('deletions') > Math.max(order.indexOf('expenses'), order.indexOf('cardTransactions')), 'clear deletions after the records');
});

test('shared edition: defaults to the admin edition with every feature on', async () => {
  const saved = process.env.EXPO_PUBLIC_EDITION;
  try {
    delete process.env.EXPO_PUBLIC_EDITION;
    const admin = await import(`../lib/edition.js?admin=${Math.random()}`);
    assert.equal(admin.IS_SHARED_EDITION, false);
    assert.deepEqual(admin.FEATURES, { travel: true, cards: true, payments: true, ai: true, pin: true, recurring: true, household: true, portfolio: true, groups: false });
    process.env.EXPO_PUBLIC_EDITION = 'shared';
    const shared = await import(`../lib/edition.js?shared=${Math.random()}`);
    assert.equal(shared.IS_SHARED_EDITION, true);
    assert.deepEqual(shared.FEATURES, { travel: false, cards: false, payments: false, ai: false, pin: false, recurring: false, household: false, portfolio: false, groups: true });
    process.env.EXPO_PUBLIC_EDITION = 'something-else';
    const other = await import(`../lib/edition.js?other=${Math.random()}`);
    assert.equal(other.IS_SHARED_EDITION, false, 'anything but "shared" is the admin edition');
  } finally {
    if (saved === undefined) delete process.env.EXPO_PUBLIC_EDITION;
    else process.env.EXPO_PUBLIC_EDITION = saved;
  }
});

test('each edition starts new ledgers with its own categories, one chart colour apiece', async () => {
  const { execFileSync } = await import('node:child_process');
  const read = (edition) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        ['--input-type=module', '-e', "const u = await import('./lib/utils.js'); console.log(JSON.stringify([u.DEFAULT_CATEGORIES, u.CATEGORY_COLORS]))"],
        { cwd: root, env: { ...process.env, EXPO_PUBLIC_EDITION: edition }, encoding: 'utf8' },
      ),
    );
  const [admin] = read('');
  assert.deepEqual(admin, ['Groceries', 'Utilities', 'Rent', 'Eating Out', 'Transport', 'Household', 'Health', 'Entertainment']);
  const [shared, colors] = read('shared');
  assert.deepEqual(shared, [
    'Grocery & Home Essentials', 'Shopping', 'Entertainment', 'Eating Out', 'Ordering In', 'Fuel', 'Bike & Car',
    'Cook & Maid', 'EMI', 'Utilities', 'Subscriptions', 'Misc',
  ]);
  assert.ok(new Set(colors).size >= shared.length, 'every default category needs a different chart colour');
});

test('shared edition: every Firestore write in firebase.js goes through the read-only guard', () => {
  const src = readFileSync(join(root, 'lib', 'firebase.js'), 'utf8');
  for (const name of ['setDoc', 'addDoc', 'updateDoc', 'deleteDoc', 'runTransaction', 'writeBatch']) {
    const raw = `raw${name[0].toUpperCase()}${name.slice(1)}`;
    assert.ok(src.includes(`${name} as ${raw}`), `${name} must be imported as ${raw}`);
    const named = src.split('\n').filter((line) => line.includes(raw) && !line.trim().startsWith('/**')).length;
    assert.equal(named, 2, `${raw} may only be named in its import and inside its guard`);
  }
});

test('shared edition: the admin screen only reads', async () => {
  const src = readFileSync(join(root, 'app', '(tabs)', 'admin.js'), 'utf8');
  const imported = src.match(/import \{([^}]+)\} from '\.\.\/\.\.\/lib\/firebase';/)[1].split(',').map((n) => n.trim()).filter(Boolean);
  // The only two writes the owner has: ask a browser to sign out, and clear device records nobody has opened for 7 days
  // (firestore.shared.rules allows exactly these and nothing else, and the rules tests check it).
  const ownerWrites = ['requestDeviceSignOut', 'removeExpiredDevices'];
  assert.deepEqual(imported.filter((n) => !n.startsWith('subscribeTo') && !ownerWrites.includes(n)), [], 'the admin screen must not import anything else that writes');
  // Every name it takes from utils has to exist: a plain-JS screen is not type-checked.
  const utils = await import('../lib/utils.js');
  const names = src.match(/import \{([^}]+)\} from '\.\.\/\.\.\/lib\/utils';/)[1].split(',').map((n) => n.trim()).filter(Boolean);
  assert.deepEqual(names.filter((n) => !(n in utils)), []);
  // People are told about this access, signed out and signed in.
  for (const file of [['components', 'SignInScreen.js'], ['app', '(tabs)', 'personal.js']]) {
    assert.ok(readFileSync(join(root, ...file), 'utf8').includes('{OWNER_ACCESS_NOTICE}'), `${file.at(-1)} must show the notice`);
  }
});

test('shared edition: app.config.js leaves the admin build config untouched', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const factory = require('../app.config.js');
  const base = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo;
  const saved = process.env.EXPO_PUBLIC_EDITION;
  try {
    delete process.env.EXPO_PUBLIC_EDITION;
    assert.deepEqual(factory({ config: base }), base);
    assert.equal(factory({ config: base }).experiments.baseUrl, '/splitkhata');
    process.env.EXPO_PUBLIC_EDITION = 'shared';
    assert.equal(factory({ config: base }).experiments.baseUrl, undefined, 'the shared site lives at its own root');
    delete process.env.EXPO_PUBLIC_EDITION;
    process.env.SITE_AT_ROOT = 'true';
    assert.equal(factory({ config: base }).experiments.baseUrl, undefined, 'your own app on Firebase Hosting lives at the root');
  } finally {
    delete process.env.SITE_AT_ROOT;
    if (saved === undefined) delete process.env.EXPO_PUBLIC_EDITION;
    else process.env.EXPO_PUBLIC_EDITION = saved;
  }
});

test('shared edition: security rules keep groups apart, and the admin rules are separate', () => {
  const shared = readFileSync(join(repoRoot, 'firestore.shared.rules'), 'utf8');
  assert.ok(shared.includes('match /{col}/{document=**}'), 'member data must match subcollections only (a bare {document=**} also matches the household doc itself)');
  assert.ok(!/match \/\{document=\*\*\}/.test(shared), 'no catch-all match at the root');
  assert.ok(!shared.includes('@gmail.com'), 'no hardcoded accounts in the shared rules');
  const admin = readFileSync(join(repoRoot, 'firestore.rules'), 'utf8');
  assert.ok(admin.includes('isAllowedUser()') && !admin.includes('groups'), 'the admin rules stay the two-person allowlist');
  assert.equal(JSON.parse(readFileSync(join(repoRoot, 'firebase.json'), 'utf8')).firestore.rules, 'firestore.rules', 'the default firebase.json still deploys the admin rules');
});

test('publishing your own app to Firebase never deploys its database rules', () => {
  const { hosting } = JSON.parse(readFileSync(join(repoRoot, 'firebase.json'), 'utf8'));
  assert.equal(hosting.site, 'splitkhata-home');
  assert.ok(!hosting.ignore.some((pattern) => pattern.includes('node_modules')), 'fonts and icons sit under assets/node_modules');
  const workflow = readFileSync(join(repoRoot, '.github', 'workflows', 'deploy.yml'), 'utf8');
  const deploys = workflow.split('\n').filter((line) => line.includes('deploy --config firebase.json'));
  assert.equal(deploys.length, 1);
  assert.ok(deploys[0].includes('--only hosting --project'), 'the admin rules and data are left alone');
});

test('shared edition: hosting uploads the whole build, including fonts under assets/node_modules', () => {
  const { hosting } = JSON.parse(readFileSync(join(repoRoot, 'firebase.shared.json'), 'utf8'));
  for (const site of hosting) {
    assert.ok(!site.ignore.some((pattern) => pattern.includes('node_modules')), 'Expo writes fonts and icons to assets/node_modules/...; ignoring it serves the page in their place');
  }
});

test('shared edition: the app is served at its own address and the first address only forwards to it', () => {
  const { hosting } = JSON.parse(readFileSync(join(repoRoot, 'firebase.shared.json'), 'utf8'));
  const [app, old] = ['splitkhata-app', 'splitkhata-shared'].map((name) => hosting.find((h) => h.site === name));
  assert.ok(app.rewrites && !app.redirects, 'the app itself must not forward anywhere');
  // The front page needs its own line: "/:path*" does not match "/".
  assert.deepEqual(old.redirects.map((r) => [r.source, r.destination]), [
    ['/', `https://${app.site}.web.app/`],
    ['/:path*', `https://${app.site}.web.app/:path`],
  ]);
});

test('shared edition: the shared build carries no admin identifiers (they compile out)', () => {
  const src = readFileSync(join(root, 'lib', 'firebase.js'), 'utf8');
  // Literal comparison on the env var so the bundler can fold it away.
  assert.ok(src.includes("const BUILDING_SHARED = process.env.EXPO_PUBLIC_EDITION === 'shared';"));
  assert.ok(/adminFirebaseConfig = BUILDING_SHARED\s*\?\s*null/.test(src));
  assert.ok(src.includes('new Set(BUILDING_SHARED ? []'));
});

// Runs the real script from public/index.html, which colours the page before the app has loaded.
test('the page shell picks the same theme as the app for every choice', async () => {
  const { resolveColorScheme } = await import('../lib/utils.js');
  const html = readFileSync(join(root, 'public', 'index.html'), 'utf8');
  const script = html.match(/<script id="theme">([\s\S]*?)<\/script>/)[1];
  for (const stored of [null, 'dark', 'light', 'system', 'junk']) {
    for (const systemIsDark of [true, false]) {
      const classes = [];
      new Function('localStorage', 'matchMedia', 'document', script)(
        { getItem: () => stored },
        () => ({ matches: systemIsDark }),
        { documentElement: { classList: { add: (name) => classes.push(name) } } },
      );
      assert.equal(classes.includes('dark') ? 'dark' : 'light', resolveColorScheme(stored, systemIsDark), `${stored} ${systemIsDark}`);
    }
  }
});

test('recording this device never shows as a pending change: it happens by itself on every open', () => {
  const src = readFileSync(join(root, 'lib', 'firebase.js'), 'utf8');
  const start = src.indexOf('export async function recordDevice(');
  const body = src.slice(start, src.indexOf('\n}\n', start));
  assert.ok(start > 0 && body.includes('updateDoc('), 'recordDevice should still write the record');
  assert.ok(!body.includes('track(updateDoc') && !body.includes('track(setDoc'), 'recordDevice must not count towards the Syncing banner');
});

test('audit guards: HTML, service worker, PIN gate, error reporting, privacy masking, and seed data', () => {
  const html = readFileSync(join(root, 'public', 'index.html'), 'utf8');
  assert.ok(!html.includes('httpEquiv='), 'public/index.html must use HTML http-equiv, not JSX httpEquiv');

  const sw = readFileSync(join(root, 'public', 'sw.js'), 'utf8');
  for (const fn of ['handleNavigation', 'cacheFirst', 'staleWhileRevalidate']) {
    const start = sw.indexOf(`async function ${fn}(`);
    const body = sw.slice(start, sw.indexOf('\n}\n', start));
    assert.ok(body.includes('event.waitUntil('), `${fn} must register background cache work with event.waitUntil`);
  }

  const layout = readFileSync(join(root, 'app', '(tabs)', '_layout.js'), 'utf8');
  assert.ok(layout.includes('useState(undefined)'), 'PinGate must initialize pinConfig to undefined so unlocked UI never flashes');

  for (const screen of ['household.js', 'travel.js', 'payments.js']) {
    const src = readFileSync(join(root, 'app', '(tabs)', screen), 'utf8');
    assert.ok(src.includes('onSaveError='), `${screen} must pass onSaveError to EntryList`);
  }

  const seed = readFileSync(join(root, 'scripts', 'seed-emulator.mjs'), 'utf8');
  assert.ok(seed.includes("tripId: 'seed_trip_1'") && !seed.includes("tripName: 'Goa'"), 'seed-emulator.mjs must join travel entries by tripId');

  const sharedRules = readFileSync(join(repoRoot, 'firestore.shared.rules'), 'utf8');
  assert.ok(sharedRules.includes('request.resource.data.memberEmails[0] != request.resource.data.memberEmails[1]'), 'direct groups cannot pair someone with themselves');
  assert.ok(sharedRules.includes('resource.data.memberEmails.size() == 1'), 'deleting a group requires removing other members first');

  const portfolioDisplay = readdirSync(join(root, 'components'))
    .filter((name) => name.startsWith('Portfolio') && name.endsWith('.js') && !/Editor|Import|Settings/.test(name));
  for (const name of portfolioDisplay) {
    const src = readFileSync(join(root, 'components', name), 'utf8');
    assert.ok(!src.includes('formatCurrency('), `${name} must use usePortfolioPrivacy().money() instead of formatCurrency`);
    assert.ok(!src.includes('`font-mono${'), `${name} must use explicit Tailwind font-mono classes, not dynamic interpolation`);
    assert.ok(!src.includes('#457B9D'), `${name} must use theme colors instead of hardcoded hex`);
  }

  const tradeForm = readFileSync(join(root, 'components', 'PortfolioTradeForm.js'), 'utf8');
  assert.ok(tradeForm.includes('maskUnits(num('), 'PortfolioTradeForm must mask unit counts when Hide Amounts is on');
  const netWorth = readFileSync(join(root, 'components', 'PortfolioNetWorth.js'), 'utf8');
  assert.ok(netWorth.includes('units(String(e.grams))'), 'PortfolioNetWorth must mask gold grams when Hide Amounts is on');

  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    assert.ok(!/subscribeToCategories\(\s*['"]/.test(src), `${file.slice(root.length + 1)}: subscribeToCategories takes (onData, onError), not a ledger string`);
  }

  assert.ok(html.includes('name="mobile-web-app-capable"'), 'public/index.html should include mobile-web-app-capable');
  assert.ok(!html.includes('name="apple-mobile-web-app-capable"'), 'public/index.html must not keep deprecated apple-mobile-web-app-capable');
  const groups = readFileSync(join(root, 'components', 'CardTransactionGroups.js'), 'utf8');
  assert.ok(groups.includes('g.txns.every((t) => t.paidAt != null)'), 'statement-only cycle headers must reflect per-statement paidAt');
  for (const name of ['PortfolioTradeForm.js', 'PortfolioSellPreview.js']) {
    const src = readFileSync(join(root, 'components', name), 'utf8');
    assert.ok(src.includes('secureTextEntry={hidden}'), `${name} must mask typed inputs when Hide Amounts is on`);
  }
  assert.ok(readFileSync(join(root, 'app', '(tabs)', 'portfolio.js'), 'utf8').includes('coins?.rows?.length'), 'portfolio.js must guard nullable coins across sections');
});

test('portfolio UI named imports from pure lib modules all exist', async () => {
  const checkedLibs = ['health', 'netWorth', 'portfolioInsights', 'portfolioLedger', 'crypto', 'portfolio'];
  const modules = Object.fromEntries(await Promise.all(checkedLibs.map(async (name) => [name, await import(`../lib/${name}.js`)])));
  const targets = [
    join(root, 'app', '(tabs)', 'portfolio.js'),
    ...readdirSync(join(root, 'components')).filter((n) => n.startsWith('Portfolio') && n.endsWith('.js')).map((n) => join(root, 'components', n)),
  ];
  const missing = [];
  for (const file of targets) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\.?\/(?:\.\.\/)?lib\/([A-Za-z]+)'/g)) {
      const mod = modules[m[2]];
      if (!mod) continue;
      for (const part of m[1].split(',')) {
        const raw = part.trim().split(/\s+as\s+/)[0].trim();
        if (raw && !(raw in mod)) missing.push(`${file.slice(root.length + 1)}: ${m[2]}.${raw}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});
