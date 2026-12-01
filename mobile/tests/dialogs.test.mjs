import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmAsync, registerConfirmHost } from '../lib/dialogs.js';

test('confirmAsync asks the mounted host, with a label and a destructive default', async () => {
  const asked = [];
  const stop = registerConfirmHost((q) => {
    asked.push(q);
    return Promise.resolve(q.confirmLabel === 'Remove');
  });
  assert.equal(await confirmAsync({ title: 'Delete it?', confirmLabel: 'Remove' }), true);
  assert.equal(await confirmAsync({ title: 'Go on?', message: 'Sure?', destructive: false }), false);
  assert.deepEqual(asked[0], { title: 'Delete it?', message: undefined, confirmLabel: 'Remove', destructive: true });
  assert.deepEqual(asked[1], { title: 'Go on?', message: 'Sure?', confirmLabel: 'Confirm', destructive: false });
  stop();
});

test('confirmAsync falls back to the browser box when no host is mounted, and a gone host is forgotten', async () => {
  const boxes = [];
  globalThis.window = { confirm: (text) => (boxes.push(text), true) };
  try {
    const stop = registerConfirmHost(() => Promise.resolve(false));
    stop();
    assert.equal(await confirmAsync({ title: 'Delete?', message: 'For good.' }), true);
    assert.deepEqual(boxes, ['Delete?\n\nFor good.']);
  } finally {
    delete globalThis.window;
  }
});
