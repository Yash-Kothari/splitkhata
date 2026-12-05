import { compareVersions } from './utils.js';

// The shared app's "What's new" card. Add an entry here with a release that changes something people can SEE, and only
// then: fixes and behind-the-scenes releases stay silent. `version` is the release that brings it; `points` are short,
// plain lines. Newest first.
//
//   { version: '3.51.0', points: ['Groups can now be archived.'] },
/** @type {{ version: string, points: string[] }[]} */
export const RELEASE_NOTES = [
  {
    version: '3.61.0',
    points: [
      'The app now fetches only what has changed, so opening it uses less data.',
      'If something looks missing or out of date, use Settings > Data & Backup > Reload All Data.',
    ],
  },
  { version: '3.57.0', points: ['Point at a chart, or slide your finger along it, to see the figures for any month or category.'] },
];

// The notes someone has not seen: newer than the version they last saw and not newer than the one running. With no record
// (a new person, a new phone, cleared browser data) there is nothing: everything is new to them, and old notes should not
// pile up.
export function unseenNotes(notes, seenVersion, currentVersion) {
  if (!seenVersion) return [];
  return shownNotes(notes, currentVersion).filter((n) => compareVersions(n.version, seenVersion) > 0);
}

// Every note that applies to the running version, newest first (Settings > Account > What's new).
export function shownNotes(notes, currentVersion) {
  return notes.filter((n) => compareVersions(n.version, currentVersion) <= 0).sort((a, b) => compareVersions(b.version, a.version));
}

// The last version this account saw here, in the browser's own storage (nothing is saved on the server).
export const seenVersionKey = (email) => `splitkhata_seen_version_${String(email || '').trim().toLowerCase()}`;

// Settings asks the card to open again.
const openers = new Set();
export function onShowWhatsNew(fn) {
  openers.add(fn);
  return () => openers.delete(fn);
}
export function showWhatsNew() {
  openers.forEach((fn) => fn());
}
