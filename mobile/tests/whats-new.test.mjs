import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RELEASE_NOTES, unseenNotes, shownNotes, seenVersionKey } from '../lib/whatsNew.js';
import { compareVersions } from '../lib/utils.js';

const notes = [
  { version: '3.51.0', points: ['b'] },
  { version: '3.50.0', points: ['a'] },
  { version: '3.60.0', points: ['not released yet'] },
];

test('only notes newer than the last version seen, and not newer than the one running, newest first', () => {
  assert.deepEqual(unseenNotes(notes, '3.49.0', '3.52.0').map((n) => n.version), ['3.51.0', '3.50.0']);
  assert.deepEqual(unseenNotes(notes, '3.50.0', '3.52.0').map((n) => n.version), ['3.51.0']);
  assert.deepEqual(unseenNotes(notes, '3.52.0', '3.52.0'), []);
  assert.deepEqual(shownNotes(notes, '3.50.5').map((n) => n.version), ['3.50.0']);
});

test('with no record of a version seen there is nothing to announce', () => {
  assert.deepEqual(unseenNotes(notes, null, '3.52.0'), []);
  assert.deepEqual(unseenNotes(notes, '', '3.52.0'), []);
});

test('the last version seen is remembered per account, whatever the case', () => {
  assert.equal(seenVersionKey('Alice@Example.com '), seenVersionKey('alice@example.com'));
  assert.notEqual(seenVersionKey('alice@example.com'), seenVersionKey('bob@example.com'));
});

test('every real release note is well formed and belongs to a version already reached', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  for (const note of RELEASE_NOTES) {
    assert.match(note.version, /^\d+\.\d+\.\d+$/);
    assert.ok(note.points.length && note.points.every((p) => p.trim()), `${note.version} needs points`);
    assert.equal(new Set(note.points).size, note.points.length, `${note.version} has a repeated point`);
    assert.ok(compareVersions(note.version, version) <= 0, `${note.version} is ahead of the app (bump first)`);
  }
  assert.equal(new Set(RELEASE_NOTES.map((n) => n.version)).size, RELEASE_NOTES.length, 'one entry per version');
});
