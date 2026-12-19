// [V-8]: the optional painting's program (defines, uniforms, cache key) and its errors, in Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { paintingProgram, KIND } from '../../src/kits/terrain/tiles/painting.js';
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
