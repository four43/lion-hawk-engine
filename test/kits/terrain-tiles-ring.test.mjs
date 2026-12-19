// [W-3] The ring planner: which physics tiles each body wants and must have, and the adds and removes, in tile-key order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRing } from '../../src/kits/terrain/tiles/ring.js';
import { scanSource } from '../../testing/purity.js';
import { allocRate } from '../helpers/alloc.mjs';

// a 10 km world (half 5,000) of 1 km tiles: n = 10, tile (i, j) covers x in [-5000 + 1000 i, …), key = i·n + j
const ring = (o = {}) => createRing({ half: 5000, tileSize: 1000, lookahead: 2, margin: 64, ...o });
const keyOf = (i, j) => i * 10 + j;
const list = (buf, n) => Array.from(buf.subarray(0, n));
const plan = (r, bodies, present = []) => {
  const b = Float64Array.from(bodies.flatMap(({ x, z, vx = 0, vz = 0 }) => [x, z, vx, vz]));
  const p = Int32Array.from(present), out = r.plan(b, bodies.length, p, p.length);
  return { wanted: list(out.wanted, out.nWanted), must: list(out.must, out.nMust), adds: list(out.adds, out.nAdds), removes: list(out.removes, out.nRemoves) };
};
const block = (i0, j0, i1, j1) => { const o = []; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) o.push(keyOf(i, j)); return o; };

test('a resting body in the middle of a tile wants the 3 × 3 round it and must have only its own tile', () => {
  const o = plan(ring(), [{ x: 500, z: 500 }]); // tile (5, 5)
  assert.deepEqual(o.wanted, block(4, 4, 6, 6));
  assert.deepEqual(o.must, [keyOf(5, 5)]);
  assert.deepEqual(o.adds, o.must, 'colliders only for must tiles: the rest is prefetch');
  assert.deepEqual(o.removes, []);
});

test('within the margin of a corner it must have the three neighbours too', () => {
  const o = plan(ring(), [{ x: 990, z: 30 }]); // tile (5, 5), 10 m from x = 1000 and 30 m from z = 0
  assert.deepEqual(o.must, [keyOf(5, 4), keyOf(5, 5), keyOf(6, 4), keyOf(6, 5)]); // east (x = 1000) and south (z = 0) neighbours
});

test('a fast body wants every tile along its lookahead path, beyond the 3 × 3', () => {
  const o = plan(ring(), [{ x: 500, z: 500, vx: 1600 }]); // 3.2 km ahead in 2 s: tiles (6..8, 5)
  for (const i of [7, 8]) assert.ok(o.wanted.includes(keyOf(i, 5)), `tile (${i}, 5) not wanted`);
  assert.ok(!o.wanted.includes(keyOf(9, 5)));
});

test('present tiles leave only outside every body’s 5 × 5 (hysteresis), adds are must tiles not present', () => {
  const present = [keyOf(0, 0), keyOf(2, 5), keyOf(3, 5), keyOf(4, 5)]; // sorted, as the terrain keeps it
  const o = plan(ring(), [{ x: 500, z: 500 }], present);
  assert.deepEqual(o.removes, [keyOf(0, 0), keyOf(2, 5)]); // (3, 5) is 2 tiles away: kept
  assert.deepEqual(o.adds, [keyOf(5, 5)]);
});

test('a body going back and forth across a tile edge adds and removes nothing after the first plan', () => {
  const r = ring(), first = plan(r, [{ x: 999, z: 500 }]);
  let present = first.adds;
  assert.deepEqual(present, [keyOf(5, 5), keyOf(6, 5)], 'within the margin of x = 1000: both sides');
  for (const x of [1001, 999, 1001, 999]) {
    const o = plan(r, [{ x, z: 500 }], present);
    assert.deepEqual(o.removes, [], `removes at x ${x}`);
    present = [...present, ...o.adds].sort((a, b) => a - b);
  }
  assert.deepEqual(present, [keyOf(5, 5), keyOf(6, 5)], 'nothing more after the dance');
});

test('two bodies share tiles: each key once, sorted; tiles outside the world are never wanted', () => {
  const o = plan(ring(), [{ x: -4900, z: -4900 }, { x: -4500, z: -4500 }]); // both in tile (0, 0), the world's corner
  assert.deepEqual(o.wanted, block(0, 0, 1, 1));
  assert.deepEqual(o.must, [keyOf(0, 0)]);
});

test('same inputs give the same outputs, and plan allocates nothing once warm (R-8)', async () => {
  const r = ring(), bodies = Float64Array.from([500, 500, 30, 0, -2000, 1500, 0, -40]), present = Int32Array.from([keyOf(0, 0)]);
  const a = r.plan(bodies, 2, present, 1), snap = [list(a.wanted, a.nWanted), list(a.must, a.nMust)];
  const b = r.plan(bodies, 2, present, 1);
  assert.deepEqual([list(b.wanted, b.nWanted), list(b.must, b.nMust)], snap);
  const { perCall, top } = await allocRate(() => r.plan(bodies, 2, present, 1), 4000, { warm: 20000, top: 3, within: 'tiles/ring.js' });
  assert.ok(perCall < 8, `plan allocates ${perCall} bytes a call:\n${top.join('\n')}`);
});

test('the planner is sim-pure (L-3)', () => {
  const src = readFileSync(new URL('../../src/kits/terrain/tiles/ring.js', import.meta.url), 'utf8');
  assert.deepEqual(scanSource(src, 'ring.js', { rapier: true }), []);
});

test('margin larger than a tile is refused', () => {
  assert.throws(() => ring({ margin: 1500 }), /margin 1500 must not exceed the tile size 1000/);
});
