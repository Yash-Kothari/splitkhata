import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../public/${path}`, import.meta.url));

test('the iPhone Home Screen icon is a square with nothing see-through', () => {
  assert.match(String(read('index.html')), /<link rel="apple-touch-icon" href="apple-touch-icon\.png" \/>/);
  const png = read('apple-touch-icon.png');
  assert.equal(png.readUInt32BE(16), 180, 'width');
  assert.equal(png.readUInt32BE(20), 180, 'height');
  // PNG colour type 2 is plain RGB; 4 and 6 carry transparency, as does a tRNS block.
  assert.equal(png[25], 2);
  assert.ok(!png.includes('tRNS'));
});
