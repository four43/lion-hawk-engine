// [W-4]–[W-9] Tiled ground (sim-pure: the game passes the tile source in, as it does Rapier). One ground entity whose
// heightfield colliders follow the interest bodies: a collider for each must tile (within `margin` of a body), kept until
// the tile is outside every body's 5 × 5, the 3 × 3 and the lookahead path only prefetched. Colliders therefore follow
// sim state alone, applied in tile-key order, and the step gate ([R-9]) holds a step until its must tiles are decoded, so
// when a tile arrived never changes a run. Sampling reads the decoded tiles in world coordinates with Rapier's own
// triangle split. origin.follow rebases the World by whole tiles ([W-7]).
//
// createTiledTerrain(world, { source, manifest = source.manifest, depth, material, interest?, lookahead = 2, margin = 64,
//   origin?: { follow, every = 2048 }, groups? })
//   → { entity, manifest, depth, heightAt, normalAt, materialAt, blendAt, waterAt, origin, toWorld, toSim, pending, stats }
import { createRing } from './ring.js';
import { checkManifest, tileSize, tilesPerSide } from './grid.js';

const fail = m => { throw new Error(`tiled terrain: ${m}`); };
const SYSTEM = 'lh.terrain.tiled', TERRAINS = new WeakMap(), ENGINES = new WeakSet();
const install = engine => {
  if (ENGINES.has(engine)) return; ENGINES.add(engine);
  engine.system(SYSTEM, en => { const w = en.world, l = w && TERRAINS.get(w); if (l) for (let i = 0; i < l.length; i++) l[i].step(); }, { stage: 'pre' });
};
const V = { x: 0, y: 0, z: 0 };

export function createTiledTerrain(world, opts = {}) {
  const engine = world?.engine;
  if (!engine) fail('the World has no engine (world.engine): create it on a scene World');
  const { source, depth, material, interest = null, lookahead = 2, margin = 64, origin = null, groups } = opts;
  if (!source || typeof source.load !== 'function' || typeof source.peek !== 'function') fail('source must be a tile source (createTileSource)');
  const m = checkManifest(opts.manifest ?? source.manifest);
  const nDepths = m.depths ?? m.bakedDepths;
  if (!Number.isInteger(depth) || depth < 0) fail(`depth must be an integer >= 0 (got ${depth})`);
  if (depth >= nDepths) fail(`depth ${depth} is past the world's ${nDepths} depths`);
  const reg = world.materials;
  if (typeof material !== 'string' || !reg?.has(material)) fail(`unknown material '${material}'`);
  const mats = m.materials ?? [];
  for (const id of mats) if (!reg.has(id)) fail(`manifest material '${id}' is not in the registry`);
  if (interest !== null && typeof interest !== 'function') fail('interest must be a function (e) => bool');
  if (origin !== null) {
    if (!origin.follow?.body) fail('origin.follow must be an entity with a body');
    if (engine.game.net) fail('origin follow cannot be used with defineGame({ net }): peers spread over a world cannot share one moving origin');
  }
  if (engine.game.sim.hz < 120) console.warn(`tiled terrain: tiled ground at ${engine.game.sim.hz} Hz: heightfields tunnel fast small bodies under 120 Hz (W-9)`);

  const tsz = tileSize(m, depth), n = tilesPerSide(m, depth), sp = m.rootSpacing / 2 ** depth;
  const A = m.apron, C = m.cells, S = C + 1 + 2 * A, half = m.half, sea = m.seaLevel ?? 0;
  const every = origin ? Math.ceil((origin.every ?? 2048) / tsz) * tsz : 0;
  const ring = createRing({ half, tileSize: tsz, lookahead, margin });
  const entity = world.ground({ material, groups, tags: ['ground', 'tiled'] });
  const held = new Map(); // key → { tile (null: open sea), collider (null for open sea) }
  let present = new Int32Array(16), nPresent = 0;
  let bodies = new Float64Array(32), count = 0;
  let ox = 0, oz = 0; // world = sim + origin
  const requested = new Set(), reported = new Set(), stats = { colliders: 0, present: 0, rebases: 0, adds: 0, removes: 0 };
  const list = world.with('body');
  const d = depth;

  const gather = () => {
    count = 0;
    for (let k = 0; k < list.length; k++) {
      const e = list[k];
      if (!e.body.isDynamic() || (interest && !interest(e))) continue;
      if (bodies.length < (count + 1) * 4) { const b = new Float64Array(bodies.length * 2); b.set(bodies); bodies = b; }
      const v = e.body.linvel(V), o = count * 4;
      bodies[o] = e.xf.p.x + ox; bodies[o + 1] = e.xf.p.z + oz; bodies[o + 2] = v.x; bodies[o + 3] = v.z;
      count++;
    }
  };
  const ij = key => { const i = Math.floor(key / n); return [i, key - i * n]; };
  const name = key => { const [i, j] = ij(key); return `${d}/${i}/${j}`; };
  const request = key => {
    if (requested.has(key)) return;
    requested.add(key);
    const [i, j] = ij(key);
    source.load(d, i, j).then(() => requested.delete(key), () => requested.delete(key));
  };
  // the decoded tile for key: held, cached, or (with a sync source) loaded now; undefined while loading; an Error if it failed
  const tileFor = (key, sync) => {
    const h = held.get(key);
    if (h) return h.tile;
    const [i, j] = ij(key);
    let t = source.peek(d, i, j);
    if (t === undefined && sync && source.loadSync) { try { t = source.loadSync(d, i, j); } catch (err) { t = err; } }
    return t;
  };

  // [R-9] the gate: every must tile decoded (or open sea)
  let pendingKeys = [];
  function ready() {
    gather();
    const r = ring.plan(bodies, count, present, nPresent);
    let ok = true;
    for (let k = 0; k < r.nMust; k++) {
      const key = r.must[k];
      if (held.has(key)) continue;
      const t = tileFor(key, true);
      if (t === undefined) { request(key); ok = false; }
      else if (t instanceof Error) {
        ok = false;
        if (!reported.has(key)) { reported.add(key); engine.emit('terrain.error', { key: name(key), message: t.message }); engine.flushEvents(); }
      }
    }
    if (!ok) { pendingKeys = []; for (let k = 0; k < r.nMust; k++) { const t = held.has(r.must[k]) ? 0 : tileFor(r.must[k], false); if (t === undefined || t instanceof Error) pendingKeys.push(r.must[k]); } }
    return ok;
  }
  // for untilOpen: settles when the pending must tiles are in; rejects with a tile's error once one has failed for good
  const wait = () => Promise.all(pendingKeys.map(key => {
    const t = tileFor(key, false);
    if (t instanceof Error) return Promise.reject(t);
    const [i, j] = ij(key); return source.load(d, i, j);
  }));
  const detail = () => ({ tiles: pendingKeys.map(name) });

  const ownHeights = new Float32Array((C + 1) * (C + 1));
  function addTile(key, t) {
    if (t === null) { held.set(key, { tile: null, collider: null }); return; }
    for (let l = 0; l <= C; l++) for (let k = 0; k <= C; k++) ownHeights[l * (C + 1) + k] = t.height[(l + A) * S + k + A];
    const [i, j] = ij(key);
    const collider = world.addHeightfield(entity, { nx: C + 1, nz: C + 1, cell: sp, x0: -half + i * tsz - ox, z0: -half + j * tsz - oz, heights: ownHeights, fixInternalEdges: true });
    held.set(key, { tile: t, collider }); stats.colliders++; stats.adds++;
  }
  function removeTile(key) {
    const h = held.get(key);
    if (h.collider) { world.removeHeightfield(entity, h.collider); stats.colliders--; stats.removes++; }
    held.delete(key);
  }
  let lastWanted = NaN;
  function step() {
    gather();
    const r = ring.plan(bodies, count, present, nPresent);
    let changed = false;
    for (let k = 0; k < r.nRemoves; k++) { removeTile(r.removes[k]); changed = true; }
    for (let k = 0; k < r.nAdds; k++) {
      const t = tileFor(r.adds[k], true);
      if (t === undefined || t instanceof Error) continue; // a body teleported this step: the gate holds the next one
      addTile(r.adds[k], t); changed = true;
    }
    if (changed) {
      const keys = [...held.keys()].sort((a, b) => a - b);
      if (present.length < keys.length) present = new Int32Array(keys.length * 2);
      present.set(keys); nPresent = keys.length; stats.present = nPresent;
    }
    // prefetch the wanted tiles when the wanted set changes (not every step: peek names a tile with a string)
    let sig = 0; for (let k = 0; k < r.nWanted; k++) sig = (sig * 31 + r.wanted[k]) | 0;
    if (sig !== lastWanted) {
      lastWanted = sig;
      for (let k = 0; k < r.nWanted; k++) { const key = r.wanted[k]; if (!held.has(key) && tileFor(key, false) === undefined) request(key); }
    }
    if (origin) rebase();
  }
  // [W-7] shift the World by whole tiles when the followed body is more than `every` from the origin
  function rebase() {
    const p = origin.follow.xf.p;
    if (Math.abs(p.x) <= every && Math.abs(p.z) <= every) return;
    const dx = -Math.round(p.x / tsz) * tsz, dz = -Math.round(p.z / tsz) * tsz;
    world.shift(dx, 0, dz); ox -= dx; oz -= dz; stats.rebases++;
  }

  // sampling, world coordinates. at(x, z) locates the tile and the cell; null tile: open sea / outside; undefined: not loaded
  let st = null, cu = 0, cv = 0, ci = 0, rk = 0, rl = 0;
  const locate = (x, z) => {
    const i = Math.floor((x + half) / tsz), j = Math.floor((z + half) / tsz);
    if (i < 0 || j < 0 || i >= n || j >= n) { st = null; return false; }
    const t = tileFor(i * n + j, false);
    if (t === undefined || t instanceof Error) { st = undefined; return false; }
    st = t;
    if (t === null) return false;
    let fx = (x - (-half + i * tsz)) / sp, fz = (z - (-half + j * tsz)) / sp;
    let ix = Math.floor(fx), iz = Math.floor(fz);
    if (ix > C - 1) ix = C - 1; if (iz > C - 1) iz = C - 1; if (ix < 0) ix = 0; if (iz < 0) iz = 0;
    cu = fx - ix; cv = fz - iz; ci = (iz + A) * S + ix + A;
    rk = Math.min(C, Math.max(0, Math.round(fx))) + A; rl = Math.min(C, Math.max(0, Math.round(fz))) + A;
    return true;
  };
  const terrain = {
    entity, manifest: m, depth,
    heightAt(x, z) {
      if (!locate(x, z)) return null;
      const H = st.height, a = H[ci], b = H[ci + 1], c = H[ci + S], e = H[ci + S + 1];
      return cu + cv < 1 ? a + (b - a) * cu + (c - a) * cv : e + (c - e) * (1 - cu) + (b - e) * (1 - cv);
    },
    normalAt(x, z, out) {
      if (!locate(x, z)) { out.x = 0; out.y = 1; out.z = 0; return out; }
      const H = st.height, a = H[ci], b = H[ci + 1], c = H[ci + S], e = H[ci + S + 1], low = cu + cv < 1;
      const gx = (low ? b - a : e - c) / sp, gz = (low ? c - a : e - b) / sp, l = 1 / Math.sqrt(gx * gx + 1 + gz * gz);
      out.x = -gx * l; out.y = l; out.z = -gz * l;
      return out;
    },
    materialAt(x, z) { if (!locate(x, z)) return null; return mats[st.material[rl * S + rk]] ?? material; },
    blendAt(x, z, out) { out.a = out.b = terrain.materialAt(x, z); out.w = 0; return out; },
    waterAt(x, z) {
      if (!locate(x, z)) return st === null ? sea : null;
      const w = st.water[rl * S + rk];
      return Number.isNaN(w) ? null : w;
    },
    get origin() { return { x: ox, z: oz }; },
    toWorld(p, out = { x: 0, y: 0, z: 0 }) { out.x = p.x + ox; out.y = p.y; out.z = p.z + oz; return out; },
    toSim(p, out = { x: 0, y: 0, z: 0 }) { out.x = p.x - ox; out.y = p.y; out.z = p.z - oz; return out; },
    get pending() { return pendingKeys.map(name); },
    stats,
  };

  install(engine);
  const inst = { step };
  let l = TERRAINS.get(world); if (!l) TERRAINS.set(world, l = []);
  l.push(inst);
  const release = engine.gate('terrain', ready, { wait, detail });
  world.own(() => { release(); const k = l.indexOf(inst); if (k >= 0) l.splice(k, 1); });
  return Object.freeze(terrain);
}
