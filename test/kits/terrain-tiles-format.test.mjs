// [W-1] Tile format v5: a world-wide height lattice, so a sample two tiles share decodes bit-identically in both.
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeTile, decodeTile, tileSamples } from '../../src/kits/terrain/tiles/format.js';

const GRID = { cells: 8, apron: 2, hStep: 0.01 }, S = tileSamples(GRID); // 13² samples
const fill = (fn) => Float32Array.from({ length: S * S }, (_, k) => fn(k % S, Math.floor(k / S)));
const channels = (height, water = fill(() => NaN)) => ({
  height, water, splat: new Uint8Array(S * S * 3).fill(7), material: new Uint8Array(S * S).fill(3),
  coast: fill(() => -12.5), phase: fill(() => 1.25), slope: new Uint8Array(S * S).fill(9),
});

test('tileSamples is cells + 1 + 2 · apron a side', () => {
  assert.equal(S, 13);
  assert.equal(tileSamples({ cells: 128, apron: 2 }), 133);
});

test('a tile round-trips every channel; heights land on the lattice', () => {
  const height = fill((l, k) => 100 + l * 0.123456 - k * 0.0371), water = fill((l) => (l < 4 ? 101.004 : NaN));
  const t = decodeTile(encodeTile({ d: 3, i: 5, j: -2, ...channels(height, water) }, GRID), GRID);
  assert.deepEqual([t.d, t.i, t.j], [3, 5, -2]);
  for (let k = 0; k < S * S; k++) {
    assert.ok(Math.abs(t.height[k] - height[k]) <= 0.005 + 1e-6, `height ${k}: ${t.height[k]} vs ${height[k]}`);
    assert.equal(t.height[k], Math.fround(Math.round(height[k] / 0.01) * 0.01), `height ${k} is a lattice point`);
  }
  assert.ok(Math.abs(t.water[0] - 101.004) <= 0.005 + 1e-6);
  assert.ok(Number.isNaN(t.water[S - 1]), 'no water stays NaN');
  assert.equal(t.wet, true);
  assert.equal(t.splat[5], 7); assert.equal(t.material[5], 3); assert.equal(t.slope[5], 9);
  assert.equal(t.coast[5], -12.5); assert.equal(t.phase[5], 1.25);
});

test('neighbours decode their shared edge bit-identically, whatever each tile’s own range', () => {
  // a world height function sampled by two tiles side by side; the right tile spans a cliff so its range is far wider
  const world = (x, z) => 1363.6 + Math.sin(x * 0.37) * 3 + z * 0.011 + (x > 10 ? (x - 10) * 90 : 0);
  const tile = (i) => fill((l, k) => world(i * 8 + l - 2, k - 2));
  const a = decodeTile(encodeTile({ d: 6, i: 0, j: 0, ...channels(tile(0)) }, GRID), GRID);
  const b = decodeTile(encodeTile({ d: 6, i: 1, j: 0, ...channels(tile(1)) }, GRID), GRID);
  for (let k = 0; k < S; k++) {
    // a's own east edge (column apron + cells) is b's own west edge (column apron)
    const ea = a.height[k * S + 2 + 8], wb = b.height[k * S + 2];
    assert.ok(Object.is(ea, wb), `row ${k}: ${ea} vs ${wb}`);
  }
});

test('a tile whose range needs more than 65,534 steps stores wide offsets and still round-trips', () => {
  const height = fill((l) => l * 100); // 1,200 m range at 1 cm
  const buf = encodeTile({ d: 0, i: 0, j: 0, ...channels(height) }, GRID);
  const t = decodeTile(buf, GRID);
  assert.equal(t.wide, true);
  for (let k = 0; k < S * S; k++) assert.ok(Math.abs(t.height[k] - height[k]) < 1e-3);
});

test('the decoder refuses a wrong magic, version, lattice step or grid, naming the tile', () => {
  const buf = encodeTile({ d: 2, i: 1, j: 3, ...channels(fill(() => 5)) }, GRID);
  assert.throws(() => decodeTile(buf, { ...GRID, hStep: 0.02 }), /tile 2\/1\/3: hStep 0\.01, the manifest says 0\.02/);
  assert.throws(() => decodeTile(buf, { ...GRID, cells: 16 }), /tile 2\/1\/3: .*cells 8.*16/);
  const v = new Uint8Array(buf.slice(0)); new DataView(v.buffer).setUint16(4, 4, true);
  assert.throws(() => decodeTile(v.buffer, GRID), /tile version 4, the reader wants 5/);
  const m = new Uint8Array(buf.slice(0)); m[0] = 0;
  assert.throws(() => decodeTile(m.buffer, GRID), /not a terrain tile/);
});

test('encode refuses channels of the wrong length and a non-finite height', () => {
  assert.throws(() => encodeTile({ d: 0, i: 0, j: 0, ...channels(new Float32Array(10)) }, GRID), /height must hold 169/);
  const bad = fill(() => 1); bad[4] = NaN;
  assert.throws(() => encodeTile({ d: 0, i: 0, j: 0, ...channels(bad) }, GRID), /height\[4\] is NaN/);
});
