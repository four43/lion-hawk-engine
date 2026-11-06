// [W-2] The tile source: files (a folder, with a sync path for headless runs, or a URL), a game's generate() for depths
// finer than the bake, an LRU of decoded tiles, retries with backoff, and null for tiles outside the world.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTileSource } from '../../src/kits/terrain/tiles/source.js';
import { encodeTile } from '../../src/kits/terrain/tiles/format.js';
import { writeTileWorld, tileChannels, MANIFEST } from './fixtures/tileWorld.js';

const slope = (x, z) => 10 + 0.05 * x - 0.02 * z;
const world = (o = {}) => writeTileWorld({ height: slope, ...o });

test('a dir source loads tiles sync and async, caches them, and peek says what is in', async (t) => {
  const w = world(); t.after(w.cleanup);
  const src = createTileSource({ dir: w.dir, manifest: w.manifest });
  assert.equal(src.peek(2, 1, 1), undefined, 'not loaded yet');
  const a = src.loadSync(2, 1, 1);
  assert.deepEqual([a.d, a.i, a.j], [2, 1, 1]);
  assert.equal(src.peek(2, 1, 1), a);
  const b = await src.load(2, 2, 1);
  assert.equal(src.peek(2, 2, 1), b);
  assert.equal(await src.load(2, 1, 1), a, 'cached');
  assert.equal(src.stats.reads, 2);
});

test('tiles outside the world are null, and so is a missing file inside it (open sea, not an error)', async (t) => {
  const w = world({ skip: (d, i, j) => d === 2 && i === 3 && j === 3 }); t.after(w.cleanup); // depth 2: 16 tiles a side
  const src = createTileSource({ dir: w.dir, manifest: w.manifest });
  assert.equal(src.loadSync(2, -1, 0), null);
  assert.equal(src.loadSync(2, 16, 0), null);
  assert.equal(await src.load(2, 3, 3), null);
  assert.equal(src.peek(2, 3, 3), null);
});

test('a url source fetches tiles/{d}/{i}_{j}.bin; a 404 is open sea', async (t) => {
  const w = world(); t.after(w.cleanup);
  const asked = [];
  const fetch = async (u) => {
    asked.push(u);
    const m = /tiles\/(\d+)\/(\d+)_(\d+)\.bin$/.exec(u);
    if (m[2] === '3') return { ok: false, status: 404 };
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(readFileSync(join(w.dir, 'tiles', m[1], `${m[2]}_${m[3]}.bin`))).buffer };
  };
  const src = createTileSource({ url: 'https://example.test/w/abc', manifest: w.manifest, fetch });
  const a = await src.load(2, 1, 2);
  assert.deepEqual([a.i, a.j], [1, 2]);
  assert.equal(await src.load(2, 3, 0), null);
  assert.deepEqual(asked, ['https://example.test/w/abc/tiles/2/1_2.bin', 'https://example.test/w/abc/tiles/2/3_0.bin']);
  assert.equal(src.loadSync, undefined, 'a url source has no sync path');
});

test('failed fetches retry with backoff; after the last retry peek holds the error', async () => {
  let calls = 0;
  const flaky = async () => { calls++; throw new Error('network down'); };
  const src = createTileSource({ url: 'https://x.test', manifest: MANIFEST, fetch: flaky, retry: [1, 2, 3, 4] });
  await assert.rejects(src.load(2, 0, 0), /tile 2\/0\/0: network down \(after 5 tries\)/);
  assert.equal(calls, 5);
  assert.ok(src.peek(2, 0, 0) instanceof Error);
});

test('a fetch that fails then succeeds is retried into a tile', async (t) => {
  const w = world(); t.after(w.cleanup);
  let calls = 0;
  const fetch = async () => {
    if (++calls < 3) return { ok: false, status: 503 };
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(readFileSync(join(w.dir, 'tiles/2/0_0.bin'))).buffer };
  };
  const src = createTileSource({ url: 'https://x.test', manifest: w.manifest, fetch, retry: [1, 1, 1, 1] });
  assert.equal((await src.load(2, 0, 0)).i, 0);
  assert.equal(calls, 3);
});

test('depths past the bake come from generate(d, i, j, parent), sync when it is', async (t) => {
  const w = world(); t.after(w.cleanup);
  const seen = [];
  const generate = (d, i, j, parent) => { seen.push([d, i, j, parent && [parent.d, parent.i, parent.j]]); return encodeTile(tileChannels(w.manifest, d, i, j, { height: slope }), w.manifest); };
  const src = createTileSource({ dir: w.dir, manifest: w.manifest, generate });
  const fine = src.loadSync(4, 5, 6); // depth 4: parent (3, 2, 3), whose parent (2, 1, 1) is baked
  assert.deepEqual([fine.d, fine.i, fine.j], [4, 5, 6]);
  assert.deepEqual(seen, [[3, 2, 3, [2, 1, 1]], [4, 5, 6, [3, 2, 3]]]);
  assert.equal((await src.load(3, 0, 0)).d, 3);
  assert.throws(() => createTileSource({ dir: w.dir, manifest: w.manifest }).loadSync(3, 0, 0), /tile 3\/0\/0: depth 3 is past the bake .* and the source has no generate/);
});

test('the cache keeps the most recently used tiles', (t) => {
  const w = world(); t.after(w.cleanup);
  const src = createTileSource({ dir: w.dir, manifest: w.manifest, cache: 2 });
  src.loadSync(2, 0, 0); src.loadSync(2, 0, 1); src.peek(2, 0, 0); src.loadSync(2, 0, 2);
  assert.notEqual(src.peek(2, 0, 0), undefined);
  assert.equal(src.peek(2, 0, 1), undefined, 'least recently used went');
});

test('a manifest is checked up front', () => {
  assert.throws(() => createTileSource({ dir: '/x', manifest: { ...MANIFEST, cells: 12 } }), /cells must be a power of two/);
  assert.throws(() => createTileSource({ dir: '/x', manifest: { ...MANIFEST, half: 0 } }), /manifest half must be a positive number/);
  assert.throws(() => createTileSource({ manifest: MANIFEST }), /needs dir, url or generate/);
});
