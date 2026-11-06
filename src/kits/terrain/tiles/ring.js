// [W-3] The ring planner (sim-pure): from the interest bodies' world positions and velocities, which physics tiles are
// wanted (the 3 × 3 round each body's tile plus every tile along p → p + v·lookahead: prefetched, no collider), which a
// step must have (those within `margin` of a body: they get colliders), and, against the present set, the adds (must
// tiles not present) and the removes (present tiles outside every body's 5 × 5: the gap is the hysteresis). Colliders
// therefore follow sim state alone, never when a fetch finished. Keys are i·n + j, n tiles a side from (−half, −half); every list is
// sorted by key, so applying it gives one insertion and removal order on every machine. Tiles outside the world are
// never listed. Buffers are reused ([R-8]); they grow (once) only when more bodies arrive.
//
// createRing({ half, tileSize, lookahead = 2, margin = 64 }) → { n, tileSize, keyOf(x, z), plan(bodies, count, present, nPresent) }
//   bodies: [x, z, vx, vz] per body (world m, m/s); present: sorted keys. plan returns one reused object
//   { wanted, nWanted, must, nMust, adds, nAdds, removes, nRemoves } of Int32Array buffers and counts.
const PATH_MAX = 64; // lookahead samples per body

export function createRing({ half, tileSize, lookahead = 2, margin = 64 }) {
  if (!(half > 0) || !(tileSize > 0)) throw new Error(`ring: half and tileSize must be positive (got ${half}, ${tileSize})`);
  if (!(margin >= 0)) throw new Error(`ring: margin must be >= 0 (got ${margin})`);
  if (margin > tileSize) throw new Error(`ring: margin ${margin} must not exceed the tile size ${tileSize}`);
  if (!(lookahead >= 0)) throw new Error(`ring: lookahead must be >= 0 (got ${lookahead})`);
  const n = Math.ceil((2 * half) / tileSize), x0 = -half;
  const out = { wanted: new Int32Array(16), nWanted: 0, must: new Int32Array(8), nMust: 0, adds: new Int32Array(16), nAdds: 0, removes: new Int32Array(16), nRemoves: 0 };
  const grow = (name, need) => { if (out[name].length < need) { let c = out[name].length; while (c < need) c *= 2; out[name] = new Int32Array(c); } };
  const ti = v => Math.floor((v - x0) / tileSize);
  const inside = (i, j) => i >= 0 && j >= 0 && i < n && j < n;
  let nw = 0, nm = 0;
  const pushW = (i, j) => { if (inside(i, j)) out.wanted[nw++] = i * n + j; };
  const pushM = (i, j) => { if (inside(i, j)) out.must[nm++] = i * n + j; };
  // insertion sort and dedupe in place (short lists); returns the new length
  const sortUnique = (a, len) => {
    for (let k = 1; k < len; k++) { const v = a[k]; let m = k - 1; while (m >= 0 && a[m] > v) { a[m + 1] = a[m]; m--; } a[m + 1] = v; }
    let w = 0;
    for (let k = 0; k < len; k++) if (w === 0 || a[k] !== a[w - 1]) a[w++] = a[k];
    return w;
  };
  // is key within Chebyshev distance r (tiles) of any body?
  const near = (bodies, count, key, r) => {
    const i = Math.floor(key / n), j = key - i * n;
    for (let b = 0; b < count; b++) { const bi = ti(bodies[b * 4]), bj = ti(bodies[b * 4 + 1]); if (Math.abs(bi - i) <= r && Math.abs(bj - j) <= r) return true; }
    return false;
  };
  const has = (a, len, v) => { let lo = 0, hi = len - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m] === v) return true; if (a[m] < v) lo = m + 1; else hi = m - 1; } return false; };

  function plan(bodies, count, present, nPresent) {
    grow('wanted', count * (9 + PATH_MAX)); grow('must', count * 4); grow('adds', count * 4); grow('removes', nPresent);
    nw = 0; nm = 0;
    for (let b = 0; b < count; b++) {
      const x = bodies[b * 4], z = bodies[b * 4 + 1], vx = bodies[b * 4 + 2], vz = bodies[b * 4 + 3];
      const i = ti(x), j = ti(z);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) pushW(i + di, j + dj);
      // the lookahead path, sampled every half tile
      const ax = vx * lookahead, az = vz * lookahead, len = Math.sqrt(ax * ax + az * az);
      if (len > 0) { const steps = Math.min(PATH_MAX, Math.ceil(len / (tileSize / 2))); for (let s = 1; s <= steps; s++) pushW(ti(x + (ax * s) / steps), ti(z + (az * s) / steps)); }
      // must: its own tile and any neighbour whose square is within the margin
      const fx = x - (x0 + i * tileSize), fz = z - (x0 + j * tileSize);
      const west = fx <= margin, east = tileSize - fx <= margin, south = fz <= margin, north = tileSize - fz <= margin;
      pushM(i, j);
      if (west) pushM(i - 1, j); if (east) pushM(i + 1, j); if (south) pushM(i, j - 1); if (north) pushM(i, j + 1);
      if (west && south) pushM(i - 1, j - 1); if (west && north) pushM(i - 1, j + 1); if (east && south) pushM(i + 1, j - 1); if (east && north) pushM(i + 1, j + 1);
    }
    out.nWanted = nw = sortUnique(out.wanted, nw);
    out.nMust = sortUnique(out.must, nm);
    let na = 0, nr = 0;
    for (let k = 0; k < out.nMust; k++) if (!has(present, nPresent, out.must[k])) out.adds[na++] = out.must[k];
    for (let k = 0; k < nPresent; k++) if (!near(bodies, count, present[k], 2)) out.removes[nr++] = present[k];
    out.nAdds = na; out.nRemoves = nr;
    return out;
  }
  const keyOf = (x, z) => { const i = ti(x), j = ti(z); return inside(i, j) ? i * n + j : -1; };
  return Object.freeze({ n, tileSize, x0, keyOf, plan });
}
