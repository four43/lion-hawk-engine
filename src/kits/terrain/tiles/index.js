// lion-hawk/kits/terrain/tiles: what a game's bake, server or loader needs for tiled ground ([W-1]–[W-3]).
// createTiledTerrain itself is in lion-hawk/kits/terrain.
export { encodeTile, decodeTile, tileSamples, VERSION } from './format.js';
export { checkManifest, tileSize, tilesPerSide } from './grid.js';
export { createTileSource } from './source.js';
export { createRing } from './ring.js';
