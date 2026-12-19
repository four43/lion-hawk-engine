// [V-1]–[V-3] in real WebGL2 (SwiftShader): the tiled terrain view's shaders compile, a view across several depths has
// no holes (the morph and skirts close every seam), and water draws where the tiles say.
import test, { before, after } from 'node:test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { launch } from 'lion-hawk/playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'test-results');
const PAGE = '<!doctype html><meta charset=utf-8><body><script src="tiled.bundle.js"></script>';
let server, chrome, page, skip = false;

before(async () => {
  try { chrome = await launch(); }
  catch (e) { if (/no chromium found/.test(e.message)) { skip = e.message; return; } throw e; }
  fs.mkdirSync(out, { recursive: true });
  await build({ entryPoints: [path.join(root, 'test/kits/terrain-tiles-view-e2e.page.js')], bundle: true, format: 'iife', outfile: path.join(out, 'tiled.bundle.js'), logLevel: 'silent' });
  server = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname;
    if (p === '/') res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
    else if (p === '/tiled.bundle.js') res.writeHead(200, { 'content-type': 'text/javascript' }).end(fs.readFileSync(path.join(out, 'tiled.bundle.js')));
    else res.writeHead(404).end();
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  page = await chrome.browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => typeof window.lhTiled === 'function');
});
after(async () => { await chrome?.close(); await new Promise(r => (server ? server.close(r) : r())); });

test('looking down across several depths: the shaders compile and every pixel is ground or water, no holes', async t => {
  if (skip) return t.skip(skip);
  const r = await page.evaluate(() => window.lhTiled({ pos: [100, 350, 400], look: [100, 0, 100] }));
  assert.deepEqual(r.errors, []);
  assert.ok(r.drawn.filter(n => n > 0).length >= 3, `drawn per depth ${r.drawn}`);
  assert.equal(r.holes, 0, JSON.stringify(r.stats));
  assert.ok(r.blue > 50, `the lake shows (${r.blue} blue pixels)`);
});

test('a low oblique view: the near ground reaches the finest depth with no holes below the horizon', async t => {
  if (skip) return t.skip(skip);
  const r = await page.evaluate(() => window.lhTiled({ pos: [-300, 120, 300], look: [-300, 0, 0] }));
  assert.deepEqual(r.errors, []);
  assert.ok(r.drawn[5] > 0, `drawn per depth ${r.drawn}`);
  assert.ok(r.holes > 0, 'the sky is clear colour (the test can see holes)');
  assert.equal(r.holesLow, 0, JSON.stringify(r.stats)); // the lower 40 % of the image is all ground
});

test('setOverlay: a world-space colour texture replaces the splat shading', async t => {
  if (skip) return t.skip(skip);
  const plain = await page.evaluate(() => window.lhTiled({ pos: [100, 350, 400], look: [100, 0, 100] }));
  const r = await page.evaluate(() => window.lhTiled({ pos: [100, 350, 400], look: [100, 0, 100], overlay: true }));
  assert.deepEqual(r.errors, []);
  assert.equal(plain.red, 0);
  assert.ok(r.red > 128 * 128 * 0.5, `red ground pixels: ${r.red}`);
});

test('painting: the painted ground compiles and draws differently from the plain splat (V-8)', async t => {
  if (skip) return t.skip(skip);
  const plain = await page.evaluate(() => window.lhTiled({ pos: [-300, 120, 300], look: [-300, 0, 0] }));
  const r = await page.evaluate(() => window.lhTiled({ pos: [-300, 120, 300], look: [-300, 0, 0], painting: true }));
  assert.deepEqual(r.errors, []);
  assert.equal(r.holesLow, 0, JSON.stringify(r.stats));
  assert.notEqual(r.sum, plain.sum, 'the painting changes the pixels');
});
