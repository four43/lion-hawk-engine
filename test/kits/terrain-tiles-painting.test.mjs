// [V-8]: the optional painting's program (defines, uniforms, cache key) and its errors, in Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { paintingProgram, KIND, hollowPlan, hollowAt } from '../../src/kits/terrain/tiles/painting.js';
import { emptyLibrary } from '../../src/kits/terrain/tiles/library.js';

const lib = { ...emptyLibrary(), layers: [{ index: 0 }, { index: 1 }, { index: 2 }] };

test('no painting: no defines, no uniforms (the 0.18 program)', () => {
  assert.equal(paintingProgram(null, lib), null);
});

test('painting: kinds become a per-layer table, the knobs a vec4, PAINTED defined', () => {
  const p = paintingProgram({ kinds: { 0: 'plants', 1: 'woods', 2: 'rock' }, cliffLayer: 2, relief: 0.5, fill: 2, canopyFrom: 400 }, lib);
  assert.ok('PAINTED' in p.defines); assert.ok(!('PAINT_LITE' in p.defines)); assert.ok('PAINT_WARP' in p.defines);
  assert.deepEqual([...p.uniforms.uLibKind.value.slice(0, 3)], [KIND.plants, KIND.woods, KIND.rock]);
  assert.deepEqual(p.uniforms.uGround.value.toArray(), [2, 2, 0.5, 400]);
  assert.match(p.key, /painted/);
});

test('lite drops the warp and the cell noise', () => {
  const p = paintingProgram({ kinds: {}, lite: true }, lib);
  assert.ok('PAINT_LITE' in p.defines); assert.ok(!('PAINT_WARP' in p.defines));
});

test('a kind or a cliff layer the library does not have throws (Review Focus 4)', () => {
  assert.throws(() => paintingProgram({ kinds: { 7: 'rock' } }, lib), /terrain view: painting.kinds names layer 7/);
  assert.throws(() => paintingProgram({ kinds: { 0: 'trees' } }, lib), /terrain view: painting.kinds\[0\] must be one of/);
  assert.throws(() => paintingProgram({ kinds: {}, cliffLayer: 9 }, lib), /terrain view: painting.cliffLayer 9/);
});

// the hollow (vCurv) is the shape of the land, the same at every depth: a node finer than HOLLOW_STEP reads its parent's
// or grandparent's tile, and the result is a curvature, so a level change does not step the painted shading
test('the hollow of the same land is the same at every depth (no step at level seams)', () => {
  const kappa = 0.002, bowl = (x, z) => kappa * (x * x + z * z);   // a smooth hollow
  const at = (cell) => {
    const { step } = hollowPlan(cell, { parent: true, grand: true });
    return hollowAt((dx, dz) => bowl(100 + dx * step, -40 + dz * step), step, 2);
  };
  const v = [16, 8, 4, 2].map(at);   // d 6 … 9 over a 1,024 m root
  for (const x of v) assert.ok(Math.abs(x - v[0]) < 1e-6 * Math.abs(v[0]), `${v}`);
  assert.ok(v[0] > 0, 'a hollow is positive');
});

test('hollowPlan: fine nodes read the finest ancestor at least HOLLOW_STEP per sample; without one, their own tile', () => {
  assert.deepEqual(hollowPlan(16, { parent: true, grand: true }), { level: 0, step: 16 });
  assert.deepEqual(hollowPlan(8, { parent: true, grand: true }), { level: 0, step: 8 });
  assert.deepEqual(hollowPlan(4, { parent: true, grand: true }), { level: 1, step: 8 });
  assert.deepEqual(hollowPlan(2, { parent: true, grand: true }), { level: 2, step: 8 });
  assert.deepEqual(hollowPlan(2, { parent: true, grand: false }), { level: 1, step: 4 });
  assert.deepEqual(hollowPlan(2, { parent: false, grand: false }), { level: 0, step: 2 });
});
