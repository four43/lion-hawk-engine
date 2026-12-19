import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { dev } from '../tools/dev/index.js';
import { copyFixture } from './helpers/bakeGame.mjs';
import { build } from './fixtures/models/make.mjs';

const until = async (fn, ms = 10000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 50)); } throw new Error('timed out'); };
const sse = url => {
  const events = [];
  const req = http.get(url, res => res.on('data', c => { if (String(c).includes('data: reload')) events.push(Date.now()); }));
  return { events, close: () => req.destroy() };
};

test('3d: dev serves the live page, baked models as assets/models and no service worker; a model edit re-bakes and reloads', async t => {
  const game = copyFixture(), logs = [];
  const d = await dev({ game, port: 0, host: '127.0.0.1', log: m => logs.push(m) });
  t.after(() => d.close());
  const page = await until(async () => { const h = await (await fetch(d.url)).text(); return h.includes('globalThis.fixture') && h; });
  assert.match(page, /new EventSource\('\/lh-reload'\)/);
  assert.match(page, /__HOOK__/);
  const glb = Buffer.from(await (await fetch(`${d.url}assets/models/crate.glb`)).arrayBuffer());
  assert.ok(glb.equals(readFileSync(join(game, 'baked/models/crate.glb'))));
  assert.equal((await fetch(`${d.url}sw.js`)).status, 404);
  assert.equal((await fetch(`${d.url}manifest.webmanifest`)).status, 200);
  const s = sse(`${d.url}lh-reload`); t.after(() => s.close());
  await new Promise(r => setTimeout(r, 200));
  const bytes = await build('cart');
  writeFileSync(join(game, 'assets/models/crate.glb'), bytes);
  await until(() => s.events.length > 0);
  const phys = JSON.parse(readFileSync(join(game, 'baked/phys.json'), 'utf8'));
  assert.equal(phys.models.crate.source.sha256, createHash('sha256').update(bytes).digest('hex'));
  assert.deepEqual(phys.models.crate.parts, ['body', 'wheel', 'mast', 'lamp001', 'lamp001-2']);
  assert.ok(logs.some(l => /^baked crate:/.test(l)));
});
test('3d: a template edit rebuilds the page', async t => {
  const game = copyFixture(), d = await dev({ game, port: 0, host: '127.0.0.1', log: () => {} });
  t.after(() => d.close());
  await until(async () => (await (await fetch(d.url)).text()).includes('globalThis.fixture'));
  writeFileSync(join(game, 'template.html'), readFileSync(join(game, 'template.html'), 'utf8').replace('<title>fixture</title>', '<title>edited</title>'));
  await until(async () => (await (await fetch(d.url)).text()).includes('<title>edited</title>'));
});
test('3d: a malformed URL gets 400 and a directory request 404, and the server keeps serving', async t => {
  const game = copyFixture(), d = await dev({ game, port: 0, host: '127.0.0.1', log: () => {} });
  t.after(() => d.close());
  const get = path => new Promise((res, rej) => http.request({ host: '127.0.0.1', port: d.port, path }, r => { r.resume(); r.on('end', () => res(r.statusCode)); }).on('error', rej).end());
  assert.equal(await get('/%'), 400);
  assert.equal(await get('/assets/models/'), 404);
  assert.equal(await get('/'), 200);
});
test('3d: dev.proxy — a path dev does not serve goes to the proxy (method, query, status, headers); dev\'s own paths stay local', async t => {
  const target = http.createServer((req, res) => { res.writeHead(201, { 'content-type': 'text/plain', 'x-from': 'target' }).end(`proxied ${req.method} ${req.url}`); });
  await new Promise(r => target.listen(0, '127.0.0.1', r)); t.after(() => target.close());
  const game = copyFixture(), cfgFile = join(game, 'game.config.js');
  writeFileSync(cfgFile, readFileSync(cfgFile, 'utf8').replace('export default {', `export default {\n  dev: { proxy: 'http://127.0.0.1:${target.address().port}' },`));
  const d = await dev({ game, port: 0, host: '127.0.0.1', log: () => {} }); t.after(() => d.close());
  const r = await fetch(new URL('/w/abc/world.json?x=1', d.url));
  assert.equal(r.status, 201); assert.equal(r.headers.get('x-from'), 'target');
  assert.equal(await r.text(), 'proxied GET /w/abc/world.json?x=1');
  const posted = await fetch(new URL('/api', d.url), { method: 'POST', body: 'x' });
  assert.equal(await posted.text(), 'proxied POST /api');
  assert.equal((await fetch(new URL('manifest.webmanifest', d.url))).headers.get('x-from'), null, 'a PWA file is still dev\'s');
  assert.equal((await fetch(new URL('sw.js', d.url))).status, 404, 'no service worker in dev, proxy or not');
  const page = await until(async () => { const h = await (await fetch(d.url)).text(); return h.includes('globalThis.fixture') && h; });
  assert.ok(page, 'the page is still dev\'s own');
});
test('3d: dev.proxy only reaches its own origin: an absolute-form or //host request URL goes to the proxy\'s host, never elsewhere', async t => {
  const seen = [];
  const target = http.createServer((req, res) => { seen.push(req.url); res.writeHead(200).end('target'); });
  await new Promise(r => target.listen(0, '127.0.0.1', r)); t.after(() => target.close());
  const other = http.createServer((req, res) => res.writeHead(200).end('other'));
  await new Promise(r => other.listen(0, '127.0.0.1', r)); t.after(() => other.close());
  const game = copyFixture(), cfgFile = join(game, 'game.config.js');
  writeFileSync(cfgFile, readFileSync(cfgFile, 'utf8').replace('export default {', `export default {\n  dev: { proxy: 'http://127.0.0.1:${target.address().port}' },`));
  const d = await dev({ game, port: 0, host: '127.0.0.1', log: () => {} }); t.after(() => d.close());
  const raw = path => new Promise((res, rej) => http.request({ host: '127.0.0.1', port: d.port, path }, r => { let b = ''; r.on('data', c => { b += c; }); r.on('end', () => res({ status: r.statusCode, body: b })); }).on('error', rej).end());
  const o = other.address().port;
  for (const path of [`http://127.0.0.1:${o}/x?q=1`, `//127.0.0.1:${o}/x?q=1`]) {
    const r = await raw(path);
    assert.notEqual(r.body, 'other', `${path} must not reach another host`);
  }
  assert.ok(seen.every(u => u.startsWith('/') && !u.startsWith('//')), JSON.stringify(seen));
});
test('3d: dev.proxy — a client that goes away ends the upstream request too', async t => {
  let upstreamClosed = null; const closed = new Promise(r => { upstreamClosed = r; });
  const target = http.createServer((req, res) => { res.writeHead(200); res.write('slow'); req.socket.on('close', upstreamClosed); });   // never ends
  await new Promise(r => target.listen(0, '127.0.0.1', r)); t.after(() => { target.closeAllConnections(); target.close(); });
  const game = copyFixture(), cfgFile = join(game, 'game.config.js');
  writeFileSync(cfgFile, readFileSync(cfgFile, 'utf8').replace('export default {', `export default {\n  dev: { proxy: 'http://127.0.0.1:${target.address().port}' },`));
  const d = await dev({ game, port: 0, host: '127.0.0.1', log: () => {} }); t.after(() => d.close());
  const ac = new AbortController(), r = await fetch(new URL('/stream', d.url), { signal: ac.signal });
  assert.equal(r.status, 200);
  ac.abort();
  await Promise.race([closed, new Promise((_, rej) => setTimeout(() => rej(new Error('the upstream request stayed open')), 3000))]);
});

test('3d: dev.proxy down — 502 with the reason, and dev keeps serving', async t => {
  const game = copyFixture(), cfgFile = join(game, 'game.config.js');
  writeFileSync(cfgFile, readFileSync(cfgFile, 'utf8').replace('export default {', `export default {\n  dev: { proxy: 'http://127.0.0.1:9' },`));
  const d = await dev({ game, port: 0, host: '127.0.0.1', log: () => {} }); t.after(() => d.close());
  const r = await fetch(new URL('/world.json', d.url));
  assert.equal(r.status, 502); assert.match(await r.text(), /^dev proxy: /);
  assert.equal((await fetch(d.url)).status, 200);
});
test('config: dev.proxy must be an http(s) URL; unknown dev keys throw; absent is null', async () => {
  const { loadConfig } = await import('../tools/bake/config.js');
  const game = copyFixture(), cfgFile = join(game, 'game.config.js'), base = readFileSync(cfgFile, 'utf8');
  const withDev = s => writeFileSync(cfgFile, base.replace('export default {', `export default {\n  dev: ${s},`));
  withDev(`{ proxy: 'ftp://x' }`); await assert.rejects(loadConfig(game), /'dev\.proxy' must be an http\(s\) URL/);
  withDev(`{ prox: 'http://x' }`); await assert.rejects(loadConfig(game), /dev\.prox/);
  withDev(`{ proxy: 'http://127.0.0.1:8732/' }`); assert.equal((await loadConfig(game)).dev.proxy, 'http://127.0.0.1:8732');
  writeFileSync(cfgFile, base); assert.equal((await loadConfig(game)).dev.proxy, null);
});
