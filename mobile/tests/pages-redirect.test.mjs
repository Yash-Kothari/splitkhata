import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Runs the real script GitHub Pages serves, against made-up old addresses.
const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'pages-redirect', 'index.html'), 'utf8');
const script = html.match(/<script id="redirect">([\s\S]*?)<\/script>/)[1];

function follow(pathname, search = '') {
  let target;
  new Function('location', script)({ pathname, search, replace: (url) => (target = url) });
  return target;
}

test('the old GitHub Pages address forwards to the new one', () => {
  const home = 'https://splitkhata-home.web.app';
  for (const front of ['/splitkhata', '/splitkhata/', '/splitkhata/index.html']) {
    assert.equal(follow(front), `${home}/household`, front);
  }
  assert.equal(follow('/splitkhata/travel'), `${home}/travel`);
  assert.equal(follow('/splitkhata/cards', '?x=1'), `${home}/cards?x=1`);
});
