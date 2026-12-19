// [W-4]–[W-9], [R-9]: createTiledTerrain on a small v5 world (16 m cells, 256 m tiles, 16 × 16 at physics depth 2;
// tile (i, j) covers x from −2048 + 256 i).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { headless } from '../../testing/index.js';
import { kitGame } from './fixtures/kitGame.js';
import { writeTileWorld } from './fixtures/tileWorld.js';
import { createTiledTerrain } from '../../src/kits/terrain/sim.js';
import { createTileSource } from '../../src/kits/terrain/tiles/source.js';
import { scanSource } from '../../testing/purity.js';

const bumpy = (x, z) => 20 + 6 * Math.sin(x * 0.021) * Math.cos(z * 0.017) + 0.01 * x;
const lake = (x, z) => (Math.hypot(x - 300, z + 300) < 120 ? 25 : NaN);
const mat = (x) => (x < 0 ? 0 : 1); // grass west, gravel east
const W = writeTileWorld({ height: bumpy, water: lake, material: mat });
test.after(W.cleanup);

const game = (o = {}) => kitGame({ hz: 120, ...o });
const make = (h, o = {}) => createTiledTerrain(h.world, { source: createTileSource({ dir: W.dir, manifest: W.manifest }), depth: 2, material: 'gravel', ...o });
const ball = (w, x, z, y, o = {}) => w.spawn({ body: { type: 'dynamic', ...o.body }, colliders: [{ shape: 'sphere', r: 0.5, material: 'steel' }], at: [x, y, z], groups: { member: ['prop'] } });
const down = (w, x, z) => w.rapier.castRayAndGetNormal(new w.R.Ray({ x, y: 200, z }, { x: 0, y: -1, z: 0 }), 400, true);

test('sampling matches Rapier ray casts on both sides of the seams round a body at a tile corner', () => {
  const h = headless(game()), t = make(h);
  ball(h.world, 0.5, 0.5, 60); // tile corner at (0, 0): all four tiles are must tiles
  h.step(1);
  assert.equal(t.stats.colliders, 4);
  let worst = 0, worstN = 0, used = 0;
  const n = { x: 0, y: 0, z: 0 };
  for (let k = 0; k < 400; k++) {
    const x = -60 + ((k * 37) % 120) + 0.3, z = -60 + ((k * 53) % 120) + 0.7;
    if (Math.hypot(x - 0.5, z - 0.5) < 2) continue; // the ball
    const hit = down(h.world, x, z);
    worst = Math.max(worst, Math.abs(200 - hit.timeOfImpact - t.heightAt(x, z)));
    const u = (((x % 16) + 16) % 16) / 16, v = (((z % 16) + 16) % 16) / 16;
    if (u > 0.02 && u < 0.98 && v > 0.02 && v < 0.98 && Math.abs(u + v - 1) > 0.02) {
      t.normalAt(x, z, n); used++;
      worstN = Math.max(worstN, Math.abs(hit.normal.x - n.x), Math.abs(hit.normal.y - n.y), Math.abs(hit.normal.z - n.z));
    }
  }
  assert.ok(worst < 2e-3, `worst height error ${worst}`);
  assert.ok(used > 200 && worstN < 1e-3, `worst normal error ${worstN} over ${used}`);
});

test('a ball driven across tiles never falls through; one ground entity, colliders follow it', () => {
  const h = headless(game()), w = h.world, t = make(h);
  const b = ball(w, -200, -100, bumpy(-200, -100) + 1);
  const ents = w.stats.entities;
  let lowest = Infinity;
  for (let k = 0; k < 120 * 40; k++) { // driven at 30 m/s along x for 40 s: some 1.2 km, past its 5 × 5
    b.body.setLinvel({ x: 30, y: b.body.linvel().y, z: 9 }, true);
    h.step(1);
    const p = b.xf.p, g = t.heightAt(p.x, p.z);
    if (g !== null) lowest = Math.min(lowest, p.y - 0.5 - g);
    if (Math.abs(p.x) > 1900 || Math.abs(p.z) > 1900) break;
  }
  assert.ok(lowest > -0.05, `the ball sank ${lowest} m under the ground`);
  assert.ok(b.xf.p.x > 900, `it only went to ${b.xf.p.x}, ${b.xf.p.z}`);
  assert.equal(w.stats.entities, ents, 'tiles spend no entities');
  assert.ok(t.stats.removes > 0, 'tiles left behind are removed');
  assert.ok(t.stats.colliders < t.stats.adds, `${t.stats.colliders} colliders now, ${t.stats.adds} added in all`);
});

test('materialAt, blendAt and waterAt read the tile; outside the world height is null and water the sea level', () => {
  const h = headless(game()), t = make(h);
  ball(h.world, 300, -300, 40); h.step(1);
  assert.equal(t.materialAt(300, -300), 'gravel');
  assert.equal(t.waterAt(300, -300), 25);
  assert.equal(t.waterAt(310, -150), null, 'dry outside the lake');
  const o = t.blendAt(300, -300, {}); assert.deepEqual(o, { a: 'gravel', b: 'gravel', w: 0 });
  assert.equal(t.heightAt(5000, 0), null);
  assert.equal(t.waterAt(5000, 0), 0);
  assert.equal(t.heightAt(-300, 300), null, 'not loaded: unknown, not zero');
});

// an async source over the same folder whose loads land after a delay from `delays`
const slowSource = (delays) => {
  const inner = createTileSource({ dir: W.dir, manifest: W.manifest });
  let n = 0;
  return { manifest: W.manifest, peek: (...a) => inner.peek(...a), load: (...a) => new Promise(r => setTimeout(r, delays[n++ % delays.length])).then(() => inner.load(...a)) };
};
const drive = async (h, steps) => { for (let k = 0; k < steps; k++) { while (h.engine.gated.length) await h.engine.untilOpen(); h.step(1); } };
const scenario = async (source) => {
  const h = headless(game()), w = h.world;
  createTiledTerrain(w, { source, depth: 2, material: 'gravel' });
  const b = ball(w, -240, -10, bumpy(-240, -10) + 0.6); b.body.setLinvel({ x: 30, y: 0, z: 2 }, true);
  const c = ball(w, 100, 200, bumpy(100, 200) + 3);
  await drive(h, 120 * 8);
  return { sum: h.checksum(), b: [b.xf.p.x, b.xf.p.y, b.xf.p.z], c: c.xf.p.y };
};

test('with tiles arriving late and at random, the run matches the sync run step for step (W-4, R-9)', async () => {
  const sync = await scenario(createTileSource({ dir: W.dir, manifest: W.manifest }));
  const slow = await scenario(slowSource([3, 0, 11, 1, 7, 2]));
  const slower = await scenario(slowSource([20, 5, 0, 13]));
  assert.deepEqual(slow, sync);
  assert.deepEqual(slower, sync);
});

test('a step waits for a missing must tile: step throws, terrain gates, and terrain.waiting / terrain.ready go out', async () => {
  const h = headless(game()), w = h.world, seen = [];
  h.engine.events.on(e => { if (e.type.startsWith('terrain.')) seen.push(e.type); });
  createTiledTerrain(w, { source: slowSource([80]), depth: 2, material: 'gravel' });
  ball(w, 10, 10, 40);
  assert.deepEqual(h.engine.gated, ['terrain']);
  assert.throws(() => h.step(1), /step gated by terrain/);
  for (let k = 0; k < 40; k++) h.engine.frame(1 / 60);
  assert.deepEqual(seen, ['terrain.waiting']);
  await h.engine.untilOpen();
  h.engine.frame(1 / 60);
  assert.deepEqual(seen, ['terrain.waiting', 'terrain.ready']);
});

test('a must tile that fails for good keeps the gate shut and says terrain.error once', async () => {
  const h = headless(game()), w = h.world, errs = [];
  h.engine.events.on(e => { if (e.type === 'terrain.error') errs.push(e); });
  const fetch = async () => ({ ok: false, status: 500 });
  createTiledTerrain(w, { source: createTileSource({ url: 'https://x.test', manifest: W.manifest, fetch, retry: [1, 1] }), depth: 2, material: 'gravel' });
  ball(w, 128, 128, 40); // mid tile (8, 8): its only must tile
  await assert.rejects(h.engine.untilOpen(), /tile 2\/8\/8: HTTP 500 \(after 3 tries\)/); // untilOpen gives the tile's error
  h.engine.frame(1 / 60); // the gate looks again: the error is reported now
  assert.deepEqual(h.engine.gated, ['terrain']);
  assert.equal(errs.length, 1);
  assert.match(errs[0].message, /HTTP 500/); assert.equal(errs[0].key, '2/8/8');
});

test('a tile that leaves and comes back is the same tile: the run matches one where it never left', () => {
  const run = (anchored) => {
    const h = headless(game()), w = h.world;
    // the anchor is in every run (same entities); only in the anchored run does it hold its tile (8, 8) in the ring
    const anchor = w.spawn({ body: 'dynamic', colliders: [{ shape: 'sphere', r: 0.2, material: 'steel' }], sensor: true, at: [100, 200, 100] });
    anchor.body.setGravityScale(0, false);
    createTiledTerrain(w, { source: createTileSource({ dir: W.dir, manifest: W.manifest }), depth: 2, material: 'gravel', interest: e => anchored || e !== anchor });
    const b = ball(w, 100, 120, bumpy(100, 120) + 0.6); // starts in tile (8, 8)
    let left = false;
    for (let k = 0; k < 120 * 40; k++) {
      // out to the west and back: 3 tiles away (outside the 5 × 5), then home
      b.body.setLinvel(k < 120 * 20 ? { x: -45, y: b.body.linvel().y, z: 0 } : { x: 45, y: b.body.linvel().y, z: 0 }, true);
      h.step(1);
      if (b.xf.p.x < -700) left = true; // tile 5: three tiles from home, outside its 5 × 5
      if (k > 120 * 20 && b.xf.p.x >= 100) break;
    }
    b.body.setLinvel({ x: 0, y: 0, z: 0 }, true); h.step(240);
    return { left, p: [b.xf.p.x, b.xf.p.y, b.xf.p.z] };
  };
  const never = run(true), back = run(false);
  assert.ok(back.left && never.left);
  assert.deepEqual(back.p, never.p, "bit for bit");
});

test('origin follow rebases by whole tiles; sampling stays in world coordinates; toWorld and toSim convert', () => {
  const h = headless(game()), w = h.world, b = ball(w, -300, -300, bumpy(-300, -300) + 0.6);
  const t = make(h, { origin: { follow: b, every: 256 } });
  b.body.setLinvel({ x: 30, y: 0, z: 30 }, true);
  let rebases = 0, lastOx = 0;
  for (let k = 0; k < 120 * 14; k++) {
    h.step(1);
    if (t.origin.x !== lastOx) { rebases++; lastOx = t.origin.x; assert.ok(t.origin.x % 256 == 0, `origin ${t.origin.x}`); }
    const wp = t.toWorld(b.xf.p, {}), g = t.heightAt(wp.x, wp.z);
    assert.ok(wp.y - 0.5 - g > -0.05, `under the ground at step ${k}`);
    assert.ok(Math.abs(b.xf.p.x) <= 256 + 256 && Math.abs(b.xf.p.z) <= 256 + 256, 'the body stays near the sim origin');
  }
  assert.ok(rebases >= 2, `${rebases} rebases`);
  const s = t.toSim({ x: 10, y: 1, z: 20 }, {}), back = t.toWorld(s, {});
  assert.deepEqual(back, { x: 10, y: 1, z: 20 });
});

test('creation checks: hz under 120 warns; follow with net, an unknown material or a depth past the source fail', () => {
  const h60 = headless(kitGame({ hz: 60 })), warned = [], was = console.warn;
  console.warn = (...a) => warned.push(a.join(' '));
  try { make(h60); } finally { console.warn = was; }
  assert.match(warned.join('\n'), /tiled ground at 60 Hz/);
  const h = headless(game());
  assert.throws(() => make(h, { material: 'nope' }), /unknown material 'nope'/);
  assert.throws(() => make(h, { depth: 9 }), /depth 9 is past the world's 5 depths/);
  const bad = writeTileWorld({ height: bumpy, manifest: { ...W.manifest, materials: ['grass', 'unobtainium'], bakedDepths: 1 } });
  try { assert.throws(() => createTiledTerrain(h.world, { source: createTileSource({ dir: bad.dir, manifest: bad.manifest }), depth: 0, material: 'gravel' }), /manifest material 'unobtainium' is not in the registry/); }
  finally { bad.cleanup(); }
  const hn = headless(game()), e = hn.engine, follow = ball(hn.world, 0, 0, 40);
  const netWorld = Object.assign(Object.create(hn.world), { engine: { emit: e.emit, system: e.system, gate: e.gate, game: { ...e.game, net: {} } } }); // its engine is a net game's
  assert.throws(() => createTiledTerrain(netWorld, { source: createTileSource({ dir: W.dir, manifest: W.manifest }), depth: 2, material: 'gravel', origin: { follow } }),
    /origin follow cannot be used with defineGame\(\{ net \}\)/);
});

test('the tiled terrain is sim-pure (L-3)', () => {
  for (const f of ['terrain.js', 'ring.js', 'grid.js', 'format.js']) {
    const src = readFileSync(new URL(`../../src/kits/terrain/tiles/${f}`, import.meta.url), 'utf8');
    assert.deepEqual(scanSource(src, f, { rapier: true }), [], f);
  }
});
