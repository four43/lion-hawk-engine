// [W-1] Tile format v5: flight-sim's v4 (bake_hd/hd-format.js) made general, on one world-wide height lattice.
// Pure: Node and browser. A tile at depth d holds S² samples, S = cells + 1 + 2·apron, row-major (l outer): the tile's own
// (cells + 1)² samples and an apron of `apron` samples round them. Heights and water levels are integers k on the lattice
// h = k · hStep (hStep from the world's manifest), stored as offsets q = k − kMin, so a sample two tiles share is the same
// integer in both and decodes to the same float (v4 quantised per tile, and neighbours disagreed by up to 5.2 cm).
//
// 32-byte header, little-endian: magic 'SKH3' u32, version u16 (5), d u8, flags u8 (bit 0: some water, bit 1: wide
// offsets, u32 instead of u16), i i32, j i32, kMin i32, hStep f32, cells u16, apron u8, 5 reserved. Then S² each:
// height (u16 | u32), water (same; all ones = none), splat u8 × 3 (A, B, B's share), material u8, coast i16 (signed
// distance to the shoreline in 0.25 m, positive in water, ±8,191 m), phase f32 (copied out: not 4-aligned), slope u8.
export const MAGIC = 0x33484b53, VERSION = 5, HEADER = 32;
const WET = 1, WIDE = 2, NARROW_MAX = 65534, COAST_UNIT = 0.25, COAST_MAX = 8191;

export const tileSamples = ({ cells, apron }) => cells + 1 + 2 * apron;
const layout = (S, wide) => {
  const n = S * S, w = wide ? 4 : 2, H = HEADER, W = H + n * w, SP = W + n * w, M = SP + n * 3, C = M + n, P = C + n * 2, SL = P + n * 4;
  return { n, w, H, W, SP, M, C, P, SL, bytes: SL + n };
};
const checkGrid = ({ cells, apron, hStep }) => {
  if (!Number.isInteger(cells) || cells < 1 || (cells & (cells - 1)) !== 0) throw new Error(`tiles: cells must be a power of two (got ${cells})`);
  if (!Number.isInteger(apron) || apron < 0 || apron > 255) throw new Error(`tiles: apron must be an integer 0..255 (got ${apron})`);
  if (!(hStep > 0) || !Number.isFinite(hStep)) throw new Error(`tiles: hStep must be a positive number (got ${hStep})`);
};

// encodeTile({ d, i, j, height, water?, splat, material, coast?, phase?, slope? }, { cells, apron, hStep }) → ArrayBuffer.
// height and water are metres (water NaN where there is none); coast metres; phase radians (NaN: none).
export function encodeTile(t, grid) {
  checkGrid(grid);
  const S = tileSamples(grid), n = S * S, { hStep } = grid;
  const len = (name, a, k = 1) => { if (!a || a.length !== n * k) throw new Error(`tiles: ${name} must hold ${n * k} values (got ${a?.length})`); };
  len('height', t.height); len('splat', t.splat, 3); len('material', t.material);
  if (t.water) len('water', t.water);
  for (const [name, a] of [['coast', t.coast], ['phase', t.phase], ['slope', t.slope]]) if (a) len(name, a);
  const K = new Float64Array(n), KW = new Float64Array(n);
  let lo = Infinity, hi = -Infinity, wet = false;
  for (let k = 0; k < n; k++) {
    const h = t.height[k];
    if (!Number.isFinite(h)) throw new Error(`tiles: height[${k}] is ${h}`);
    const q = Math.round(h / hStep); K[k] = q; if (q < lo) lo = q; if (q > hi) hi = q;
    const w = t.water ? t.water[k] : NaN;
    if (Number.isNaN(w)) KW[k] = NaN;
    else { const qw = Math.round(w / hStep); KW[k] = qw; wet = true; if (qw < lo) lo = qw; if (qw > hi) hi = qw; }
  }
  if (lo < -0x80000000 || lo > 0x7fffffff) throw new Error(`tiles: heights fall off the Int32 lattice at hStep ${hStep}`);
  const wide = hi - lo > NARROW_MAX, L = layout(S, wide), buf = new ArrayBuffer(L.bytes), dv = new DataView(buf);
  dv.setUint32(0, MAGIC, true); dv.setUint16(4, VERSION, true); dv.setUint8(6, t.d); dv.setUint8(7, (wet ? WET : 0) | (wide ? WIDE : 0));
  dv.setInt32(8, t.i, true); dv.setInt32(12, t.j, true); dv.setInt32(16, lo, true); dv.setFloat32(20, hStep, true);
  dv.setUint16(24, grid.cells, true); dv.setUint8(26, grid.apron);
  const A = wide ? Uint32Array : Uint16Array, none = wide ? 0xffffffff : 0xffff;
  const H = new A(buf, L.H, n), W = new A(buf, L.W, n);
  for (let k = 0; k < n; k++) { H[k] = K[k] - lo; W[k] = Number.isNaN(KW[k]) ? none : KW[k] - lo; }
  new Uint8Array(buf, L.SP, n * 3).set(t.splat);
  new Uint8Array(buf, L.M, n).set(t.material);
  const C = new Int16Array(buf, L.C, n), cq = COAST_MAX / COAST_UNIT;
  for (let k = 0; k < n; k++) C[k] = t.coast ? Math.max(-cq, Math.min(cq, Math.round(t.coast[k] / COAST_UNIT))) : -cq; // none: far inland
  const P = new Float32Array(n);
  for (let k = 0; k < n; k++) P[k] = t.phase ? t.phase[k] : NaN;
  new Uint8Array(buf, L.P, n * 4).set(new Uint8Array(P.buffer));
  if (t.slope) new Uint8Array(buf, L.SL, n).set(t.slope);
  return buf;
}

// decodeTile(buffer, { cells, apron, hStep }) → { d, i, j, wet, wide, kMin, height, water, splat, material, coast, phase, slope }.
// height and water are Float32Arrays (water NaN where none). Refuses a tile that is not v5 or not on the world's grid.
export function decodeTile(buf, grid) {
  checkGrid(grid);
  const ab = ArrayBuffer.isView(buf) ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf;
  if (ab.byteLength < HEADER) throw new Error('tiles: not a terrain tile (too short)');
  const dv = new DataView(ab);
  if (dv.getUint32(0, true) !== MAGIC) throw new Error('tiles: not a terrain tile (bad magic)');
  const version = dv.getUint16(4, true);
  if (version !== VERSION) throw new Error(`tiles: tile version ${version}, the reader wants ${VERSION}`);
  const d = dv.getUint8(6), flags = dv.getUint8(7), i = dv.getInt32(8, true), j = dv.getInt32(12, true), kMin = dv.getInt32(16, true);
  const hStep = dv.getFloat32(20, true), cells = dv.getUint16(24, true), apron = dv.getUint8(26), key = `tile ${d}/${i}/${j}`;
  if (hStep !== Math.fround(grid.hStep)) throw new Error(`tiles: ${key}: hStep ${+hStep.toPrecision(6)}, the manifest says ${grid.hStep}`);
  if (cells !== grid.cells || apron !== grid.apron) throw new Error(`tiles: ${key}: cells ${cells} and apron ${apron}, the manifest says cells ${grid.cells} and apron ${grid.apron}`);
  const wide = (flags & WIDE) !== 0, S = tileSamples(grid), L = layout(S, wide);
  if (ab.byteLength !== L.bytes) throw new Error(`tiles: ${key}: ${ab.byteLength} bytes, a v5 tile of this grid has ${L.bytes}`);
  const A = wide ? Uint32Array : Uint16Array, none = wide ? 0xffffffff : 0xffff, n = L.n, step = grid.hStep;
  const Hq = new A(ab, L.H, n), Wq = new A(ab, L.W, n), height = new Float32Array(n), water = new Float32Array(n);
  for (let k = 0; k < n; k++) { height[k] = (kMin + Hq[k]) * step; water[k] = Wq[k] === none ? NaN : (kMin + Wq[k]) * step; }
  const C = new Int16Array(ab, L.C, n), coast = new Float32Array(n);
  for (let k = 0; k < n; k++) coast[k] = C[k] * COAST_UNIT;
  return {
    d, i, j, kMin, wet: (flags & WET) !== 0, wide, height, water,
    splat: new Uint8Array(ab, L.SP, n * 3).slice(), material: new Uint8Array(ab, L.M, n).slice(), coast,
    phase: new Float32Array(ab.slice(L.P, L.P + n * 4)), slope: new Uint8Array(ab, L.SL, n).slice(),
  };
}
