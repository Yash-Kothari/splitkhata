import test from 'node:test';
import assert from 'node:assert/strict';
import { otherFundsLabel } from '../lib/portfolio.js';

test('funds outside Zerodha are called by where one person keeps them, else "Other Funds"', () => {
  assert.equal(otherFundsLabel(['Yash']), 'Paytm Money');
  assert.equal(otherFundsLabel(['Yash', 'Yash']), 'Paytm Money');
  assert.equal(otherFundsLabel(['Kruti']), 'Other Funds');
  assert.equal(otherFundsLabel(['Yash', 'Kruti']), 'Other Funds');
  assert.equal(otherFundsLabel([]), 'Other Funds');
});
