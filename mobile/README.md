# Splitkhata (the app)

The whole product: an Expo / React Native app built for the web (`react-native-web`) and published to GitHub Pages. There is
no separate web codebase and no native iPhone or Android app; on a phone, use the website added to the Home Screen.

## Structure

- `lib/utils.js` - the entire reward/budget/split calculation engine, with no React or DOM dependencies.
  `tests/utils.test.mjs` is its test suite; run with `npm test`.
- `lib/firebase.js` - the Firestore and Auth layer.
- `app/` - Expo Router screens and layouts. `components/` - shared UI.

## Running it

```bash
cd mobile
npm install
npm run web
```

Local testing against the emulators is described in `docs/PROJECT_RULES.md`.

## Putting it on an iPhone

Open https://yash-kothari.github.io/splitkhata/ or https://splitkhata-home.web.app/ (the same app and data) in Safari,
tap Share, then **Add to Home Screen**.

## Google sign-in

Sign-in is limited to the approved accounts in `firestore.rules`. For the Home Screen app, copy `.env.example` to
`mobile/.env` and set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the **Web client** in Google Cloud Console (APIs & Services ->
Credentials, project `splitkhata-96cbd`), and on that client add `https://yash-kothari.github.io/splitkhata/` and
`https://splitkhata-home.web.app/` (with the trailing slash) under **Authorized redirect URIs**. The second address also
belongs in Authentication -> Settings -> Authorized domains. Without it Google answers `redirect_uri_mismatch`. See
`lib/googleRedirect.js`.
