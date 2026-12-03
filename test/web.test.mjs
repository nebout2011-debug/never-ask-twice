import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createServer } from '../scripts/serve.mjs';
import { demoChecks } from '../scripts/prove.mjs';
import { runStory } from '../src/story.mjs';

const tickets = JSON.parse(readFileSync(new URL('../data/tickets.json', import.meta.url), 'utf8')).tickets;
let srv, port;
before(async () => { srv = createServer(); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); port = srv.address().port; });
after(() => srv.close());
const get = (path, method = 'GET') => new Promise((res, rej) => http.request({ host: '127.0.0.1', port, path, method }, (r) => { let b = ''; r.on('data', (c) => (b += c)); r.on('end', () => res({ status: r.statusCode, type: r.headers['content-type'], body: b })); }).on('error', rej).end());

test('serves page, modules and tickets with right types', async () => {
  for (const [p, t] of [['/', 'text/html'], ['/web/app.js', 'text/javascript'], ['/src/story.mjs', 'text/javascript'], ['/web/style.css', 'text/css'], ['/data/tickets.json', 'application/json']]) {
    const r = await get(p); assert.equal(r.status, 200, p); assert.ok(r.type.startsWith(t), p);
  }
});
test('refuses everything outside the allow-list, including encoded traversal', async () => {
  for (const p of ['/package.json', '/data/policies.md', '/docs/meko-proof.md', '/web/..%2fpackage.json', '/src/..%2fdata%2fpolicies.md', '/web/..%5cpackage.json', '/web/%2e%2e/package.json', '/web/nope.js', '/web/%00.js']) assert.equal((await get(p)).status, 404, p);
  assert.equal((await get('/', 'POST')).status, 405);
});
test('demo checks all pass', async () => { const c = await demoChecks(tickets); assert.ok(c.every((x) => x.ok), JSON.stringify(c.filter((x) => !x.ok))); assert.equal(c.length, 10); });
test('story is deterministic across runs', async () => { assert.deepEqual(await runStory(tickets), await runStory(tickets)); });
