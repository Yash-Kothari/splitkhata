import test from 'node:test';
import assert from 'node:assert/strict';
import { columnAt, isSlide, partAt, ringFraction } from '../lib/chartTouch.js';

test('only a clearly sideways drag slides along a chart', () => {
  assert.equal(isSlide(3, 0), false, 'a tap that wobbles');
  assert.equal(isSlide(4, 40), false, 'scrolling the page');
  assert.equal(isSlide(8, 9), false);
  assert.equal(isSlide(20, 5), true);
  assert.equal(isSlide(-20, 5), true);
});

test('the finger picks the column under it, and the end one past an end', () => {
  assert.equal(columnAt(0, 10, 5), 0);
  assert.equal(columnAt(25, 10, 5), 2);
  assert.equal(columnAt(-30, 10, 5), 0);
  assert.equal(columnAt(900, 10, 5), 4);
  assert.equal(columnAt(5, 0, 5), 0);
});

test('a ring is read clockwise from the top', () => {
  assert.equal(ringFraction(0, -10), 0);
  assert.equal(ringFraction(10, 0), 0.25);
  assert.equal(ringFraction(0, 10), 0.5);
  assert.equal(ringFraction(-10, 0), 0.75);
});

test('the pointer picks the part it is on, and nothing where the bar is empty', () => {
  const shares = [50, 0, 25, 25];
  assert.equal(partAt(0, shares), 0);
  assert.equal(partAt(0.49, shares), 0);
  assert.equal(partAt(0.51, shares), 2, 'a part of nothing is never picked');
  assert.equal(partAt(1.4, shares), 3, 'past the end stays on the last part');
  assert.equal(partAt(-0.2, shares), 0);
  assert.equal(partAt(0.9, [30, 20], 100), -1, 'the unfilled end of a bar');
  assert.equal(partAt(0.5, []), -1);
  assert.equal(partAt(0.5, [0, 0]), -1);
});
