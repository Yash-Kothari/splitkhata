import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topBlurGap, TOP_BLUR_GAP, isInstalledApp } from '../lib/homeScreen.js';

test('only the iPhone Home Screen app leaves the blurred strip at the top empty', () => {
  assert.equal(topBlurGap({ navigator: { standalone: true } }), TOP_BLUR_GAP);
  for (const win of [{ navigator: { standalone: false } }, { navigator: {} }, {}, undefined]) assert.equal(topBlurGap(win), 0);
});

test('isInstalledApp is true for an iPhone Home Screen app or a standalone display mode, false in a browser tab', () => {
  const standalone = (matches) => ({ navigator: {}, matchMedia: () => ({ matches }) });
  assert.equal(isInstalledApp({ navigator: { standalone: true } }), true);
  assert.equal(isInstalledApp(standalone(true)), true);
  for (const win of [standalone(false), { navigator: {} }, {}, undefined]) assert.equal(isInstalledApp(win), false);
});
