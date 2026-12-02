import test from 'node:test';
import assert from 'node:assert/strict';
import { tipSteps, tipsHiddenKey, onShowTips, showTips } from '../lib/tips.js';

test('the tour has the Home Screen step first only where it applies', () => {
  const plain = tipSteps();
  const phone = tipSteps({ installable: true });
  assert.equal(phone.length, plain.length + 1);
  assert.match(phone[0].title, /Home Screen/);
  assert.ok(!plain.some((s) => /Home Screen/.test(s.title)));
  for (const s of phone) {
    assert.ok(s.emoji && s.title && s.points.length, 'every step has an emoji, a title and points');
    assert.equal(new Set(s.points).size, s.points.length, 'points are unique (they are list keys)');
  }
  assert.equal(new Set(phone.map((s) => s.title)).size, phone.length, 'step titles are unique (they are list keys)');
});

test('"don\'t show again" is remembered per account, whatever the case', () => {
  assert.equal(tipsHiddenKey('Alice@Example.com '), tipsHiddenKey('alice@example.com'));
  assert.notEqual(tipsHiddenKey('alice@example.com'), tipsHiddenKey('bob@example.com'));
});

test('showTips tells every open card, and a stopped listener hears nothing', () => {
  let heard = 0;
  const stop = onShowTips(() => {
    heard += 1;
  });
  showTips();
  stop();
  showTips();
  assert.equal(heard, 1);
});
