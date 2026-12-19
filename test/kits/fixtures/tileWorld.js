// A small v5 tiled world written to a folder for the tiled-ground tests ([W-8]'s fixture role): world.json plus
// tiles/{d}/{i}_{j}.bin for every baked depth, sampled from height/water/material functions of world (x, z), so
// neighbouring tiles share their edge samples exactly as a real bake must.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeTile, tileSamples } from '../../../src/kits/terrain/tiles/format.js';

export const MANIFEST = { version: 5, half: 2048, cells: 16, apron: 2, rootSpacing: 64, hStep: 0.01, bakedDepths: 3, depths: 5, seaLevel: 0,
  materials: ['grass', 'gravel', 'asphalt'] }; // depth 2: 16 m spacing, 256 m tiles, 16 × 16 tiles

export const tileSize = (m, d) => m.cells * (m.rootSpacing / 2 ** d);
export const tilesPerSide = (m, d) => Math.ceil((2 * m.half) / tileSize(m, d));

// the encoded channels of tile (d, i, j) from functions of world x, z
// (coast, phase and slope only when their functions are given)
export function tileChannels(m, d, i, j, { height, water = () => NaN, material = () => 0, coast, phase, slope }) {
  const S = tileSamples(m), s = m.rootSpacing / 2 ** d, x0 = -m.half + i * tileSize(m, d), z0 = -m.half + j * tileSize(m, d);
  const H = new Float64Array(S * S), W = new Float64Array(S * S), M = new Uint8Array(S * S);
  const C = coast && new Float64Array(S * S), P = phase && new Float64Array(S * S), L = slope && new Uint8Array(S * S);
  for (let l = 0; l < S; l++) for (let k = 0; k < S; k++) {
    const x = x0 + (k - m.apron) * s, z = z0 + (l - m.apron) * s, q = l * S + k;
    H[q] = height(x, z); W[q] = water(x, z); M[q] = material(x, z);
    if (C) C[q] = coast(x, z); if (P) P[q] = phase(x, z); if (L) L[q] = slope(x, z);
  }
  return { d, i, j, height: H, water: W, material: M, splat: new Uint8Array(S * S * 3),
    ...(C && { coast: C }), ...(P && { phase: P }), ...(L && { slope: L }) };
}

// writeTileWorld({ height, water?, material?, manifest?, skip?(d, i, j) }) → { dir, manifest, cleanup() }
export function writeTileWorld({ manifest = MANIFEST, skip = () => false, ...fns }) {
  const dir = mkdtempSync(join(tmpdir(), 'lh-tiles-'));
  writeFileSync(join(dir, 'world.json'), JSON.stringify(manifest));
  for (let d = 0; d < manifest.bakedDepths; d++) {
    mkdirSync(join(dir, 'tiles', String(d)), { recursive: true });
    const n = tilesPerSide(manifest, d);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if (skip(d, i, j)) continue;
      writeFileSync(join(dir, 'tiles', String(d), `${i}_${j}.bin`), new Uint8Array(encodeTile(tileChannels(manifest, d, i, j, fns), manifest)));
    }
  }
  return { dir, manifest, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
