# Shared edition (Splitwise-style)

A version of Splitkhata anyone can sign into with their own Google account to split expenses with other
registered people, at <https://splitkhata-app.web.app>. Two tabs:

- **Personal** - what you owe or are owed, **per person, added up across every group and one-to-one tab**.
  Tap a person to see the groups behind the number, **Settle up** (records a payment) or **Add expense**
  together. "Split with someone" starts a one-to-one tab with a person by their Gmail.
- **Groups** - a flat, a trip, a dinner: create a group, add people by Gmail, then add expenses, splits and
  balances exactly as in the admin app's Household ledger.

No Travel, Cards, Payments, AI, PIN lock or recurring bills in this edition. It is the same codebase as the
current ("admin") app, switched by one build-time variable, running against a **separate Firebase project**,
so the admin app, its data and its rules are never touched.

## How the two editions differ

| | admin (default) | shared |
|---|---|---|
| Build switch | `EXPO_PUBLIC_EDITION` unset | `EXPO_PUBLIC_EDITION=shared` |
| Firebase project | `splitkhata-96cbd` (hardcoded) | your own, via `EXPO_PUBLIC_FIREBASE_*` |
| Who can sign in | the two allowlisted emails | any verified Google account |
| Data paths | top-level `expenses`, `members`, `settings`... | `groups/{groupId}/expenses`... |
| Rules file | `firestore.rules` (allowlist) | `firestore.shared.rules` (membership) |
| Screens | Payments, Household, Travel, Cards, AI | Personal, Groups |
| Site | `splitkhata-home.web.app` | `splitkhata-app.web.app` |

`lib/edition.js` holds the switch and the `FEATURES` flags. Unset (or anything but `shared`) is the admin
edition, byte-for-byte the previous behaviour - `app.config.js` returns `app.json` untouched, and a guard test
fails if that changes.

## Data model

- `groups/{id}` = `{ ownerUid, memberEmails: [lowercase emails], name, kind: 'group' | 'direct', createdAt }`.
  A `direct` group is the hidden two-person ledger behind "you and Raj"; its id is `direct~<emailA>~<emailB>`
  (emails sorted), which the rules enforce so nobody can squat on or duplicate someone else's.
- `groups/{id}/members/{email}` = `{ email, createdAt }` - the person records, keyed by lowercase email. They hold no name.
  **Entries, splits and balances identify a person by that Gmail** (`payer`, `owedBy`, `splitAmong`, `splitShares`
  all hold Gmails), and the balance engine, which works on any label, is shared with the admin app. A name is only
  looked up to be shown (`PeopleContext`: `label(key)`, `personOptions`), so changing one never touches an entry.
- `profiles/{email}` = `{ name, updatedAt }` - one per account, keyed by lowercase Gmail: the name that person goes by everywhere.
  Only that account writes it; anyone signed in can look one up by Gmail; nobody can list them.
- `groups/{id}/expenses`, `categories`, `settings`, ... - the same collections the admin app uses, under the group.
- A new group or one-to-one tab gets its own copy of the shared edition's `DEFAULT_CATEGORIES` (`lib/utils.js`) when
  first opened; members then change it in Settings. Editing the defaults never changes a group that already has them.
- A person can be added **before they have signed in**: adding their email gives them the group the moment they do.

## Only changes are fetched
Each group's entries are kept on the device and topped up with what changed (see
`PROJECT_RULES.md` section 4), both in the open group and on the Personal tab. Deleting
entries leaves a note under the group's `deletions`, which any member may write; deleting
the group clears it. Someone removed and added back while their app stays open may need to
reopen it if the app did not notice the change.

## How balances add up across groups

Each group counts on the Personal tab exactly as its own screen lists it: `computePersonalBalances`
(lib/utils.js) takes the group's "who owes whom" lines (`computeSettlements`, classified the same way as any
balance) and `usePersonalBalances` listens to every group you are in, read-only, summing per person by email.
So in a group of three or more, who you owe follows the group's simplified list, not who happened to pay.

In this edition people are matched in **member order** (`keepOrder`), not by amount: paying a line removes
that line and changes no other. Anything under one paisa counts as settled.

**Settle Up** on the Personal tab records the payment **inside the groups it pays off**
(`planPersonalSettlement`, saved in one batch), so the group's balance changes too and the same debt cannot be
paid twice:

- paying the whole balance clears every group with that person, including ones where the debt runs the other way;
- a part payment goes to the groups owing in that direction, largest first;
- anything extra goes in the one-to-one ledger;
- if the groups cancel each other out, **Mark Settled** clears them with no money changing hands.

Because people are recorded on entries by **Gmail**, two people may share a name without any confusion in the data;
the app still numbers the second "Raj" ("Raj 2") when a name is set automatically, so lists stay readable.

## Joining, leaving, removing and deleting

- **Past expenses never change when people do.** An even split saves the people it is between (`splitAmong`, with
  `splitAll` when that was everyone). Before someone new is added, older splits that name nobody are given the people
  they had.
- **A person record outlives membership**, so old balances still add up. Only people whose email is on the group can
  be picked for a new expense; editing an old one also offers whoever it already counts. A payment can still be
  recorded with someone who left while something is owed, and the Personal tab shows them only until it is settled.
- **Remove** (owner, in the group's people list) and **Leave Group** (anyone else) both need that person to be settled
  up in the group, whether they owe or are owed, checked against the server. The balance check is the app's; the rules
  only enforce who may remove or leave. Removing someone no expense counts (a wrong email, say) leaves no record behind.
- **Delete Group** (owner, never a one-to-one ledger) warns that it is permanent and affects everyone. It removes
  everyone else's access, clears every collection under the group (`GROUP_COLLECTIONS`, guarded by a test), then
  deletes the people and the group together. It needs a connection; if interrupted, deleting again finishes it.

## Who people are

Nobody types a name for someone else. Adding a person (to a group, or by "Split with someone") takes their Gmail only.
A name belongs to the **account**, not to a group:

- The first time someone signs in, their profile is made from their Google first name (`ensureOwnProfile`, run from
  `AuthContext`). They change it in one place: the **Your Name** card in Settings > Account (or "Change Name" on their own
  row in a group's people list); `setOwnName` changes it for every group and one-to-one tab at once. Nobody can rename someone else.
- A person who has not signed in has no profile yet, so they show as the first part of their email, marked "Invited". Their
  real name appears the moment they sign in, with no step in any group.
- Group records name nobody. `subscribeToMemberProfiles` (firebase.js) joins each record with that Gmail's profile
  (`applyProfileNames`), one listener per Gmail however many groups name them, and everything downstream just sees names.
- Two people may share a name; they are shown as "Yash (yash.work)" (`memberLabels`).
- Entries made before this (which saved names) are not understood: the shared database was emptied before it went live.
- A payment (Settle Up) is an entry like any other and shows in the group's passbook, so it can be edited or deleted
  there. The shared edition has no Payments tab.

## The "How it works" tour

A short card (`components/WelcomeTips.js`, steps in `lib/tips.js`) opens when a signed-in person opens the shared app: Home Screen
(phones and tablets in a browser tab only), Personal, Groups, adding expenses and split types, categories, budgets, charts / search / pin / export, one-to-one tabs, settling up. Every point must be something the shared app really does. It shows on every open until the
person ticks "Don't show this again"; closing it without ticking hides it for that visit only. The choice lives in that browser's
storage, one key per account (`splitkhata_tips_hidden_<gmail>`), so it comes back on a new phone or after site data is cleared.
Settings > Account > Show the tour opens it again. Nothing is saved on the server. Not in your own app.

## "What's new"

`lib/whatsNew.js` holds `RELEASE_NOTES` (newest first). Add an entry with a release that changes something people can see, and
only then. When the app opens, anyone with unseen notes gets one card with all of them (`components/WhatsNew.js`, decided in
`WelcomeTips`), instead of the tour that time; closing it records the running version for that account in that browser
(`splitkhata_seen_version_<gmail>`). With no record (new person, new phone, cleared data) nothing is announced. Settings >
Account > What's new shows every note, once there is at least one. A test refuses a note for a version not yet reached, so bump first.

## Devices (where an account is signed in)

Each browser that opens the shared app signed in is recorded once in `devices/{gmail}~{random device id}` (`recordDevice`,
from `AuthContext`; refreshed when the app returns to the front after 30 minutes): browser and version, system, phone /
tablet / computer, Home Screen app or not, the Splitkhata version, the address it used, first and last time open, and an
optional name the person gave it. Nothing else: no IP address, no content. The id is random and kept in that browser's
storage (`lib/deviceInfo.js`), so a cleared browser is a new device. The browser's own profile (Chrome profile) is not
visible to a page; only the Google account is.

- Only an admin account sees its own list on the Personal tab (**Your Devices**: name one, remove an old one); ordinary people are still recorded (the Admin tab needs that) but are not shown the list. Removing only
  takes it off the list: it returns the next time that browser opens the app.
- **Signing out removes the browser's record** (`signOutUser`), so the list shows where an account is signed in now. It gives up
  after 4 seconds (offline) and signs out anyway, leaving the record. Closing a tab without signing out leaves it too.
- The owner's Admin tab lists all devices (**All Devices**, newest first, with a filter for ones needing attention: an older
  version than the build the admin is on, or not open for 3 days) and each person's own under their page. Otherwise read only.
- **Sign out this device** (Admin > All Devices, or a person's page): sets `signOutRequestedAt` on that record. Each browser watches
  its own record (`watchOwnDeviceSignOut`, from `AuthContext`) and signs itself out when it appears (which also deletes the record),
  while it is open and online or the next time it opens. This is a request the app honours, not a lock: the Google session is not
  revoked (that needs the Admin SDK, which means a Cloud Function and the paid Blaze plan) and the person can sign straight in again.
- **Records not opened for 7 days are removed automatically**, but only while the owner has the Admin tab open (there is no server
  to do it on a schedule on the free plan): `removeExpiredDevices` deletes each once, and the rules only let someone other than the
  person delete a record whose `lastSeen` is over 7 days old, so a record just refreshed by its browser is refused and kept. A
  browser that comes back later simply records itself again.
- Rules: you read, rename and delete your own record; `firstSeen` never changes; `lastSeen` must be the server's time;
  an admin reads all and may only set `signOutRequestedAt` (to the real time) or delete a record over 7 days old, nothing else.
  A device appears only once it has opened a version that records it.
- The owner notice (`OWNER_ACCESS_NOTICE`) says the owner can see this.
- The app looks its own record up before writing it, and for a browser it has not recorded there is no document to read an
  email from, so `get` is judged by the id (`<your Gmail>~...`) rather than by the record's contents. Until that was fixed
  (v3.47.0) the lookup was refused for everyone but an admin and no ordinary account ever got a device record.

## The admin screen (the app's owner)

An account listed in the shared project's `admins` collection gets an **Admin** tab (`app/(tabs)/admin.js`): every
person and group, a person's Personal balances and group list as they see them, and any group's people, balances and
entries. **It only reads**: the rules give a listed account nothing it could write (a guard test also stops the
screen importing anything that writes). Everyone is told: `OWNER_ACCESS_NOTICE` (`lib/edition.js`) shows on the
sign-in screen and at the foot of the Personal tab. Change the wording if the access ever changes.

To add yourself: Firebase console -> the shared project -> Firestore -> Start collection `admins` -> **Document ID** =
your Google email in lowercase -> save (it needs no particular fields). Delete the record to remove the access. No
account can add, change or list these records from the app. Reload the app after adding it.

**Open Their App (Read Only)** on a person's page shows the whole app as they see it, under a "Viewing as" banner with
Exit. `AuthContext` hands the screens that person as the signed-in user, and every Firestore write in `lib/firebase.js`
is refused while `setReadOnly` is on (a guard test keeps all writes behind it; the rules refuse them as well).

Viewing other people's data leaves a copy in that browser's offline cache, so use it on your own device.

## How accounts are kept apart

1. **Data lives under the group.** Every Firestore call in `lib/firebase.js` goes through `col()` / `docAt()`.
   In the shared edition they build `groups/{groupId}/...` and *throw* if no group is open - they can never fall
   back to a top-level path. A guard test fails if a raw `collection(dbInstance, 'x')` is added.
2. **The rules enforce it** (`firestore.shared.rules`): members of a group read and write inside it; anyone can
   create a group (as its owner and a member); any member can add people; only the group's owner renames or deletes it
   or removes others; a non-owner can leave; the owner can't be removed, ownership never moves, 20 people
   max, a direct ledger can't be deleted and its two people never change. The one exception to members-only reading is
   the admin screen above. Anything else outside `groups/` is denied.
3. **Tested against the real emulators**: `npm run test:shared-rules` (81 checks with fake Google accounts:
   reads, writes, batches, queries, direct-ledger squatting, adding, leaving, removal, unverified email,
   top-level paths, the admin's read-only access). Run it after any change to the rules or the group code.
4. The shared build contains none of the admin app's identifiers (API key, project id, allowlist emails).

## Setting it up (needs the owner of the Google/Firebase account - not something Claude can do)

1. Create a new Firebase project (not `splitkhata-96cbd`). Enable **Authentication -> Google** and
   **Firestore** (production mode). Add a **Web app** and copy its config.
2. The site's address is a Hosting site of its own (`splitkhata-app`, created with
   `firebase hosting:sites:create`), named in `firebase.shared.json`; the project's default site only forwards to it.
   In Authentication -> Settings -> Authorized domains, add `splitkhata-app.web.app`.
3. Create a service account (roles: Firebase Admin + Service Usage Consumer), download its JSON key.
4. In the GitHub repo -> Settings -> Secrets and variables -> Actions, add the repo **variables**
   `SHARED_FIREBASE_API_KEY`, `..._AUTH_DOMAIN`, `..._PROJECT_ID`, `..._STORAGE_BUCKET`,
   `..._MESSAGING_SENDER_ID`, `..._APP_ID` and the **secret** `SHARED_FIREBASE_SERVICE_ACCOUNT` (the JSON key).
5. For sign-in from an **iPhone Home Screen app** (a pop-up cannot report back there): in Google Cloud console ->
   APIs & Services -> Credentials, with the shared project selected, open the OAuth client "Web client (auto created
   by Google Service)". Add `https://splitkhata-app.web.app/` (with the final slash) under **Authorized redirect
   URIs**, and add its Client ID as the repo **variable** `SHARED_GOOGLE_WEB_CLIENT_ID`. A build without the
   variable still signs in from a browser tab, but not from the Home Screen icon.
6. Every push to `main` then publishes it: the "Deploy both apps" workflow tests, checks the shared rules, builds,
   and deploys the rules, the index and the site to the shared project only, alongside your own app. To publish
   without a push: Actions -> "Deploy both apps" -> Run workflow (it publishes both).

## Deleting your own account

**Delete Your Account** (Settings > Account, under Your Name) removes what is the account's own, in this order (`deleteMyAccount`,
lib/firebase.js): Google's sign-in confirmation (only if the last sign-in was more than 4 minutes ago), a fresh server check,
the groups only you were in, your place in every other group, your devices, your profile, then the sign-in itself. The page
then reloads and the browser's offline copy is cleared (best effort).

- It is **refused** until you are settled up in every group and one-to-one tab (the same check as leaving), and while you own
  a group other people are still in (delete the group or remove them first). The screen says which.
- **What stays**: expenses you shared stay in the groups and tabs of the people you shared them with, so their balances still
  add up; they show you as the first part of your Gmail ("Invited" until you sign in again). One-to-one tabs stay on the other
  person's side (the rules never let a tab be deleted or left).
- Signing in again later with the same Google account makes a new person with a new profile.
- While it runs the whole app is replaced by a plain "Deleting your account" screen, so nothing is still listening to a group
  being left. If it stops part way, run it again; nothing needs undoing.
- No rule changed for this: leaving, deleting an owned group and removing your own devices and profile were already allowed.
- iPhone Home Screen app: Google's confirmation uses a pop-up, which cannot report back there. If the last sign-in was older
  than 4 minutes the message says to sign out, sign in again and delete straight away.

## Protecting the project from misuse (the owner does these)

The App Check steps are in the Google consoles; Claude cannot do them. Do them before the link goes beyond people you know.

**1. Stay on the free plan (no budget alert needed).** This project is free only. Both Firebase projects are on the **Spark**
plan (checked under Firebase console -> Usage and billing), which has no billing account, so no bill is possible: when a free
daily limit is reached (Firestore: 50,000 reads and 20,000 writes a day), that service simply stops until the next day. Never
switch a project to Blaze. Budget alerts exist only with billing, so there is none to set up.

**2. App Check** (so only this app on a real browser can use the database, not a script with the public Firebase keys). The app
already sends the token when it has a site key; nothing blocks anyone until you enforce it.
1. Create a **reCAPTCHA Enterprise** key (Google now lists it as "Fraud Defense"; the old v3 page only offers this) in the
   shared project's Google Cloud console: type **website**, domains `splitkhata-app.web.app` and `splitkhata-shared.web.app`
   (and `localhost` only if you test locally), score-based, no challenge. Its **site key** is public. The app uses
   `ReCaptchaEnterpriseProvider`, so the key must be an Enterprise one.
2. Firebase console -> shared project -> App Check -> Apps -> the web app -> choose **reCAPTCHA Enterprise** and paste the
   **site key** (an Enterprise key needs no secret key; the reCAPTCHA Enterprise API must be enabled on the project, which the
   console offers to do). Token time-to-live: default is fine.
3. GitHub -> Settings -> Secrets and variables -> Actions -> Variables: add `SHARED_APPCHECK_SITE_KEY` = the **site key**.
4. Push anything to main (or Actions -> Deploy both apps -> Run workflow). The deploy builds with the key.
5. Firebase console -> App Check -> **Cloud Firestore** -> Metrics: after a day of real use, nearly all requests should show as
   **Verified**. Anything shown as Unverified is a browser still on an old copy of the app, or a script.
6. When Verified is where you want it, press **Enforce** for Cloud Firestore. Do it once: from then on unverified requests are
   refused, including old copies of the app until they reload. To undo, press Unenforce.
**Your own app** (project `splitkhata-96cbd`) works the same way with its own key: make a reCAPTCHA Enterprise key in that project
for `splitkhata-home.web.app`, register it under App Check in the Firebase console of that project, and set the GitHub variable
`HOME_APPCHECK_SITE_KEY` to the site key. Without the variable its build is unchanged.
Sign-in (Firebase Authentication) is not covered by App Check; Google's own sign-in screen and rate limits protect it.

## Developing locally

```bash
# terminal 1 - shared emulators (own ports 8090 / 9199, so they never collide with the admin ones)
firebase emulators:start --only firestore,auth --config firebase.shared.json --project demo-shared
# terminal 2 - prove isolation
cd mobile && npm run test:shared-rules
# terminal 3 - run the app as a fake account
cd mobile && EXPO_PUBLIC_USE_FIRESTORE_EMULATOR=true EXPO_PUBLIC_FIREBASE_API_KEY=fake \
  EXPO_PUBLIC_FIREBASE_PROJECT_ID=demo-shared EXPO_PUBLIC_FIREBASE_APP_ID=1:1:web:fake \
  EXPO_PUBLIC_DEV_TEST_EMAIL=alice@example.com npm run web:shared
```

`.claude/launch.json` has `shared-alice`, `shared-bob` and `shared-carol` previews (ports 8082-8084, separate
origins) for testing several accounts side by side.

## Known limits / follow-ups

- **Not in the shared edition**: travel, cards, payments, AI Quick Add / Ask / receipt scan, PIN lock,
  and recurring bills.
- **The owner can't leave** a group, and ownership can't be handed over.
- **Personal reads every group you are in** (entries + people, live). Fine for a handful of groups; very large
  or very old groups would want a stored summary.
- **Abuse / cost**: anyone with a Google account can create a group and name others in it. App Check is set up below (the owner
  presses Enforce in the console); the projects stay on the free Spark plan, so there is no bill, only daily limits.
- **Offline**: a new group or one-to-one tab shows as waiting to sync and cannot be opened until the server has it
  (the rules look the group up before anything inside it can be read).
- **Shared computers**: the browser's offline cache keeps a previous account's data on that device until site
  data is cleared (another account's screens don't show it, but it is on the disk).
- No payment methods: there is no way to add any, so the field is hidden and nothing is recorded.
- Person colours still special-case the names "Yash"/"Kruti" (cosmetic only).
