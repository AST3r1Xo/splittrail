import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server.js';

test('server delivers the complete local shell and excludes private files', async t => {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const [path, type] of [['/', 'text/html'], ['/app.js', 'text/javascript'], ['/domain.js', 'text/javascript'], ['/storage.js', 'text/javascript'], ['/sw.js', 'text/javascript'], ['/styles.css', 'text/css'], ['/icon.svg', 'image/svg+xml']]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('content-type').startsWith(type));
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.ok((await response.text()).length > 0);
  }
  for (const path of ['/.git/config', '/.env', '/package.json', '/server.js', '/%2e%2e/server.js', '/missing']) {
    assert.equal((await fetch(base + path)).status, 404);
  }
  assert.equal((await fetch(base, { method: 'POST' })).status, 404);
  assert.equal((await (await fetch(base, { method: 'HEAD' })).text()).length, 0);
});
