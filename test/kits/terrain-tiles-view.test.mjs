// [V-1]–[V-3]: the tiled terrain view's selection and streaming in Node (no WebGL: the atlases are CPU mirrors here).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MANIFEST, tileChannels } from './fixtures/tileWorld.js';
import { encodeTile, createTileSource } from '../../src/kits/terrain/tiles/index.js';
import { nodeGrid, selectNodes, depthSSE, thermalStep } from '../../src/kits/terrain/tiles/select.js';
import { createTiledTerrainView, SlotLRU, nodeGeometry } from '../../src/kits/terrain/tiles/view.js';

const M = { ...MANIFEST, depths: 5 };
const height = (x, z) => 20 + 6 * Math.sin(x * 0.021) * Math.cos(z * 0.017);
const water = (x, z) => (Math.hypot(x - 300, z + 300) < 120 ? 25 : NaN);
const gen = (m = M, counter = { n: 0 }) => (d, i, j) => { counter.n++; return encodeTile(tileChannels(m, d, i, j, { height, water, material: x => (x < 0 ? 0 : 1) }), m); };
const source = (o = {}) => createTileSource({ generate: gen(M, o.counter), manifest: M, cache: 512 });
const camera = (x, y, z, tx = x, tz = z - 1) => {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 1, 1e6);
  c.position.set(x, y, z); c.lookAt(tx, 0, tz); c.updateMatrixWorld(); c.updateProjectionMatrix();
  return c;
};
// frames until nothing is loading and the ready count has not moved for 5 frames
// a 160 × 90 viewport: coarse enough that the fixture's selection fits a small atlas
const small = { getSize: v => v.set(160, 90) };
const settle = async (v, cam, max = 600) => {
  let last = -1, still = 0;
  for (let k = 0; k < max && still < 5; k++) {
    v.update(cam, 1 / 60); await new Promise(r => setTimeout(r, 0));
    const s = v.stats(); still = s.loading === 0 && s.ready === last ? still + 1 : 0; last = s.ready;
  }
};

test('nodeGrid: every tile is 2 × 2 nodes of cells / 2, from (−half, −half)', () => {
  const g = nodeGrid(M);
  assert.equal(g.nodeCells, 8); assert.equal(g.spacing(2), 16); assert.equal(g.nodeSize(2), 128);
  assert.equal(g.nodesPerSide(0), 8); assert.equal(g.nodesPerSide(2), 32);
  assert.deepEqual(g.nodeOrigin(2, 3, 5), [-2048 + 3 * 128, -2048 + 5 * 128]);
  assert.ok(g.inWorld(2, 15, 15)); assert.ok(!g.inWorld(2, 16, 0)); assert.ok(!g.inWorld(2, -1, 0));
});

test('selection: refines toward the camera only through ready tiles, wants the next depth first, and the draw tiles the world', () => {
  const g = nodeGrid(M), ready = new Set();
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) ready.add(`0/${i}/${j}`); // 1,024 m root tiles: 4 × 4
  const sel = o => selectNodes({ grid: g, cam: { x: 10, y: 40, z: 10 }, vel: { x: 0, y: 0, z: 0 }, K: 600, dt: 1 / 60, sseBase: 3.5, thermal: 1, kMotion: 0.5,
    maxDepth: 4, ready: (d, i, j) => ready.has(`${d}/${i}/${j}`), bounds: () => [0, 40], visible: () => true, ...o });
  let s = sel();
  assert.equal(s.draw.length, 64); assert.ok(s.draw.every(n => n.d === 0));
  assert.equal(s.want[0].d, 0, 'the roots first');
  assert.deepEqual([s.want[16].d, s.want[16].i, s.want[16].j], [1, 4, 4], 'then the depth-1 tile under the camera');
  for (let n = 0; n < 6; n++) for (const w of sel().want) ready.add(`${w.d}/${w.i}/${w.j}`);
  s = sel();
  assert.ok(s.draw.some(n => n.d === 4), 'the camera reaches the finest depth');
  // the drawn nodes cover the world exactly once
  const area = s.draw.reduce((a, n) => a + g.nodeSize(n.d) ** 2, 0);
  assert.equal(area, (2 * M.half) ** 2);
  const near = s.draw.filter(n => n.d === 4).every(n => n.dist < s.draw.filter(m => m.d === 0).reduce((a, m) => Math.min(a, m.dist), Infinity));
  assert.ok(near, 'fine nodes are nearer than coarse ones');
  for (const n of s.draw) assert.ok(n.morph[0] < n.morph[1] && n.pmorph[0] < n.pmorph[1]);
});

test('selection: an invisible node is not drawn; moving across the view raises every depth\'s SSE', () => {
  const g = nodeGrid(M), base = { grid: g, cam: { x: 0, y: 40, z: 0 }, K: 600, dt: 1 / 60, sseBase: 3.5, thermal: 1, kMotion: 0.5, maxDepth: 4,
    ready: () => true, bounds: () => [0, 40] };
  const west = selectNodes({ ...base, vel: { x: 0, y: 0, z: 0 }, visible: b => b.x1 <= 0 });
  assert.ok(west.draw.every(n => g.nodeOrigin(n.d, n.ni, n.nj)[0] < 0));
  const o = { grid: g, K: 600, dt: 1 / 60, sseBase: 3.5, thermal: 1, kMotion: 0.5, maxDepth: 4, view: { x: 0, y: 0, z: -1 } };
  const still = depthSSE({ ...o, vel: { x: 0, y: 0, z: 0 } }), across = depthSSE({ ...o, vel: { x: 300, y: 0, z: 0 } }), along = depthSSE({ ...o, vel: { x: 0, y: 0, z: -300 } });
  assert.deepEqual(still, [3.5, 3.5, 3.5, 3.5, 3.5]); assert.deepEqual(along, still);
  for (let d = 0; d <= 4; d++) assert.ok(across[d] > still[d]);
  const sharp = selectNodes({ ...base, vel: { x: 0, y: 0, z: 0 }, visible: () => true }), blurred = selectNodes({ ...base, vel: { x: 3000, y: 0, z: 0 }, view: { x: 0, y: 0, z: -1 }, visible: () => true });
  assert.ok(blurred.draw.length < sharp.draw.length, 'fewer fine nodes while the ground streams past');
});

test('thermal: steady and vsync-jittered frame times leave it still; only a sustained slow rate coarsens it, slowly', () => {
  const run = (frames, ms) => { let t = 1, ema = 1000 / 60; const seen = []; for (let k = 0; k < frames; k++) { const f = ms(k); ({ thermal: t, ema } = thermalStep(t, f, 1000 / 60, ema, 1 / 60)); seen.push(t); } return seen; };
  const steady = run(600, () => 16.7);
  assert.ok(steady.every((t) => t === 1), 'a steady 60 fps holds');
  const vsync = run(600, (k) => (k % 3 === 0 ? 33.3 : 16.7));   // a frame in three missing vsync: the mean is 1.33 × target
  assert.ok(vsync.every((t) => t === 1), `a frame in three missing vsync does not pump it (${Math.max(...vsync)})`);
  const slow = run(1200, () => 33.3);
  assert.ok(slow.at(-1) > 1.4, `a sustained 30 fps coarsens it (${slow.at(-1)})`);
  let jumps = 0; for (let k = 1; k < slow.length; k++) if (Math.abs(slow[k] - slow[k - 1]) > 0.01) jumps++;
  assert.equal(jumps, 0, 'and never by more than 1 % in a frame');
});

test('SlotLRU: evicts the least recently used, never a slot pinned this frame', () => {
  const l = new SlotLRU(2), out = [];
  l.onEvict = k => out.push(k);
  l.pin(1); assert.equal(l.alloc('a'), 0); assert.equal(l.alloc('b'), 1);
  assert.equal(l.alloc('c'), -1, 'both pinned this frame');
  l.pin(2); l.touch('b', 2);
  assert.equal(l.alloc('c'), 0); assert.deepEqual(out, ['a']);
});

test('selection: hysteresis — a node refined last frame stays refined a little past its refine distance, and returns what it refined', () => {
  const g = nodeGrid(M), base = { grid: g, vel: { x: 0, y: 0, z: 0 }, K: 600, dt: 1 / 60, sseBase: 3.5, thermal: 1, kMotion: 0.5, maxDepth: 4,
    ready: () => true, bounds: () => [0, 0], visible: () => true };
  const keys = (s) => new Set(s.draw.map((n) => `${n.d}/${n.ni}/${n.nj}`)), target = '0/4/4';   // the root node at (0, 0)–(512, 512) m of ±2,048 m
  // rise above it until it stops refining: the first height it is drawn whole
  let y = 10, below = null;
  for (; y < 40000; y *= 1.01) { const s = selectNodes({ ...base, cam: { x: 256, y, z: 256 } }); if (keys(s).has(target)) break; below = s; }   // ≈ 11 km here
  assert.ok(below && y < 40000, 'found where the root stops refining');
  assert.ok(below.refined.has(target), 'the selection reports the nodes it refined');
  const stay = selectNodes({ ...base, cam: { x: 256, y, z: 256 }, refined: below.refined });
  assert.ok(!keys(stay).has(target), 'refined last frame: still refined just past its distance');
  assert.ok(keys(selectNodes({ ...base, cam: { x: 256, y, z: 256 } })).has(target), 'not refined last frame: whole at that distance');
  assert.ok(keys(selectNodes({ ...base, cam: { x: 256, y: y * 1.3, z: 256 }, refined: below.refined })).has(target), 'well past the band it coarsens all the same');
});

test('SlotLRU: reports how recently the slot it took was used', () => {
  const l = new SlotLRU(2);
  l.pin(1); l.alloc('a'); assert.equal(l.lastAge, Infinity, 'an empty slot'); l.alloc('b');
  l.pin(4); l.alloc('c'); assert.equal(l.lastAge, 3, 'a, used three frames ago');
});

test('node geometry: a grid of (cells / 2 + 1)² vertices plus its skirt ring; the water draws the grid alone', () => {
  const g = nodeGeometry(8);
  assert.equal(g.position.count, 81 + 36);
  assert.equal(g.surface, 8 * 8 * 6);
  const p = g.position.array;
  for (let v = 81; v < 117; v++) assert.equal(p[v * 3 + 1], 1, 'skirt vertices carry skirt = 1');
});

test('view: streams the root first, then finer tiles round the camera; sampling matches the tiles; nothing past the world is asked for', async () => {
  const counter = { n: 0 }, src = source({ counter }), v = createTiledTerrainView({ source: src, layers: 128, renderer: small });
  const cam = camera(300, 80, -100, 300, -300);
  v.update(cam, 1 / 60);
  assert.equal(v.stats().nodes, 0, 'nothing drawn before the root arrives');
  await settle(v, cam);
  const s = v.stats();
  assert.equal(s.error, 0, s.lastError);
  assert.ok(s.readyPerDepth[0] === 16 && s.readyPerDepth[4] > 0, JSON.stringify(s.readyPerDepth));
  assert.ok(s.drawn[4] > 0, `drawn ${s.drawn}`);
  for (const [x, z] of [[300, -100], [310.3, -250.7], [-1500, 1700]]) {
    const r = v.sample(x, z);
    assert.ok(Math.abs(r.h - height(x, z)) < 0.05 * 2 ** (4 - r.d), `${x}, ${z}: ${r.h} vs ${height(x, z)} at depth ${r.d}`);
  }
  assert.equal(v.sample(300, -300).w, 25, 'the lake');
  assert.equal(v.sample(-300, 300).w, null);
  assert.equal(v.sample(-40, 0).material, 'grass'); assert.equal(v.sample(40, 0).material, 'gravel');
  // instances: one per drawn node, camera-relative
  const g = v.group.children[0].geometry;
  assert.equal(g.instanceCount, s.nodes);
  assert.equal(v.group.children[0].position.x, 300);
  v.dispose();
});

test('view: a full atlas evicts tiles nobody draws, keeps drawing, and a failing tile is retried, not fatal', async () => {
  let fail = true;
  const g = gen();
  const src = createTileSource({ manifest: M, retry: [], generate: (d, i, j) => { if (d === 3 && fail) throw new Error('boom'); return g(d, i, j); } });
  const v = createTiledTerrainView({ source: src, layers: 64, inFlight: 12, renderer: small, retryMs: 0 });
  await settle(v, camera(0, 60, 0, 0, -200));
  let s = v.stats();
  assert.ok(s.error > 0 && /boom/.test(s.lastError));
  assert.ok(s.nodes > 0, 'coarser depths keep drawing');
  fail = false;
  await settle(v, camera(-1500, 60, 1500, -1500, 1300), 60);
  s = v.stats();
  assert.ok(s.slots <= 64 && s.ready <= 64);
  assert.ok(s.drawn[4] > 0, `the new place reaches the finest depth: ${JSON.stringify(s)}`);
  v.dispose();
});

test('view: refuses a missing source and a grid too coarse for nodes', () => {
  assert.throws(() => createTiledTerrainView({ manifest: M }), /tile source/);
  assert.throws(() => createTiledTerrainView({ source: createTileSource({ manifest: { ...M, cells: 4 }, generate: () => null }) }), /cells must be at least 8/);
});

test('setSource: a new world over the same grid streams in, the old tiles drawing until each is replaced in its slot', async () => {
  const v = createTiledTerrainView({ source: source(), layers: 128, renderer: small }), cam = camera(300, 80, -100, 300, -300);
  await settle(v, cam);
  const before = v.stats(), h0 = v.sample(300, -100).h;
  const raised = createTileSource({ manifest: M, cache: 512, generate: (d, i, j) => encodeTile(tileChannels(M, d, i, j, { height: (x, z) => height(x, z) - 30 }), M) });
  v.setSource(raised);
  v.update(cam, 1 / 60);
  const mid = v.stats();
  assert.equal(mid.nodes, before.nodes, 'nothing stops drawing while the new tiles load');
  assert.ok(mid.stale > 0);
  await settle(v, cam);
  const after = v.stats();
  assert.equal(after.error, 0, after.lastError);
  assert.ok(Math.abs(v.sample(300, -100).h - (h0 - 30)) < 0.05, 'the drawn ground is the new world');
  assert.ok(after.refreshes >= before.readyPerDepth.reduce((a, b) => a + b, 0) / 4, `refreshed ${after.refreshes}`);
  assert.ok(after.drawn[4] > 0 && after.stale === 0, JSON.stringify(after));
  assert.throws(() => v.setSource(createTileSource({ manifest: { ...M, half: 1024 }, generate: () => null })), /same grid/);
  v.dispose();
});


// [V-7]: the read-only atlas handle and sample's shore channels
const genShore = (m = M) => (d, i, j) => encodeTile(tileChannels(m, d, i, j, { height, water, material: x => (x < 0 ? 0 : 1),
  coast: (x, z) => 300 - Math.hypot(x, z), phase: (x, z) => (x + z) * 0.001, slope: () => 40 }), m);

test('atlas handle: textures, layerOf, drawn and onTile over the fixture world (V-7)', async () => {
  const src = createTileSource({ generate: genShore(), manifest: M, cache: 512 });
  const v = createTiledTerrainView({ source: src, manifest: M, renderer: small, layers: 128, shore: true });
  const seen = [];
  const off = v.atlas.onTile((t, d, i, j) => seen.push(`${d}/${i}_${j}`));
  await settle(v, camera(0, 400, 0));
  for (const k of ['height', 'water', 'splat', 'coast', 'phase', 'slope']) assert.ok(v.atlas.textures[k]?.isDataArrayTexture, k);
  const drawn = v.atlas.drawn();
  assert.ok(drawn.length > 0);
  for (const n of drawn) assert.equal(v.atlas.layerOf(n.d, n.i, n.j), n.layer);
  assert.equal(v.atlas.layerOf(0, 9999, 9999), -1);
  assert.ok(seen.length > 0, 'onTile saw the tiles as they landed');
  off(); const before = seen.length; v.update(camera(5000, 400, 0), 1 / 60); await settle(v, camera(5000, 400, 0));
  assert.equal(seen.length, before, 'unsubscribed');
  assert.equal(v.atlas.grid.cells, M.cells);
});

test('sample returns coast, phase and slope from the finest resident tile (V-7)', async () => {
  const v = createTiledTerrainView({ source: createTileSource({ generate: genShore(), manifest: M, cache: 512 }), manifest: M, renderer: small, layers: 128, shore: true });
  await settle(v, camera(0, 400, 0));
  const s = v.sample(0, 0);
  assert.ok(Math.abs(s.coast - 300) < 2); assert.ok(Math.abs(s.phase) < 0.01); assert.equal(s.slope, 40);
});

test('the phase texture holds -1e30 where a tile has no phase (GLSL isnan is unreliable); sample still answers NaN (V-7)', async () => {
  const gen = (d, i, j) => encodeTile(tileChannels(M, d, i, j, { height, water, material: x => (x < 0 ? 0 : 1),
    coast: () => 0, phase: (x) => (x < 0 ? NaN : 0.5), slope: () => 0 }), M);
  const v = createTiledTerrainView({ source: createTileSource({ generate: gen, manifest: M, cache: 512 }), manifest: M, renderer: small, layers: 128, shore: true });
  await settle(v, camera(0, 400, 0));
  const data = v.atlas.textures.phase.image.data;
  let nan = 0, none = 0;
  for (const n of v.atlas.drawn()) {
    const o = n.layer * data.length / 128;
    for (let k = 0; k < data.length / 128; k++) { const p = data[o + k]; if (p !== p) nan++; else if (p === Math.fround(-1e30)) none++; }
  }
  assert.equal(nan, 0, 'no NaN reaches the GPU');
  assert.ok(none > 0, 'the tiles without phase hold -1e30');
  assert.ok(Number.isNaN(v.sample(-500, 0).phase), 'sample: NaN for none');
  assert.equal(v.sample(500, 0).phase, 0.5);
});

test('without shore: true the view keeps no coast, phase or slope (the memory is the game\'s to ask for) (V-7)', async () => {
  const v = createTiledTerrainView({ source: createTileSource({ generate: genShore(), manifest: M, cache: 512 }), manifest: M, renderer: small, layers: 128 });
  await settle(v, camera(0, 400, 0));
  assert.deepEqual(Object.keys(v.atlas.textures).sort(), ['height', 'splat', 'water']);
  const s = v.sample(0, 0);
  assert.ok(s && !('coast' in s) && !('phase' in s) && !('slope' in s), JSON.stringify(s));
});

test('onTile added late sees only later tiles (Review Focus 5)', async () => {
  const v = createTiledTerrainView({ source: createTileSource({ generate: genShore(), manifest: M, cache: 512 }), manifest: M, renderer: small, layers: 128, shore: true });
  await settle(v, camera(0, 400, 0));
  const seen = []; v.atlas.onTile((t, d, i, j) => seen.push(d));
  v.update(camera(0, 400, 0), 1 / 60);
  assert.equal(seen.length, 0, 'nothing new landed');
});

test('painting: a kinds table naming a layer the library lacks throws at create (V-8, Review Focus 4)', () => {
  assert.throws(() => createTiledTerrainView({ source: source(), manifest: M, renderer: small, painting: { kinds: { 3: 'rock' } } }),
    /terrain view: painting.kinds names layer 3/);
});
