// [W-2] The tile source: the only part of tiled ground that does I/O. Baked depths come from files: `dir` (Node: also
// loadSync, so a headless run never waits) or `url` (fetch, browser or Node); depths past the bake come from the game's
// generate(d, i, j, parent), parent being tile (d − 1, ⌊i/2⌋, ⌊j/2⌋). Tiles are decoded once ([W-1]) and kept in an LRU.
// A tile outside the world, or a missing file / 404 inside it, is null: open sea, not an error. Other failures retry with
// backoff (`retry` ms between tries); after the last, load rejects and peek returns the Error.
//
// createTileSource({ dir | url, generate?, manifest, cache = 96, retry = [250, 500, 1000, 2000], fetch? })
//   → { manifest, load(d, i, j) → Promise<tile | null>, loadSync?(d, i, j) → tile | null, peek(d, i, j) → tile | null | Error | undefined, stats }
import { decodeTile } from './format.js';
import { checkManifest, tileSize, tilesPerSide } from './grid.js';

export { checkManifest, tileSize, tilesPerSide };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const nodeFs = () => { const fs = globalThis.process?.getBuiltinModule?.('node:fs'); if (!fs) throw new Error('tiles: a dir source needs Node'); return fs; };

export function createTileSource({ dir, url, generate, manifest, cache = 96, retry = [250, 500, 1000, 2000], fetch: fetchFn = globalThis.fetch } = {}) {
  checkManifest(manifest);
  if (dir === undefined && url === undefined && generate === undefined) throw new Error('tiles: a source needs dir, url or generate');
  if (generate !== undefined && typeof generate !== 'function') throw new Error('tiles: generate must be a function (d, i, j, parent) => tile');
  if (!(Number.isInteger(cache) && cache >= 1)) throw new Error(`tiles: cache must be an integer >= 1 (got ${cache})`);
  const m = manifest, lru = new Map(), errors = new Map(), flight = new Map(), stats = { reads: 0, generated: 0, failures: 0 };
  const name = (d, i, j) => `${d}/${i}/${j}`;
  const outside = (d, i, j) => { const n = tilesPerSide(m, d); return i < 0 || j < 0 || i >= n || j >= n; };
  const keep = (k, t) => { lru.delete(k); lru.set(k, t); while (lru.size > cache) lru.delete(lru.keys().next().value); return t; };
  const decode = (buf, k) => {
    if (buf === null) return null;
    const t = ArrayBuffer.isView(buf) || buf instanceof ArrayBuffer ? decodeTile(buf, m) : buf; // generate may return a decoded tile
    if (!t?.height) throw new Error(`tiles: tile ${k}: not a tile`);
    return t;
  };
  const path = (d, i, j) => `tiles/${d}/${i}_${j}.bin`;
  const readSync = (d, i, j) => {
    const fs = nodeFs(), p = `${dir}/${path(d, i, j)}`;
    try { stats.reads++; return fs.readFileSync(p); }
    catch (err) {
      if (err.code !== 'ENOENT') throw err;
      try { const zlib = globalThis.process.getBuiltinModule('node:zlib'); return zlib.gunzipSync(fs.readFileSync(p + '.gz')); }
      catch (e2) { if (e2.code === 'ENOENT') return null; throw e2; }
    }
  };
  const readAsync = async (d, i, j) => {
    if (dir !== undefined) return readSync(d, i, j);
    if (typeof fetchFn !== 'function') throw new Error('no fetch');
    stats.reads++;
    const r = await fetchFn(`${url.replace(/\/$/, '')}/${path(d, i, j)}`);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.arrayBuffer();
  };
  const noGenerate = (d, i, j) => new Error(`tiles: tile ${name(d, i, j)}: depth ${d} is past the bake (${m.bakedDepths} baked depths) and the source has no generate()`);
  const baked = d => d < m.bakedDepths && (dir !== undefined || url !== undefined);

  function peek(d, i, j) {
    const k = name(d, i, j);
    if (lru.has(k)) return keep(k, lru.get(k));
    return errors.get(k);
  }
  function loadSync(d, i, j) {
    const k = name(d, i, j);
    if (lru.has(k)) return keep(k, lru.get(k));
    if (outside(d, i, j)) return keep(k, null);
    if (baked(d)) return keep(k, decode(readSync(d, i, j), k));
    if (!generate) throw noGenerate(d, i, j);
    const parent = d > 0 ? loadSync(d - 1, i >> 1, j >> 1) : null;
    const out = generate(d, i, j, parent);
    if (out && typeof out.then === 'function') throw new Error(`tiles: tile ${k}: generate returned a promise; loadSync needs it to return the tile`);
    stats.generated++;
    return keep(k, decode(out, k));
  }
  async function fetchOnce(d, i, j) {
    if (outside(d, i, j)) return null;
    if (baked(d)) return readAsync(d, i, j);
    if (!generate) throw noGenerate(d, i, j);
    const parent = d > 0 ? await load(d - 1, i >> 1, j >> 1) : null;
    const out = await generate(d, i, j, parent);
    stats.generated++;
    return out;
  }
  function load(d, i, j) {
    const k = name(d, i, j);
    if (lru.has(k)) return Promise.resolve(keep(k, lru.get(k)));
    if (flight.has(k)) return flight.get(k);
    const p = (async () => {
      let last, tries = 0;
      for (let attempt = 0; attempt <= retry.length; attempt++) {
        if (attempt > 0) await sleep(retry[attempt - 1]);
        tries++;
        try { const t = decode(await fetchOnce(d, i, j), k); errors.delete(k); return keep(k, t); }
        catch (err) { last = err; if (/past the bake|not a terrain tile|tile version|the manifest says/.test(err.message)) break; } // not worth retrying
      }
      stats.failures++;
      const msg = last.message.replace(/^tiles: (tile \S+: )?/, '');
      const e = new Error(`tiles: tile ${k}: ${msg} (after ${tries} ${tries === 1 ? 'try' : 'tries'})`);
      errors.set(k, e);
      throw e;
    })().finally(() => flight.delete(k));
    flight.set(k, p);
    return p;
  }
  const api = { manifest: m, load, peek, stats, tileSize: d => tileSize(m, d), tilesPerSide: d => tilesPerSide(m, d) };
  if (url === undefined) api.loadSync = loadSync; // a dir or generate-only source
  return Object.freeze(api);
}
