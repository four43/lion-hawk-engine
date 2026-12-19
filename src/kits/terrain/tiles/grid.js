// [W-1] The world's tile grid, from its manifest (pure, sim-safe): a tile at depth d is `cells` cells of
// rootSpacing / 2^d metres a side, and the world is tilesPerSide(d) tiles a side from (−half, −half).
export const tileSize = (m, d) => m.cells * (m.rootSpacing / 2 ** d);
export const tilesPerSide = (m, d) => Math.ceil((2 * m.half) / tileSize(m, d));

export function checkManifest(m) {
  const fail = s => { throw new Error(`tiles: manifest ${s}`); };
  if (!m || typeof m !== 'object') fail('is missing');
  if (!Number.isInteger(m.cells) || m.cells < 1 || (m.cells & (m.cells - 1)) !== 0) throw new Error(`tiles: cells must be a power of two (got ${m.cells})`);
  for (const k of ['half', 'rootSpacing', 'hStep']) if (!(m[k] > 0) || !Number.isFinite(m[k])) fail(`${k} must be a positive number (got ${m[k]})`);
  if (!Number.isInteger(m.apron) || m.apron < 0) fail(`apron must be an integer >= 0 (got ${m.apron})`);
  if (!Number.isInteger(m.bakedDepths) || m.bakedDepths < 0) fail(`bakedDepths must be an integer >= 0 (got ${m.bakedDepths})`);
  if (m.depths !== undefined && !(Number.isInteger(m.depths) && m.depths >= m.bakedDepths)) fail(`depths must be an integer >= bakedDepths (got ${m.depths})`);
  if (m.seaLevel !== undefined && !Number.isFinite(m.seaLevel)) fail(`seaLevel must be finite (got ${m.seaLevel})`);
  if (m.materials !== undefined && !(Array.isArray(m.materials) && m.materials.every(s => typeof s === 'string'))) fail('materials must be an array of registry ids');
  return m;
}

