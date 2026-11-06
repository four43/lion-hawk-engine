// [W-8] Tiled ground on real tiles: four depth-6 tiles (2,048 m, 16 m cells) of flight-sim's default world, exported by
// its tools/export-v5.mjs (tiles 31–32, 5–6: mountains with 3 km of relief, the steepest pair in the world, and a fjord).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { headless } from '../../testing/index.js';
import { kitGame } from './fixtures/kitGame.js';
import { createTiledTerrain } from '../../src/kits/terrain/sim.js';
import { createTileSource, decodeTile, tileSize } from '../../src/kits/terrain/tiles/index.js';

const DIR = new URL('./fixtures/flightsim-v5/', import.meta.url).pathname;
const M = JSON.parse(readFileSync(`${DIR}world.json`, 'utf8'));
const T = tileSize(M, 6), X = i => -M.half + i * T; // tile 32's west edge is X(32)
const tile = (i, j) => decodeTile(gunzipSync(readFileSync(`${DIR}tiles/6/${i}_${j}.bin.gz`)), M);

test('the real tiles are v5 on the world lattice and share their edges bit for bit', () => {
  assert.equal(M.version, 5); assert.equal(M.cells, 128); assert.equal(T, 2048);
  const S = M.cells + 1 + 2 * M.apron, A = M.apron, C = M.cells;
  for (const [a, b, east] of [[tile(31, 5), tile(32, 5), true], [tile(31, 6), tile(32, 6), true], [tile(31, 5), tile(31, 6), false], [tile(32, 5), tile(32, 6), false]]) {
    for (let s = 0; s < S; s++) {
      const ka = east ? s * S + A + C : (A + C) * S + s, kb = east ? s * S + A : A * S + s;
      assert.ok(Object.is(a.height[ka], b.height[kb]), `${a.i},${a.j} | ${b.i},${b.j} sample ${s}`);
    }
  }
  assert.ok(tile(31, 5).wide, 'a 3 km tile needs wide offsets');
});

test('on real mountains, sampling matches Rapier across the seams, a ball crossing them stays on the ground, and the fjord is water', () => {
  const h = headless(kitGame({ hz: 120 })), w = h.world;
  const t = createTiledTerrain(w, { source: createTileSource({ dir: DIR, manifest: M }), depth: 6, material: 'gravel' });
  const cx = X(32), cz = X(6); // the corner the four tiles share
  const probe = w.spawn({ body: 'dynamic', colliders: [{ shape: 'sphere', r: 0.4, material: 'steel' }], at: [cx + 3, 4000, cz + 3] });
  probe.body.setGravityScale(0, false);
  h.step(1);
  assert.equal(t.stats.colliders, 4);
  let worst = 0;
  for (let k = 0; k < 600; k++) {
    const x = cx - 60 + ((k * 37) % 120) + 0.31, z = cz - 60 + ((k * 53) % 120) + 0.77;
    const hit = w.rapier.castRay(new w.R.Ray({ x, y: 5000, z }, { x: 0, y: -1, z: 0 }), 10000, true);
    worst = Math.max(worst, Math.abs(5000 - hit.timeOfImpact - t.heightAt(x, z)));
  }
  assert.ok(worst < 5e-3, `worst height error ${worst} m`);
  // a ball pushed across the corner, over all four tiles
  const b = w.spawn({ body: 'dynamic', colliders: [{ shape: 'sphere', r: 0.5, material: 'steel' }], at: [cx - 40, t.heightAt(cx - 40, cz - 40) + 0.6, cz - 40] });
  let lowest = Infinity;
  for (let k = 0; k < 120 * 6; k++) {
    b.body.setLinvel({ x: 14, y: b.body.linvel().y, z: 14 }, true);
    h.step(1);
    lowest = Math.min(lowest, b.xf.p.y - 0.5 - t.heightAt(b.xf.p.x, b.xf.p.z));
  }
  assert.ok(b.xf.p.x > cx + 20 && b.xf.p.z > cz + 20, `the ball reached ${b.xf.p.x - cx}, ${b.xf.p.z - cz} from the corner`);
  assert.ok(lowest > -0.05, `the ball sank ${lowest} m under the ground`);
  // the fjord in tile (32, 5)
  const wet = tile(32, 5), S = M.cells + 1 + 2 * M.apron;
  const k = wet.water.findIndex((v, q) => !Number.isNaN(v) && q % S >= 2 && q % S <= 130 && Math.floor(q / S) >= 2 && Math.floor(q / S) <= 130);
  const x = X(32) + ((k % S) - M.apron) * 16, z = X(5) + (Math.floor(k / S) - M.apron) * 16;
  assert.equal(t.waterAt(x, z), wet.water[k]);
  assert.ok(w.materials.has(t.materialAt(cx - 10, cz - 10)), 'materials map to registry ids');
});
