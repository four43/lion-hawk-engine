// Bundled by test/kits/terrain-tiles-view-e2e.test.mjs: the tiled terrain view in real WebGL2 (SwiftShader).
import * as THREE from 'three';
import { encodeTile, tileSamples, createTileSource } from '../../src/kits/terrain/tiles/index.js';
import { createTiledTerrainView } from '../../src/kits/terrain/tiles/view.js';
import { emptyLibrary } from '../../src/kits/terrain/tiles/library.js';

const M = { version: 5, half: 2048, cells: 16, apron: 2, rootSpacing: 64, hStep: 0.01, bakedDepths: 3, depths: 6, seaLevel: 0, materials: ['grass', 'gravel'] };
const height = (x, z) => 20 + 30 * Math.sin(x * 0.011) * Math.cos(z * 0.009) + 8 * Math.sin(x * 0.05 + z * 0.03);
const lake = (x, z) => (Math.hypot(x - 150, z - 150) < 90 ? 45 : NaN);
function tile(d, i, j) {
  const S = tileSamples(M), s = M.rootSpacing / 2 ** d, T = M.cells * s, x0 = -M.half + i * T, z0 = -M.half + j * T;
  const H = new Float64Array(S * S), W = new Float64Array(S * S), mat = new Uint8Array(S * S), sp = new Uint8Array(S * S * 3);
  for (let l = 0; l < S; l++) for (let k = 0; k < S; k++) {
    const x = x0 + (k - M.apron) * s, z = z0 + (l - M.apron) * s, q = l * S + k;
    H[q] = height(x, z); W[q] = lake(x, z); mat[q] = x < 0 ? 0 : 1; sp[q * 3] = x < 0 ? 0 : 1;
  }
  return encodeTile({ d, i, j, height: H, water: W, splat: sp, material: mat }, M);
}

// a two-layer library of mean colours (no textures): enough for the painting's kinds and cliff layer
function meanLibrary() {
  const lib = emptyLibrary();
  lib.layers = [{ index: 0, name: 'grass' }, { index: 1, name: 'gravel' }];
  lib.uniforms.uLibMean.value[0].set(0.22, 0.36, 0.12); lib.uniforms.uLibMean.value[1].set(0.45, 0.43, 0.40);
  return lib;
}

window.lhTiled = async ({ size = 128, pos, look, frames = 400, overlay = false, painting = false }) => {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; document.body.append(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(size, size, false); renderer.setClearColor(0xff00ff);
  const errors = [];
  renderer.debug.onShaderError = (gl, program, vs, fs) => errors.push(`${gl.getProgramInfoLog(program)}\n${gl.getShaderInfoLog(vs)}\n${gl.getShaderInfoLog(fs)}`.trim());
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 1, 1e5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(-1, 2, -1); scene.add(sun);
  camera.position.set(...pos); camera.lookAt(...look); camera.updateMatrixWorld();
  const view = createTiledTerrainView({ source: createTileSource({ manifest: M, generate: tile, cache: 1024 }), renderer, layers: 256, thermal: false,
    library: meanLibrary(), ...(painting && { painting: { kinds: { 0: 'plants', 1: 'rock' }, cliffLayer: 1, relief: 1, fill: 2, canopyFrom: 0 } }) });
  scene.add(view.group);
  if (overlay) { const t = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1); t.needsUpdate = true; view.setOverlay(t, { x0: -M.half, z0: -M.half, size: 2 * M.half }); }
  let last = -1, still = 0;
  for (let k = 0; k < frames && still < 5; k++) {
    view.update(camera, 1 / 60); renderer.render(scene, camera);
    await new Promise(r => setTimeout(r, 0));
    const s = view.stats(); still = s.loading === 0 && s.ready === last ? still + 1 : 0; last = s.ready;
  }
  view.update(camera, 1 / 60); renderer.render(scene, camera);
  const gl = renderer.getContext(), px = new Uint8Array(size * size * 4);
  gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let holes = 0, holesLow = 0, blue = 0, red = 0, sum = 0;
  for (let p = 0; p < px.length; p++) sum = (sum * 31 + px[p]) >>> 0;
  for (let p = 0; p < px.length; p += 4) {
    if (px[p] === 255 && px[p + 1] === 0 && px[p + 2] === 255) { holes++; if (p / 4 < size * size * 0.4) holesLow++; } // rows from the bottom
    else if (px[p + 2] > px[p] + 20) blue++;
    else if (px[p] > 2 * px[p + 1] + 20 && px[p] > 2 * px[p + 2] + 20) red++;
  }
  const stats = view.stats();
  view.dispose(); renderer.dispose(); canvas.remove();
  return { errors, holes, holesLow, blue, red, sum, drawn: stats.drawn, stats };
};
