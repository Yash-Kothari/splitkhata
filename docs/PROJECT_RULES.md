# Splitkhata: how we build and ship

The working rules for this project, written from what the repo and our history
actually do. Versions are those in `mobile/package.json` at **v3.44.1**. When a
rule here and the code disagree, the code is right: fix this page.

---

## 1. What this is

A shared household, travel and credit-card expense ledger for two people.
**One codebase** (`mobile/`, Expo / React Native) builds, via
`npm run export:home`, the website at `https://splitkhata-home.web.app`
(`https://yash-kothari.github.io/splitkhata/` only forwards there). There is no native iPhone or Android app
(phones use the website added to the Home Screen): never add native-only code. There is no separate web app and
no `src/` or `/legacy` tree. Never recreate one or mirror changes into one.

| Path | What lives there |
|---|---|
| `mobile/app/` | Expo Router screens (`(tabs)/household`, `travel`, `payments`, `cards`) |
| `mobile/components/` | Shared UI |
| `mobile/lib/utils.js` | The whole calculation engine (splits, balances, rewards, cards). **No React, no DOM, no Firebase.** |
| `mobile/lib/firebase.js` | The only Firestore/Auth layer |
| `mobile/lib/useEntryForm.js` + `components/EntryFormFields.js` | The shared Add/Edit entry form (see section 5) |
| `mobile/lib/portfolio.js`, `usePortfolio.js`, `app/(tabs)/portfolio.js`, `components/Portfolio*.js` | The Portfolio tab (mutual-fund P&L, sync status, overlap); see `docs/PORTFOLIO.md`. Engine is pure and tested in `tests/portfolio.test.mjs` |
| `mobile/public/sw.js` | Offline service worker (section 8) |
| `firestore.rules`, `firebase.json`, `tests/` (repo root) | Firebase project config and security-rule tests |
| `.github/workflows/deploy.yml` | Test, then publish: your own app to `splitkhata-home.web.app` (and the forwarding page to Pages), the shared edition to `splitkhata-app.web.app` |
| `pages-redirect/` | What GitHub Pages serves: a forward to `splitkhata-home.web.app`, and a worker that removes the old offline copy |
| `mobile/scripts/` | `bump-version.mjs`, `seed-emulator.mjs` |

---

## 2. Tech stack (pinned versions)

| Area | Choice |
|---|---|
| Framework | Expo `~58.0.14` (SDK 58), React Native `0.88.0`, React `19.3.0` |
| Web target | `react-native-web ^0.21.2`, Metro bundler, `output: "single"` (SPA), `experiments.baseUrl: "/splitkhata"` |
| Routing | `expo-router ~58.0.23` (real client routes: `/household`, `/travel`, ...) |
| Styling | NativeWind `^4.2.6` on **Tailwind v3** (`tailwindcss ^3.4.19`) |
| Fonts | Fraunces (display), Inter (body), IBM Plex Mono (numbers) via `@expo-google-fonts/*` |
| Backend | Firebase `^12.18.0`: Firestore + Auth (Google sign-in only) |
| Animation | `react-native-reanimated 4.7.1` |
| Types | TypeScript `^6.0.3`, **checking JS** (`checkJs`) on `lib/**/*.js` only, `strict: false` |
| Lint | ESLint `^9` + `eslint-config-expo ~58.0.4` |
| Errors | `@sentry/react-native ^8.28.0` |
| Tests | Node's built-in `node --test` (no Jest/Vitest) |
| CI node | Node 24 (GitHub Actions) |
| Firebase project | `splitkhata-96cbd` |

Rules:
- **Tailwind is v3 here.** v4-only utilities do not exist (`shadow-2xs` and `text-2xs`
  are defined by hand in `tailwind.config.js`). Do not copy v4 snippets.
- Keep Expo, React Native and React on the versions Expo 57 expects. Upgrade them
  together with `npx expo install`, never one at a time.
- No new dependency without a reason: the engine in `lib/utils.js` stays dependency-free.

---

## 3. Environments and running it

```bash
cd mobile
npm install
npm run web          # website via react-native-web (port 8081)
```

**Local testing never touches real data.** Use the emulators:

1. From the repo root: `firebase emulators:start --only firestore,auth --project splitkhata-96cbd`
2. `EXPO_PUBLIC_USE_FIRESTORE_EMULATOR=true` (set it on the command line or in `mobile/.env`).
   This also skips Google sign-in (auto-signs in as a test user).
3. Seed sample data: `node mobile/scripts/seed-emulator.mjs` (writes to the emulator only,
   the host is hardcoded to `127.0.0.1:8080`).
4. Stop the emulators when done and delete the stray `firestore-debug.log` /
   `ui-debug.log` / `firebase-debug.log` files.

Environment variables (`mobile/.env`, never committed; template in `.env.example`):
`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`,
`EXPO_PUBLIC_USE_FIRESTORE_EMULATOR`, `EXPO_PUBLIC_SENTRY_DSN`. In CI these come
from GitHub Actions secrets.

---

## 4. Data and security rules

- **Access:** `firestore.rules` allows only Google sign-in, verified email, and the
  two household addresses. Every collection is covered by the one rule.
  Changing it means updating `tests/firestore.rules.test.mjs` (run with `npm run test:rules` at the repo root).
- **Secrets** never go in the repo: `.env` is git-ignored; the Sentry DSN and OAuth
  client ids are Actions secrets.
- **Trips are joined by `tripId`.** `tripName` is a legacy fallback only
  (`e.tripId ? e.tripId === id : e.tripName === name`). New entries write `tripId` and
  no `tripName`; display names are resolved live from the trips list, so renaming is free.
- **Rewards are computed, not stored.** Card rewards are recomputed from card
  transactions on every render. Only overrides (`rewardOverride`, `travelMultiplier`)
  and the flags below live on documents.
- **Portfolio data is personal and the repo is public.** Holdings, units and values live only in Firestore (the
  `portfolio` collection) and in the git-ignored `portfolio-private/` folder, never in a commit, a test fixture or a
  doc. Tests use made-up funds. Holdings reach the database only through the Import snapshot form, pressed by the
  signed-in user; Claude prepares the file (from Kite or a CAS) but never writes to the live database.
- **Money:** amounts are rupees; sums use paise helpers (`toPaise`) to avoid float drift.
  A ₹0 entry is valid (a stay paid entirely with reward points).
- **Cash and withdrawals:** an ATM withdrawal is always charged to a card or forex
  account, never to Cash. `isWithdrawalEntry()` ignores a stale `isWithdrawal` flag on a
  cash-paid entry. Cash purchases are priced oldest first (FIFO) from the trip's cash.
- **Trip cash is one queue per currency** (`lib/tripCash.js`, `tests/trip-cash.test.mjs`): starting cash that has a rupee
  rate and an owner first, then ATM withdrawals and exchanges. **Priced starting cash charges nothing when saved**; it
  counts when it leaves its owner's hands, as paid by them: spent on a purchase (`applyCashFunding` puts `ownCash` on the
  entry, `excludeCashSpend` reads it; who the purchase was for stays as entered, and "personal" for someone else becomes
  owed to the owner) or exchanged. **An exchange works like an ATM withdrawal**, so all cash received on a trip behaves the
  same: it is a travel entry (`isWithdrawal` plus `exchangedFrom`, no payment method) whose amount is the rupee cost of the
  owned cash handed over, paid by the owner and split equally unless edited; cash already charged (from an ATM or an
  earlier exchange) adds nothing again, and spending the new cash adds nothing. The form refuses an exchange the recorded
  cash does not cover. Starting cash without a rate only counts the cash, as before. Rupee figures are worked out from the
  whole history on every read, so edits and back-dated entries re-price; anything that totals travel money must read
  entries through `applyCashFunding`. Trips with neither priced starting cash nor an exchange read exactly as stored.
  Unspent, unexchanged owned cash is offered to another trip (Use Leftover) once, recorded as `carriedFrom`; the form
  stays editable.
- **Reward points:** stored positive = spent, negative = earned. They are a separate
  balance and never mixed into rupee totals. A Travel purchase has two boxes, **Points
  Earned** and **Points Redeemed**, saved as one number, redeemed minus earned
  (`splitEntryPoints`, `netEntryPoints`). On a points card only the redeemed figure goes to
  the card line (the card works out its own earnings). **The amount is always the money
  paid:** paid fully with points is ₹0 plus the points, which leaves a redemption on the card.
  There is no Redeem toggle on a trip entry; an older one saved with the booking's worth as the
  amount keeps being a redemption until its amount is changed. A points settlement or a
  rolled-up trip total keeps a single signed Reward Points box.
- **Card flags on an entry:** `skipCardTracking: true` means "this entry is not on the
  card" (statement already closed). Edit Entry honours it.
- **Statement-only cards** (`annual_milestone_only`): each typed-in statement is a bill.
  It is unpaid until `paidAt` is set on that card transaction.
- Writes use partial `updateDoc` so unrelated fields (for example `paidAt`, `pinned`)
  survive an edit. Never replace a whole document to change one field.
- **Only changes are fetched** for `expenses` and `cardTransactions`, in both editions
  (`lib/deltaSync.js`). In the shared app each group is tracked on its own, with its own
  `deletions` under `groups/{groupId}`. The screens read the copy saved on the device. It is topped up with records whose `changedAt` is newer
  than the last one seen, loaded in full the first time and weekly, and loaded in full if
  its count differs from the database's.
  - Every write to these two goes through the wrappers in `lib/firebase.js` (`setDoc`,
    `addDoc`, `updateDoc`, `deleteDoc`, `writeBatch`, `runTransaction`), which stamp
    `changedAt` and, for a delete, add a note to `deletions`. A write that bypasses them
    is not seen by other devices until the weekly load.
  - Another collection moves over by adding it to `SYNCED_COLLECTIONS` and subscribing
    with `onSyncedSnapshot`.
  - A device on an older version does not stamp its edits. Settings > Data & Backup >
    Reload All Data fetches everything again.

---

## 5. Code conventions

- **One copy of anything shared.** Add Entry and Edit Entry both use `useEntryForm`
  (state, defaults, validation) and `EntryFormFields` (layout). A field, a rule or a
  layout change goes there, not into one form. Duplicating logic between the two is
  what caused earlier bugs.
- **The engine is pure.** Logic that can be tested without React goes in `lib/utils.js`
  as a pure function with a test. Components stay thin.
- **Platform guards** (enforced by `tests/static-guards.test.mjs`):
  - No `Alert.alert` outside `lib/dialogs.js`. It is a silent no-op on the website. Use
    `notify()` and `confirmAsync()`.
  - No `crypto.randomUUID`; use `randomUUID` from `expo-crypto`.
  - The service worker must stay same-origin, GET-only and navigation-aware.
- **No presses on SVG shapes.** react-native-svg can't take `onPress` on a shape on the website:
  it logs "Unknown event handler" and the tap never fires. Put an invisible `Pressable` over the
  shape (the bar chart does this) or use a legend row.
- **Shadows go through `shadowStyle()`** (`lib/shadow.js`), never raw `shadowColor`/`shadowOffset`/
  `shadowOpacity`/`shadowRadius`. react-native-web deprecated those and warns; the helper emits
  `boxShadow`. Use `style.pointerEvents`, not the
  `pointerEvents` prop.
- **One commit per save, and don't wait on the server for long.** An entry and the card
  transaction it carries are written together (`addExpenseWithCard`, `addExpensesBatch`,
  `updateExpenseWithCard`): one round trip, all or nothing. Forms wait for the server's
  acknowledgement for about a second at most (`settleOrHandOff`), because Firestore has
  already applied the write locally; a late failure is reported afterwards. Don't chain
  `await`ed writes in a save handler.
- **A save must not redo the whole screen.** Listeners for big collections (expenses, card
  transactions) go through `createStableDocs`, which keeps an entry's object until its data
  changes; list rows are `memo`ized (`EntryRow`) and take stable callbacks. Heavy sums over a
  card's transactions live in a hook (`useCardRewards`), not inline in the screen: the React
  Compiler skips a component whose manual `useMemo` it can't preserve, and the lint baseline
  counts that warning. Measure with the Profiler on a seeded 2,500-entry emulator, not by feel.
- **The console should be clean.** After UI work, walk all four tabs on a fresh page load and
  read the console; a new error or warning is a bug to fix, not noise to ignore. The seed
  script sets the app's `seed_state` flags, otherwise the members exist twice in the emulator
  and React logs duplicate-key errors that don't exist in production.
- Class names that only work on web (`calc(...)` widths, `order-*`, `sm:` / `lg:`
  breakpoints) are fine for layout, but behaviour must not depend on them.
- Derive state instead of syncing it with effects where you can. The lint baseline
  counts "set state in an effect" warnings, so don't add new ones.
- Comments explain **why** (the bug it prevents, the rule it follows), not what.
- Keep changes scoped. No drive-by refactors in a feature commit.

---

## 6. UI strategy

**Mobile first.** The website is used on a phone as much as on a laptop. Always check
at 375px wide as well as desktop.

- **Phone layout order:** Add Entry comes right under the balance. Charts and the side
  rail go **below** the passbook (above 1024px they are the right-hand column).
  Category Breakdown sits between Add Entry and the passbook, folded to a one-line
  summary on phones.
- **Add Entry stays short:** two fields per row (`47%` widths so it fits a 320px
  screen), Category right after Amount, rarely used fields (tags, reward points,
  split across months) under **More Details**, which opens itself when one has a value.
- **Defaults help, they never decide.** The form starts from the last entry's payer
  and payment method. A "💡 … (as before)" suggestion from the note is a tap-to-apply
  chip, **never** applied automatically: category drives card rewards and budgets.
- **Theme tokens only.** Colours come from CSS variables in `global.css`, exposed as
  `ink`, `paper`, `paper-card`, `ledger-green`, `mustard`, `stamp-red`, `muted-text`.
  Never hard-code a colour (dark mode re-themes through the tokens). For raw SVG or
  style colours use `themeColor` / `themeRgba` from `lib/theme.js`.
- **Dark is the default appearance** (Light and System are in Settings). `public/index.html` reads the same stored
  choice to colour the page before the app loads, so change it and `getStoredColorScheme` together.
- **Capitalisation:** every title, section name, tab, button and field label is **Title Case** ("SIP Plan", "Import & Export",
  "Record a Trade", "Points per Unit"; small words like a, of, per, by, vs stay lower-case). Body text, captions and status
  chips are sentence case. Check this on every new screen against the existing ones.
- **Type:** display font (`font-display`) for card titles at `text-lg`; body font
  for text; **mono bold for every number**; small-caps labels are
  `font-body-semibold text-2xs uppercase tracking-wider text-muted-text`.
  Each Tailwind font family maps to one specific weight file, so use the named
  families, not `font-bold`.
- **Cards:** `Card` with `p-4`, inner tiles `rounded-xl border border-ink/10 bg-paper px-3.5 py-2.5`,
  the green-tinted tile (`bg-ledger-green/10`) only for a headline total.
  Match the neighbouring cards on the screen before inventing a new style.
- **Spacing:** forms inserted into a list get equal space above and below
  (`my-3`), not just below.
- **An emoji ignores text colour.** Show state with opacity or a tinted chip (the
  pin: dim = not pinned, mustard chip = pinned), never with `text-*` colour.
- **Money is shown with `formatCurrency` (₹, Indian grouping).** Dates in the
  "8 Oct" short style outside forms.
- **Destructive actions confirm** (`confirmAsync`) and deletes use undo (`useUndoDelete`).
- **Don't add settings** for something with an obvious right answer. Fix the default.

---

## 7. Quality gates (run before every commit)

From `mobile/`:

```bash
npm test                    # node --test: engine, static guards, error reporting
npx expo lint --no-cache    # baseline: 0 errors, 34 warnings; do not add new ones
npm run typecheck           # tsc over lib/**/*.js
```

- **Add a test with every engine change**, pure-function style. The suite has 330+
  tests in `tests/utils.test.mjs`. A test that encodes a bug must be rewritten, not
  deleted (for example a stale-flag withdrawal now counts as cash spend).
- Two workflows run in CI:
  - `.github/workflows/ci.yml` runs lint, typecheck, `npm test` and the Firestore rules tests on
    every **pull request and every branch except `main`**.
  - `.github/workflows/deploy.yml` runs on **push to `main`**: `npm test`, then both apps are built and
    published (the shared one after its database rule checks). It does **not** run lint or
    typecheck. Since we push straight to `main`, run lint and typecheck locally before committing.
- Security rules: `npm run test:rules` at the repo root.

**UI verification (the "UI testing" we actually do):**
1. Start the emulator and seed realistic data (the real-data shape, for example
   a statement-only card with the same dates as production).
2. `npm run web` against the emulator, open the screen at **375px** and at desktop width.
3. Exercise the actual feature (save an entry, mark paid, edit and re-save) and read
   the stored documents back. Assert on stored values, not just on-screen text.
4. Check the neighbouring cards for style consistency, and dark mode.
5. Tear everything down (servers, emulators, debug logs, any temporary `launch.json` edit).

**Verifying production:** read-only. Open the live site in the signed-in browser pane
and read what's on screen or in the local Firestore cache. Compare totals against what
local testing predicted.

---

## 8. Monitoring and offline

- **Sentry** (`lib/sentry.js`, org `splitkhata-y3`): crash and error reporting only,
  `tracesSampleRate: 0`. It is enabled **only in a real production build**
  (`DSN set and __DEV__ false`). Local and dev runs never report, so testing can't
  pollute real errors. Session replay is 10% of sessions and 100% of sessions with an
  error. The recording part of that library does nothing on a website.
- **User-visible errors:** every failed load or save goes through
  `reportError(err, 'what failed')` (`lib/errorReporting.js`). It shows in the
  `ConnectionBanner`, keeps a short newest-first history, and forwards to Sentry.
  Never swallow a Firestore error with a bare `console.warn`.
- **Offline (website):** `mobile/public/sw.js` caches the app so it opens with no
  internet. Each tab's code is a separate file fetched only when the tab is opened,
  and a missing one crashes the whole app, so the worker saves **every file of the
  current build** (following the names the bundles mention) when it installs and on
  each launch, and deletes an old build only once the new one is saved in full
  (`tests/offline-sw.test.mjs`). Firestore keeps an IndexedDB copy of the data it has
  been asked for (open a screen once online to have its data offline) and queues
  writes until you're back online. The fonts are bundled, so they work offline.
  A write's promise settles only when the server answers, so a form never waits on it
  indefinitely: don't await it, or wait with `waitForSave` and say it is not synced yet.
  Sign-in (the first time), the Portfolio NAV refresh and the AI features (Quick Add,
  receipt scan, digests, Ask) still need internet. The cache name is `splitkhata-offline-v2`;
  changing caching behaviour means changing that name.
- **After every deploy, reload the site twice.** The service worker serves the old
  version once while it updates in the background.

---

## 9. Versioning, commits and deploy

- **Bump the version on every push:** `node scripts/bump-version.mjs <major|minor|patch>`
  from `mobile/`. It updates `package.json`, `package-lock.json` and `app.json`. The number shows under the app title.
  - **patch**: a fix or small tweak
  - **minor**: a new feature or a large internal change (v3.1.0 was the shared entry form)
  - **major**: a big redesign or a breaking data change
- **Commit message:** `vX.Y.Z: short description of what the user gets`, lower-case after
  the colon, one line, then the attribution trailer:

  ```
  v3.1.4: make a pinned entry visibly different (tinted chip, unpinned dimmed)

  Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
  ```
- **Commit and push only when asked.** The usual instruction is "bump version, commit
  and push". Until then, changes stay uncommitted. Never force-push, never skip hooks.
- **Release straight to `main`.** Don't create a feature branch or open a pull request:
  commit and push to `main`. A session working in its own worktree rebases on
  `origin/main` and pushes its commit to `main`. Nothing runs lint, typecheck or (apart from
  the shared deploy's own check) the rules tests on that push, so run every gate in
  section 7, including `npm run test:rules`, before it. Dependabot still opens its own PRs.
- **Deploy:** a push to `main` runs `.github/workflows/deploy.yml`, which publishes **both** apps.
  After the tests, one job publishes `pages-redirect/` to Pages (copying `index.html` to `404.html`
  so deep links forward too); a second builds your own app at the root
  (`npm run export:home`) and deploys the site only to `https://splitkhata-home.web.app`, with a
  service account that can publish websites and nothing else; the third checks the shared database
  rules, then deploys the shared site and those rules to its own Firebase project. Any can fail
  without stopping the others, so check every job is green (`gh run list`), then reload each site
  twice and confirm the version under the title. Other people use the shared app, so anything
  pushed to `main` (a merged Dependabot PR too) reaches them.
- **Your own app has one address**, `splitkhata-home.web.app`. The Pages address forwards to the
  same page there (its front page to `/household`); sign-in and offline entries do not carry across.
- **Dependabot** (`.github/dependabot.yml`) opens weekly, grouped PRs on Mondays: Expo SDK
  patch releases (one PR), our own libraries (firebase, Sentry, NativeWind, react-native-web,
  fonts: minor and patch), the root Firebase tooling, and GitHub Actions. It deliberately
  **ignores** `react`, `react-native` and the libraries Expo pins, plus the majors of
  `tailwindcss`, `typescript`, `eslint` and `firebase`. Those move only with an Expo SDK
  upgrade (`npx expo install --fix`), by hand. Each PR is checked by `ci.yml`; merge only
  when it is green. Merging to `main` deploys both apps, so reload twice afterwards.
- **One-off tools are removed afterwards.** A temporary import button shipped as
  v3.0.16 and was deleted in v3.0.17 once its job was done. Don't leave dead code behind.

---

## 10. Working agreements

- **Ask only when blocked or the action is destructive or touches production data.**
  For design choices, pick the recommended option, state the assumption, and go. Don't
  open question pop-ups for things with a sensible default.
- **Bigger or unclear features:** explain what and why in chat first, wait for a yes,
  then build. The gap-analysis backlog (P0/P1/P2/D) was worked one item at a time.
- **Ambiguous payer on an imported or unsplit entry:** never guess. Ask, one entry at
  a time, so the answer can be discussed.
- **Production data is changed by the user, not by automation.** Claude does not write to
  the live database, extract sign-in tokens or other credentials, or batch-edit entries
  through the browser. When a bulk change is needed, build a small, tested, one-time
  tool (preview, then confirm) that the user runs while signed in, then remove it.
- **Test locally first, then verify on production read-only.** Never mark something
  done on a local result alone: confirm the live numbers afterwards.
- **Report honestly:** say what was tested, what wasn't, and what's still open. If a
  figure doesn't reconcile, say by how much.

---

## 11. Known gotchas

- The browser pane may not composite screenshots when hidden; use text and style reads then.
- **Axis Supermoney follows its own cashback T&C** (read from Axis's PDF, 2026-10): 3% only for QR
  payments through the super.money app, 1% on everything else eligible, nothing under Rs 100, rounded down
  per transaction; the 3% part is capped at what the other spend earned that cycle (Rs 100 floor). A
  cycle's cashback is credited in the NEXT cycle, 3 days before that cycle's statement date (`CARD_CREDIT_TIMING`,
  offset -4 because a cycle here ends the day after the statement date). Excluded: repayments, utilities,
  fuel, jewellery/watches, cash, wallet loads, insurance, education, government, financial institutions,
  rent, EMI, telecom, gift cards, tolls. New Axis transactions default to 1%; tick 3% for super.money spend.
- **Card settings have one date, the Anniversary Date** (stored as `renewalDate`). Its month starts the card
  year, the annual milestone window and the fee year (`getCardAnniversaryMonth`); cards that only have the
  old "Annual Milestone from" month keep working through that fallback, and saving the card turns it into a
  date. The "spend counted so far" figures (card year, quarter, starting points) are set in Add Card and can be
  amended in Edit Card under Opening Balances - current card year / quarter only, stored under that period's key.
- **A card's cycle starts the day after its statement date**: statement date 15th -> billing day 16 (Axis,
  confirmed: 16 Sep purchases are on its statement, 16 Oct ones are not). A cycle's end is therefore statement
  date + 1, and credit-timing offsets in `CARD_CREDIT_TIMING` are measured from it. HSBC Live+ is deliberately
  left on billing day 10 (credit offset 2): no purchase has ever been dated the 10th, so there is no proof yet
  of which statement such a purchase lands on. If one shows it is the one *before* the 11th, set the card's billing
  day to 11 and the HSBC offset to 1 (confirmations carry over - see `findCycleRecord`). Saved bill/reward confirmations are found by cycle start within
  one day (`findCycleRecord`), so moving a billing day by one does not orphan them.
- **The card year is the card's, not the financial year** (`getCardYearWindow`): it starts in the anniversary
  month (anniversary date's month, else the old stored milestone month, else January) on the card's
  statement-cycle start day, so it is whole statement cycles (April + 10th = 10 Apr - 9 Apr). A reward counts
  toward the year its statement was *earned* in, not the year its credit landed in. The fee-waiver "Milestone
  Progress" window is the same year; saved starting-spend figures keyed by the 1st of the month are still found
  (matched by year-month in `getAnnualStartingSpend`). Cashback cards lead with the card-year tile and have no
  "Still to be credited" tile (each credit shows as a dated line in its cycle); points cards keep both their
  points balance and that tile.
- **Cashback comes back as a credit on the next statement.** For every rupee cashback card (not
  points, not statement-only) the ledger puts each *closed* statement's reward (your confirmed figure,
  else the expected one) on the bill of the cycle containing its credit date (`cashbackCredits`,
  `cycleBills[].cashbackCredit`). Nothing is stored, so never also enter it as a negative transaction.
  It only applies to credits dated on/after `CASHBACK_CREDIT_LINES_FROM` (2026-10-01); older ones
  were typed in by hand as negative transactions.
- **Statement summaries are in their shadow phase.** `useStatementSummaries` writes one summary per closed
  statement (`computeStatementSummaries`: spend, bill, reward, plus a chained fingerprint of every input
  including all earlier statements) to its own `cardStatementSummaries` collection, `{cardId}|{cycleStart}`.
  **Nothing reads or shows them yet** - the app still computes everything live. It only writes after cards,
  transactions and cycle confirmations have all loaded, 4 s after the last change, 25 items per pass. A summary
  whose fingerprint is unchanged but whose numbers differ is reported quietly to Sentry as drift (no banner).
  Bump `STATEMENT_SUMMARY_ENGINE` whenever the reward/bill maths changes so every summary is rewritten.
- **A statement-only card shows only what a typed statement amount can support.** No Last Statement tile, Billing Cycle
  History, "Spent so far" / "Estimated reward" tiles, Annual Fee & Value tile (`computeCardAnnualValue` returns null) or
  search box. There is no "expected" bill to confirm (you typed it), no running spend (the one amount in a cycle is the
  statement), and "paid" lives on each statement row (`txn.paidAt`, which Estimated Card Bills reads) - the tile's own
  paid box wrote a cycle record nothing read. The list says "Statements" / "1 statement". Milestone Progress stays: the
  fee-waiver spend is built from the statement amounts. A new card-screen feature needs an `isStatementOnlyCard` check.
- **A ₹0 card line is allowed when it carries points.** Enter ₹0 as the amount and the points (or cashback) in the Override
  box - for a bank bonus or a lump from spending before tracking began (`isSavableCardTxnAmount`). Without an override a
  zero amount is rejected, and a statement-only card never takes one. The bill does not move; the statement's reward
  moves by exactly the override.
- **HSBC lines explain themselves** ("How was this worked out?" on the Cards screen, `describeRewardCalculation`; every
  engine line that depends on other lines carries a `detail`). Premier: the sub-₹100 leftover is carried from line to
  line AND from one statement into the next (confirmed against HSBC; shown as "left over after the last line, carried into
  the next statement"), the capped-category
  and Travel-with-Points monthly limits show what was used before. Live+: the ₹1,200 statement bonus cap is used up in
  date order, so a line shows what the lines before it used and what actually counts, and the pills add up to the
  statement total (HSBC rounds once on the totals, so lines can differ by a rupee). A line you overrode says what the
  calculation gave; that note works on every card. HDFC Diners lines explain the ₹150 slab (and the leftover that earns
  nothing), the category multiplier, each cap in the order it is checked, the statement limit and the grocery credit date;
  Axis lines explain their 1% / 3% pool, the ₹100 minimum and the statement-level 3% pool limit. SBI Cashback is
  statement-only for now, so it has none. Add `detail` to a new engine only if its lines depend on each other.
- **A trip can use several foreign currencies.** `trip.currency` stays the main one; `trip.otherCurrencies` holds the
  rest (`getTripCurrencies`). An entry's `localCurrency` and a cash record's `currency` say which one an amount is in;
  absent means the main currency, so older data needs no migration. Each currency is its own pool of cash: starting cash
  is stored per currency and owner (`opening_${tripId}_${currency}[_${owner}]`), cash only pays for purchases in its own
  currency until an exchange is recorded, and cash balances are listed per currency
  (`computeTripCashByCurrency`; `computeTripCashStats` is the main currency only). A currency can't be removed from a
  trip while anything in it exists. Rupee totals, splits and balances never look at the local currency.
- **Settle Up only shows while something is owed** (household and trips with a guest): with a settled balance / no settlement lines the button is hidden, because it exists to pay off a balance. Two-person trips never had it (they use Add to Main Ledger).
- A statement-only card entered with the statement date falls inside the open cycle,
  which is why it's tracked per statement (paid/unpaid) and never as a "next statement".
- An old "Cash withdrawal" checkbox once let ordinary cash purchases be flagged as
  withdrawals (they were counted as cash coming in and double-charged to the trip).
  The checkbox is gone; the flag is ignored on cash-paid entries.
- The browser's NetInfo probe (`HEAD /`) 404s on GitHub Pages, so it is switched off on the web
  (`ConnectionBanner`); the app only uses the browser's online signal.
- Pins sort within the currently shown list (for Household, the selected month).
- **A blank page must never be silent.** `RootLayout` draws after the fonts load, fail, or 4 s pass - never "only when all
  fonts are in" (a stalled/rejected font used to leave the whole app blank: no header, no message, no console error).
  `public/index.html` also carries a plain-HTML startup watchdog: if nothing readable is on screen after 10 s it shows the
  errors it saw (including scripts that failed to load) and a "Reset app and reload" button that clears the service worker
  and its cache, never your data. Test changes to it with a build whose entry script 404s.
- **Startup must never wait on Google's sign-in iframe.** On web, auth is created with `initializeAuth` and no
  `popupRedirectResolver`; `signInWithGooglePopup` passes `browserPopupRedirectResolver` itself. With `getAuth()` the SDK
  waits for `firebaseapp.com/__/auth/iframe` before it will say whether you are signed in (always for the redirect check,
  proactively on Safari/phones), and when Safari left that request pending the app stayed blank forever. If startup is
  still slow the blank screen turns into a "Still starting up..." message with a Reload button (`StartupWait`).
- **The page covers the whole phone screen and pads itself** (`viewport-fit=cover` in `public/index.html`). Without it the
  safe margins read as zero and the Home Screen app's tab bar sits under the rounded corners and home indicator. Anything
  pinned to the bottom of the whole app adds `useSafeAreaInsets().bottom`; a tab bar with a set height must add it to that
  height, because React Navigation uses a set height as it is. Desktop and ordinary Safari report zero. To try it on a
  computer, give the safe-area probe element (the last fixed `div` in `body`) a bottom padding and resize the window.
- **Nothing readable at the very top of the Home Screen app.** iOS 26 and later blur a strip there even with a solid status
  bar, so the root layout leaves `TOP_BLUR_GAP` points empty above the connection banner (`lib/homeScreen.js`). The top safe
  margin is applied once, by the root layout, not by `AppHeader`. A full-screen pop-up needs the same room at its top.
- **An iPhone Home Screen app signs in without a pop-up.** There (`navigator.standalone`) Firebase's popup never reports
  back, so the window goes to Google and returns with the ID token after the `#` (`lib/googleRedirect.js`). A script in the
  head of `public/index.html` takes it out of the address before anything else runs, and only the answer matching this
  device's `state` and `nonce` is used. It needs the app's address (`.../splitkhata/`, trailing slash) under **Authorized
  redirect URIs** on the Google web OAuth client, and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` in the build. Safari, desktop and a
  build without that id keep the popup. It can only be proved on a real iPhone.
- **Expo packages move together, one SDK at a time.** `expo-router` 58 needs `expo-constants` 58 and the rest of SDK 58, so a
  Dependabot PR that bumps only one of them fails `npm ci` (ERESOLVE). Upgrade with `npx expo install expo@~X` then
  `npx expo install --check`, and verify the app in the browser before merging. `@sentry/react-native` stays on `^8.30` on
  purpose; `expo install --check` suggesting an older one is informational.
- **On a phone the charts sit above the passbook, folded to one line** (Category Breakdown, By Payment Method, Monthly
  Spend, Household Spending - `FoldHeader`), with Budget Alerts and the Forecast above them; nothing is left below the
  history. On a wide screen they stay in the side rail, open. A new chart card should follow the same pattern.
- **A refund is a negative amount** (money received rather than spent). Add/Edit Entry have a "Refund / Reversal (enters it
  as a minus)" box - the same wording as a card transaction - and a typed leading "-" does the same: the amount is typed positive and saved as a minus (`parseSignedAmountInput`), local amount too. Balances,
  budgets, Monthly Spend and category totals are all net, and a card-paid one becomes a card refund. Custom-split shares
  stay positive proportions. Donuts draw only what was spent; the centre total and legend show the net. Settlements are
  never "received", and a refund does not use up trip cash. A refund paid with a Cash-type method (Amazon Pay and Wallet are set up
  as Cash) is left out of Total trip expense like any cash purchase, unless it puts back an owner's own cash, which comes off
  what counted.
- The Travel tab's "By Payment Method" donut (`PaymentMethodChart`, `groupByPaymentMethod`) counts exactly what the
  Category Breakdown counts (`isCountableSpend`), so the two totals match; entries with no method are "Not specified". Tapping a
  method (or a category) opens its entries in the shared `SpendDrilldownModal` (`getPaymentMethodEntries`,
  `getCategoryEntries`). The passbook search and the search across all entries share `entryMatchesSearch` (every word
  must match note, category, payer, trip, payment method, amount or tag).
- `EntryList` draws 100 rows at a time (`PAGE_SIZE`) with a "Show N More" button; the count in its header
  still covers every match, and a jump-to-entry highlight floats to the top so it is always drawn.
- **The Portfolio tab shows; Settings -> Portfolio changes.** The SIP plan, limits and imports are Settings pages (a group in
  `SettingsModal`, components in `PortfolioSettings.js`); the tab opens them with `useSettingsModal().open('portfolioLimits')`
  and friends. Quick actions that belong where you are (Record a trade) are a pop-up (`PortfolioSheet`), never a form
  inserted at the top of the page.
- **Portfolio holdings have an owner, and an import never overwrites another person's data.** `owner` on a catalog fund (absent = Yash) is
  the only per-person field; every other number is filtered by it (`fundsForView`). Import writes are computed by `buildImportWrites` (merge,
  never replace: `mergeCatalog`, `mergeOverlap`, `mergeSipPlan`), snapshot ids and `lastSync` keys carry the owner. A stock is a catalog
  entry with `kind: 'stock'`, priced at each import and excluded from the NAV fetch, the NAV date, SIPs and fund-only metrics
  (`docs/PORTFOLIO.md`, Whose holdings / Stocks).
- **Portfolio tax rules live in `TAX` / `taxBucket` (`lib/portfolioLedger.js`)** and are for FY 2026-27; re-check them after
  each Budget, and keep every tax or exit-load figure labelled an estimate. Entries filled in after a transaction statement
  are estimates and the cards must say so (`docs/PORTFOLIO.md`, Analysis cards).
- **Portfolio SIP plan is a dated schedule** (`normalizeSipSchedule`, `sipAmountFn`): an edit applies from its own date and
  never rewrites earlier estimated units. Every rupee amount on the tab goes through `usePortfolioPrivacy()` (the "Hide
  amounts" switch), not `formatCurrency` directly.
- **The Portfolio tab's NAV source (api.mfapi.in) drops the CORS header on cached replies.** A bare `/mf/<code>` fails
  in the browser for some schemes; the backfill asks with `?startDate=&endDate=` (answered fresh, only the missing rows),
  two schemes at a time, with retries. Units between snapshots are an SIP-based estimate and are labelled "units est.";
  Kite's `last_price` in its holdings is days stale, so only units and average cost are read from it (`docs/PORTFOLIO.md`).
- GitHub's "AI Scan for PRs" is explicitly **disabled** on all repos
  (`gh api repos/Yash-Kothari/<repo>/code-scanning/ai-scan`).

## Shared edition

- A second build of the same code (`EXPO_PUBLIC_EDITION=shared`), Splitwise-style, for sharing with other people:
  a **Personal** tab (net balance per person across everything) and a **Groups** tab, on its own Firebase project.
  **The admin app is the default and must stay untouched** - unset edition = previous behaviour, enforced by guard
  tests. Design, setup and limits: `docs/SHARED_EDITION.md`.
- Every Firestore path goes through `col()` / `docAt()` in `lib/firebase.js` (never a raw `collection(dbInstance, 'x')`).
  Rules for the shared project are `firestore.shared.rules`; after changing them or the group code run
  `npm run test:shared-rules` against `firebase emulators:start --config firebase.shared.json`.
- Rules v2 gotcha: a bare `{document=**}` also matches the parent document itself - use `/{col}/{document=**}` for
  "everything inside".
- Firestore gotcha: a listener inside a group started before the server has the group doc is rejected and dropped
  for good - wait for `pending` to clear (see `subscribeToMyGroups`, `usePersonalBalances`).
- People are identified across groups by **email**; the shared edition's entries store the member's **Gmail** (the admin app's store names). A person's name is their account's profile (`profiles/{gmail}`), not part of any group, so two people
  in a group may share a name; they are then shown with the start of their Gmail (`memberLabels`).
- The Personal tab and a group's own screen must never disagree: both use `computeSettlements` with `keepOrder`,
  and a Personal-tab payment is saved inside the groups it pays off (`planPersonalSettlement`), never only in the
  one-to-one ledger. Wording that differs between editions goes through `lib/edition.js` (`LEDGER_NAME`, `FEATURES`).
