// [V-1]–[V-6] The tiled terrain view (lion-hawk/kits/terrain/tiles/view): a [W-1] tiled world drawn with CDLOD, ported
// from flight-sim's viewer (world_hd/terrain.js, stream.js, atlas.js) and made general over the world's grid.
//
// One shared grid of cells / 2 cells with a skirt ring is drawn instanced, once per selected node, and displaced in the
// vertex shader from a height atlas (one texture layer per resident tile) with texelFetch. Instance origins are
// camera-relative float32 (the mesh sits at the camera's x, z, so three's float64 model-view cancels the large part).
// CDLOD morph slides odd vertices onto even ones over the last 30 % of each node's band and blends the height toward
// the parent tile's, so at the band's end a node is exactly its parent level's surface and the seam to a coarser
// neighbour closes; the skirt drops 2 cells to hide the cracks left meanwhile. Colour is the splat shading: each
// sample's two material layers and B's share, the three strongest of the four around a fragment, height-blended (or
// cut, for man-made edges) from the material library near the camera and mean colours far away.
//
// createTiledTerrainView({ source, manifest, renderer, library?, layers = 256, sse = 3.5, maxDepth, inFlight = 6,
//   ex = 1, water = true, envMap = null, targetMs = 1000 / 60, thermal = true, retryMs = 8000, painting?, shore = false })
//   → { group, update(camera, dt, frameMs?), heightAt(x, z), sample(x, z), atlas, setSource(source), setOverlay(texture, box),
//       setExaggeration(ex), setWireframe(on), stats(), dispose() }
// setSource swaps in a source over the same grid (an edited or still-generating world): resident tiles keep drawing and
// are fetched again from it, drawn tiles first and coarse before fine, each replaced in its slot when it lands, so the
// change streams in without a hole or a flash. setOverlay colours the ground from a world-space texture instead of the
// splat (null: the splat again): texel (i, j) of an n × n texture covers box.x0 + i · box.size / n onward in x, and the
// same from box.z0 in z (rows from z0, no flip).
// source is a [W-2] tile source (url, dir or generate); a tile that failed is asked for again after retryMs. Water (interim, until part 3) is the tiles' water level drawn
// flat and coloured by depth. painting ([V-8], painting.js) swaps the plain splat shading for the painted ground.
import * as THREE from 'three';
import { checkManifest, tilesPerSide } from './grid.js';
import { tileSamples } from './format.js';
import { nodeGrid, selectNodes, thermalStep } from './select.js';
import { LIB_GLSL, emptyLibrary } from './library.js';
import { paintingProgram, paintVertPars, paintVert, paintFrag, paintBump, paintFill } from './painting.js';

export { loadMaterialLibrary, emptyLibrary, decodePNG } from './library.js';
export { nodeGrid, selectNodes } from './select.js';

const fail = m => { throw new Error(`terrain view: ${m}`); };
const NONE = -1e30, K_MOTION = 0.5, LOOK_AHEAD = 4, FULL_RETRY_MS = 1000;
// THRASH_FRAMES: an arriving tile taking the slot of one used this recently counts as thrash (stats().thrash, over the
// last second): the atlas is too small for what is wanted, and the drawn nodes flip between levels; give it more layers.
// VEL_TAU: the camera velocity is smoothed over this many seconds, so a frame's uneven step does not flip nodes between
// levels.
const THRASH_FRAMES = 30, VEL_TAU = 0.25, TELEPORT = 500, DT_MIN = 1 / 240, DT_MAX = 1 / 30;   // TELEPORT: m in one frame, a jump, not motion
const NEAR = 2000, FAR = 4000, BLEND_DEPTH = 0.2; // texture → mean-colour fade (m); height-blend depth

// Slots by least-recent use. touch(key, frame) stamps a slot; pin(frame) declares the current frame, and a slot stamped
// with it is never evicted, so a tile drawn this frame cannot lose its layer to one arriving between frames. alloc()
// returns −1 when every slot is pinned; onEvict(key) is told whose slot was taken, and lastAge is how many frames ago
// the evicted slot was last used (Infinity when it was empty): a small one means the atlas is thrashing.
export class SlotLRU {
  constructor(n) { this.n = n; this.lastAge = Infinity; this.keyOf = new Array(n).fill(null); this.used = new Float64Array(n).fill(-1); this.slotOf = new Map(); this.frame = -Infinity; this.onEvict = null; }
  get size() { return this.slotOf.size; }
  get(key) { return this.slotOf.get(key); }
  touch(key, frame) { const s = this.slotOf.get(key); if (s !== undefined) this.used[s] = frame; }
  pin(frame) { this.frame = frame; }
  alloc(key) {
    const had = this.slotOf.get(key);
    if (had !== undefined) { this.used[had] = this.frame; return had; }
    let best = -1, bestUsed = Infinity;
    for (let s = 0; s < this.n; s++) {
      if (this.keyOf[s] === null) { best = s; break; }
      if (this.used[s] < bestUsed && this.used[s] !== this.frame) { best = s; bestUsed = this.used[s]; }
    }
    if (best < 0) return -1;
    const old = this.keyOf[best];
    this.lastAge = old !== null ? this.frame - this.used[best] : Infinity;
    if (old !== null) { this.slotOf.delete(old); this.onEvict?.(old); }
    this.keyOf[best] = key; this.slotOf.set(key, best); this.used[best] = this.frame;
    return best;
  }
}

// The grid shared by every node: (gx, skirt, gz) for the (N + 1)² grid, then its border ring again with skirt = 1. Skirt
// strips are indexed with both windings, so they are never back-face culled from whichever side a gap is seen.
export function nodeGeometry(nodeCells) {
  const N = nodeCells + 1, pos = new Float32Array((N * N + 4 * N) * 3), idx = [];
  for (let l = 0; l < N; l++) for (let k = 0; k < N; k++) pos.set([k, 0, l], (l * N + k) * 3);
  for (let l = 0; l < N - 1; l++) for (let k = 0; k < N - 1; k++) {
    const a = l * N + k, b = a + N, c = a + 1, d = b + 1;
    idx.push(a, b, c, c, b, d);
  }
  const surface = idx.length;
  [k => k, k => (N - 1) * N + k, k => k * N, k => k * N + N - 1].forEach((e, n) => {
    const base = N * N + n * N;
    for (let k = 0; k < N; k++) { const v = e(k); pos.set([pos[v * 3], 1, pos[v * 3 + 2]], (base + k) * 3); }
    for (let k = 0; k < N - 1; k++) { const a = e(k), b = e(k + 1), c = base + k, d = base + k + 1; idx.push(a, c, b, b, c, d, a, b, c, b, d, c); }
  });
  // three switches a Lambert mesh without a normal attribute to flat shading; the shader computes the real one.
  const nrm = new Float32Array(pos.length); for (let q = 1; q < nrm.length; q += 3) nrm[q] = 1;
  return { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nrm, 3), index: new THREE.BufferAttribute(new Uint32Array(idx), 1), surface };
}

function arrayTex(data, S, layers, format, type, internalFormat) {
  const t = new THREE.DataArrayTexture(data, S, S, layers);
  t.format = format; t.type = type; t.internalFormat = internalFormat;
  t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

// The vertex GLSL shared by the ground and the water: the atlas reads and the morph.
const vertPars = ({ S, A, NODE }) => /* glsl */`
uniform highp sampler2DArray uH, uW;
uniform float uEx;
attribute vec4 iNode; attribute vec4 iTex; attribute vec4 iPar; attribute vec4 iMorph;
varying vec3 vWPos, vWNrm; varying vec2 vLoc; flat varying float vLayer;
float hBil(float layer, vec2 t) {
  ivec2 a = clamp(ivec2(floor(t)), ivec2(0), ivec2(${S - 2})); vec2 f = t - vec2(a); int L = int(layer);
  float h00 = texelFetch(uH, ivec3(a, L), 0).r, h10 = texelFetch(uH, ivec3(a + ivec2(1, 0), L), 0).r;
  float h01 = texelFetch(uH, ivec3(a + ivec2(0, 1), L), 0).r, h11 = texelFetch(uH, ivec3(a + ivec2(1, 1), L), 0).r;
  return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
}
// iPar = (parent slot, grandparent slot, ni & 7, nj & 7): the node is (ni & 3) · ${NODE / 2} cells into its parent tile and
// (ni & 7) · ${NODE / 4} into its grandparent tile.
float hGrid(vec2 g) { return hBil(iTex.x, vec2(${A}.0) + iTex.yz + g); }
float hParent(vec2 g) { return hBil(iPar.x, vec2(${A}.0) + mod(iPar.zw, 4.0) * ${NODE / 2}.0 + g * 0.5); }
float hGrand(vec2 g) { return hBil(iPar.y, vec2(${A}.0) + iPar.zw * ${NODE / 4}.0 + g * 0.25); }
// Own heights blended toward the parent level's by k, the parent level blended toward the grandparent's by k2 exactly
// as a coarser neighbour draws it; k = 1 is the parent's surface bit for bit, so the seam to it closes.
float hBlend(vec2 g, float k, float k2) {
  float hp = k > 0.0 ? (k2 >= 1.0 ? hGrand(g) : k2 > 0.0 ? mix(hParent(g), hGrand(g), k2) : hParent(g)) : 0.0;
  return k >= 1.0 ? hp : k > 0.0 ? mix(hGrid(g), hp, k) : hGrid(g);
}
`;
// three's Lambert vertex shader computes the normal (beginnormal_vertex) before the position (begin_vertex), so the morph
// is worked out in the first. Two levels: a node's far corner can lie past its own band, where it is fully morphed onto
// the parent grid, and its coarser neighbour there can already be morphing toward the grandparent (iMorph.zw).
const vertNormal = ({ NODE }) => /* glsl */`
float cell = iNode.z / ${NODE}.0;
vec2 g = position.xz;
vec2 p0 = iNode.xy + g * cell;
float d0 = length(vec3(p0.x, hGrid(g) * uEx - cameraPosition.y, p0.y));
float k = iPar.x < 0.0 ? 0.0 : clamp((d0 - iMorph.x) / max(iMorph.y - iMorph.x, 1.0), 0.0, 1.0);
vec2 gm = g - fract(g * 0.5) * 2.0 * k;
float k2 = 0.0;
if (k >= 1.0 && iPar.y >= 0.0) {
  vec2 pp = iNode.xy + gm * cell;
  float dp = length(vec3(pp.x, hParent(gm) * uEx - cameraPosition.y, pp.y));
  k2 = clamp((dp - iMorph.z) / max(iMorph.w - iMorph.z, 1.0), 0.0, 1.0);
  vec2 pg = gm * 0.5;
  gm = 2.0 * (pg - fract(pg * 0.5) * 2.0 * k2);
}
float h = hBlend(gm, k, k2) - position.y * 2.0 * cell;
float st = (1.0 + k) * (1.0 + k2);
float hl = hBlend(gm - vec2(st, 0.0), k, k2), hr = hBlend(gm + vec2(st, 0.0), k, k2), hu = hBlend(gm - vec2(0.0, st), k, k2), hd = hBlend(gm + vec2(0.0, st), k, k2);
vec3 objectNormal = normalize(vec3(-(hr - hl) * uEx / (2.0 * st * cell), 1.0, -(hd - hu) * uEx / (2.0 * st * cell)));
`;
const vertPosition = ({ A }) => /* glsl */`
vec3 transformed = vec3(iNode.x + gm.x * cell, h * uEx, iNode.y + gm.y * cell);
vLoc = vec2(${A}.0) + iTex.yz + gm;
vLayer = iTex.x;
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWNrm = objectNormal;
`;

// The splat shading: the four samples around the fragment, their three strongest layers, the sharp cut for man-made edges,
// height blending near and mean colours far.
const groundFrag = ({ S }) => /* glsl */`
  uniform highp usampler2DArray uSplat;
  uniform sampler2D uOverlay;
  uniform vec4 uOverlayBox; // x0, z0, size, on
  varying vec2 vLoc;
  varying vec3 vWPos, vWNrm;
  flat varying float vLayer;
  vec3 terrainColour() {
    if (uOverlayBox.w > 0.5) return texture(uOverlay, (vWPos.xz - uOverlayBox.xy) / uOverlayBox.z).rgb;
    vec2 f = fract(vLoc);
    ivec2 i0 = clamp(ivec2(floor(vLoc)), ivec2(0), ivec2(${S - 2}));
    int id[8]; float wt[8];
    for (int c = 0; c < 4; c++) {
      ivec2 o = ivec2(c & 1, c >> 1);
      uvec4 s = texelFetch(uSplat, ivec3(i0 + o, int(vLayer)), 0);
      float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y), share = float(s.z) / 255.0;
      id[c * 2] = int(s.x); wt[c * 2] = w * (1.0 - share);
      id[c * 2 + 1] = int(s.y); wt[c * 2 + 1] = w * share;
    }
    for (int a = 1; a < 8; a++) for (int b = 0; b < a; b++) if (id[a] == id[b] && wt[a] > 0.0) { wt[b] += wt[a]; wt[a] = 0.0; }
    int L[3]; float W[3];
    for (int k = 0; k < 3; k++) {
      int best = 0; float bw = -1.0;
      for (int a = 0; a < 8; a++) if (wt[a] > bw) { bw = wt[a]; best = a; }
      L[k] = id[best]; W[k] = max(bw, 0.0); wt[best] = -1.0;
    }
    float ws = W[0] + W[1] + W[2];
    W[0] /= ws; W[1] /= ws; W[2] /= ws;
    float d = W[0] - W[1], cut = clamp(0.5 + 0.5 * d / max(fwidth(d), 1e-4), 0.0, 1.0);
    bool sharp = W[1] > 0.001 && max(uLibSharp[L[0]], uLibSharp[L[1]]) > 0.5;
    vec3 meanC = sharp ? mix(uLibMean[L[1]], uLibMean[L[0]], cut) : W[0] * uLibMean[L[0]] + W[1] * uLibMean[L[1]] + W[2] * uLibMean[L[2]];
    vec3 gx = dFdx(vWPos), gy = dFdy(vWPos);
    float near = uLibOn * (1.0 - smoothstep(${NEAR.toFixed(1)}, ${FAR.toFixed(1)}, length(vViewPosition)));
    if (near < 0.001) return meanC;
    vec3 n = normalize(vWNrm);
    vec4 t0 = libSample(L[0], vWPos, n, gx, gy);
    vec4 t1 = W[1] > 0.01 || sharp ? libSample(L[1], vWPos, n, gx, gy) : vec4(0.0);
    if (sharp) return mix(meanC, mix(t1.rgb, t0.rgb, cut), near);
    vec4 t2 = W[2] > 0.01 ? libSample(L[2], vWPos, n, gx, gy) : vec4(0.0);
    float h0 = W[0] + t0.a, h1 = W[1] > 0.01 ? W[1] + t1.a : -9.0, h2 = W[2] > 0.01 ? W[2] + t2.a : -9.0;
    float top = max(h0, max(h1, h2)) - ${BLEND_DEPTH};
    float b0 = max(h0 - top, 0.0), b1 = max(h1 - top, 0.0), b2 = max(h2 - top, 0.0);
    return mix(meanC, (b0 * t0.rgb + b1 * t1.rgb + b2 * t2.rgb) / (b0 + b1 + b2), near);
  }
`;

// Water (interim, until part 3): the tile's water level, where a sample is dry taking the highest wet one of the four
// around it, so the plane runs under the shore and the ground decides the shoreline. Coloured by depth: clear turquoise
// over the shallows to navy offshore; fresh water (above sea level) dark and peaty within a metre or two.
const waterVert = ({ S, A, NODE }) => /* glsl */`
float cell = iNode.z / ${NODE}.0;
vec2 gm = position.xz;
vec2 t = vec2(${A}.0) + iTex.yz + gm;
ivec2 a = clamp(ivec2(floor(t)), ivec2(0), ivec2(${S - 2})); vec2 f = t - vec2(a); int Lw = int(iTex.x);
float w00 = texelFetch(uW, ivec3(a, Lw), 0).r, w10 = texelFetch(uW, ivec3(a + ivec2(1, 0), Lw), 0).r;
float w01 = texelFetch(uW, ivec3(a + ivec2(0, 1), Lw), 0).r, w11 = texelFetch(uW, ivec3(a + ivec2(1, 1), Lw), 0).r;
float wm = max(max(w00, w10), max(w01, w11));
vDry = wm < -1e29 ? 1.0 : 0.0;
w00 = w00 < -1e29 ? wm : w00; w10 = w10 < -1e29 ? wm : w10; w01 = w01 < -1e29 ? wm : w01; w11 = w11 < -1e29 ? wm : w11;
float h = mix(mix(w00, w10, f.x), mix(w01, w11, f.x), f.y);
vDepth = h - hGrid(gm);
vFresh = h > uSea + 0.5 ? 1.0 : 0.0;
vec3 objectNormal = vec3(0.0, 1.0, 0.0);
`;
const waterPos = /* glsl */`
vec3 transformed = vec3(iNode.x + gm.x * cell, h * uEx, iNode.y + gm.y * cell);
`;
const waterFrag = /* glsl */`
varying float vDepth, vDry, vFresh;
vec4 ramp(float d, bool fresh) {
  vec4 c;
  if (fresh) {
    c = d < 0.6 ? mix(vec4(0.30, 0.40, 0.36, 0.0), vec4(0.20, 0.32, 0.32, 0.55), d / 0.6)
      : d < 2.0 ? mix(vec4(0.20, 0.32, 0.32, 0.55), vec4(0.10, 0.22, 0.26, 0.82), (d - 0.6) / 1.4)
      : d < 8.0 ? mix(vec4(0.10, 0.22, 0.26, 0.82), vec4(0.05, 0.14, 0.19, 0.93), (d - 2.0) / 6.0)
      : mix(vec4(0.05, 0.14, 0.19, 0.93), vec4(0.03, 0.08, 0.12, 0.97), clamp((d - 8.0) / 192.0, 0.0, 1.0));
  } else {
    c = d < 1.0 ? mix(vec4(0.60, 0.88, 0.84, 0.0), vec4(0.36, 0.82, 0.80, 0.30), d)
      : d < 4.0 ? mix(vec4(0.36, 0.82, 0.80, 0.30), vec4(0.12, 0.64, 0.68, 0.52), (d - 1.0) / 3.0)
      : d < 15.0 ? mix(vec4(0.12, 0.64, 0.68, 0.52), vec4(0.04, 0.40, 0.54, 0.74), (d - 4.0) / 11.0)
      : d < 50.0 ? mix(vec4(0.04, 0.40, 0.54, 0.74), vec4(0.03, 0.19, 0.38, 0.88), (d - 15.0) / 35.0)
      : mix(vec4(0.03, 0.19, 0.38, 0.88), vec4(0.02, 0.08, 0.21, 0.95), clamp((d - 50.0) / 150.0, 0.0, 1.0));
  }
  return vec4(pow(c.rgb, vec3(2.2)), c.a);
}
`;

// prog: paintingProgram's result ([V-8]), or null for the plain splat shading (the same program as without painting).
function groundMaterial(uniforms, consts, prog = null) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  if (prog) { m.defines = { ...prog.defines }; Object.assign(uniforms, prog.uniforms); }
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + vertPars(consts) + (prog ? paintVertPars(consts) : ''))
      .replace('#include <beginnormal_vertex>', vertNormal(consts))
      .replace('#include <begin_vertex>', vertPosition(consts) + (prog ? paintVert(consts) : ''));
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', LIB_GLSL + (prog ? paintFrag(consts) : groundFrag(consts)) + '\nvoid main() {')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= terrainColour();');
    if (prog) sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + paintBump)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + paintFill);
  };
  m.customProgramCacheKey = () => `lh-tiled-ground-${consts.S}-${consts.A}-${consts.NODE}${prog ? '-' + prog.key : ''}`;
  return m;
}

function waterMaterial(uniforms, consts, envMap) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0, envMap, envMapIntensity: 0.9, transparent: true, depthWrite: false });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + vertPars(consts) + 'uniform float uSea;\nvarying float vDepth, vDry, vFresh;')
      .replace('#include <beginnormal_vertex>', waterVert(consts))
      .replace('#include <begin_vertex>', waterPos);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + waterFrag)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vDry > 0.5 || vDepth <= 0.0) discard;
        vec4 wc = ramp(vDepth, vFresh > 0.5);
        diffuseColor.rgb *= wc.rgb; diffuseColor.a *= wc.a;`)
      .replace('#include <opaque_fragment>', `
        float fres = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 5.0);
        diffuseColor.a = mix(diffuseColor.a, 1.0, fres * 0.85);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `lh-tiled-water-${consts.S}-${consts.A}-${consts.NODE}`;
  return m;
}

const ATTRS = ['iNode', 'iTex', 'iPar', 'iMorph'];

export function createTiledTerrainView(opts = {}) {
  let { source } = opts;
  const { renderer, library = null, layers = 256, sse = 3.5, inFlight = 6, water = true, envMap = null,
    targetMs = 1000 / 60, thermal: thermalOn = true, retryMs = 8000 } = opts;
  const manifest = checkManifest(opts.manifest ?? source?.manifest);
  if (typeof source?.load !== 'function') fail('pass a tile source (createTileSource)');
  if (manifest.cells < 8) fail(`cells must be at least 8 for the CDLOD node grid (got ${manifest.cells})`);
  const maxDepth = opts.maxDepth ?? (manifest.depths ?? manifest.bakedDepths) - 1;
  if (!(Number.isInteger(maxDepth) && maxDepth >= 0)) fail(`maxDepth must be an integer >= 0 (got ${maxDepth})`);
  const grid = nodeGrid(manifest), S = tileSamples(manifest), A = manifest.apron, NODE = grid.nodeCells, LAYER = S * S;
  const consts = { S, A, NODE };
  const paint = paintingProgram(opts.painting, library ?? emptyLibrary()); // throws before any GPU work
  const gl = renderer?.getContext?.(), maxLayers = gl?.getParameter?.(gl.MAX_ARRAY_TEXTURE_LAYERS) || 256;
  const nLayers = Math.max(1, Math.min(layers, maxLayers));
  const H = arrayTex(new Float32Array(LAYER * nLayers), S, nLayers, THREE.RedFormat, THREE.FloatType, 'R32F');
  const Wt = arrayTex(new Float32Array(LAYER * nLayers).fill(NONE), S, nLayers, THREE.RedFormat, THREE.FloatType, 'R32F');
  const SP = arrayTex(new Uint8Array(LAYER * 4 * nLayers), S, nLayers, THREE.RGBAIntegerFormat, THREE.UnsignedByteType, 'RGBA8UI');
  // the tiles' shore channels, for a game's own water: only with shore: true (about 43 % more memory a layer)
  const shore = !!opts.shore;
  const CO = shore ? arrayTex(new Float32Array(LAYER * nLayers), S, nLayers, THREE.RedFormat, THREE.FloatType, 'R32F') : null;
  const PH = shore ? arrayTex(new Float32Array(LAYER * nLayers).fill(NONE), S, nLayers, THREE.RedFormat, THREE.FloatType, 'R32F') : null;
  const SL = shore ? arrayTex(new Uint8Array(LAYER * nLayers), S, nLayers, THREE.RedIntegerFormat, THREE.UnsignedByteType, 'R8UI') : null;
  const TEXS = shore ? [H, Wt, SP, CO, PH, SL] : [H, Wt, SP];
  const lru = new SlotLRU(nLayers), tiles = new Map(), subs = new Set(), ORG = [0, 0];
  const lib = library ?? emptyLibrary(), blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
  const uniforms = { ...lib.uniforms, uH: { value: H }, uW: { value: Wt }, uSplat: { value: SP }, uEx: { value: opts.ex ?? 1 }, uSea: { value: manifest.seaLevel ?? 0 },
    uOverlay: { value: blank }, uOverlayBox: { value: new THREE.Vector4(0, 0, 1, 0) } };
  const key = (d, i, j) => `${d}/${i}/${j}`;
  lru.onEvict = k => { const r = tiles.get(k); if (r) { r.state = 'none'; r.slot = -1; } };

  // Instances: one geometry and attribute set; the ground and the water draw the same nodes.
  const geo = nodeGeometry(NODE), group = new THREE.Group(); group.name = 'tiled-terrain';
  const inst = new THREE.InstancedBufferGeometry();
  inst.setAttribute('position', geo.position); inst.setAttribute('normal', geo.normal); inst.setIndex(geo.index);
  const winst = new THREE.InstancedBufferGeometry();
  winst.setAttribute('position', geo.position); winst.setAttribute('normal', geo.normal); winst.setIndex(geo.index); winst.setDrawRange(0, geo.surface);
  let cap = 0, count = 0;
  const attrs = {};
  const alloc = n => {
    const old = cap ? { ...attrs } : null;
    cap = n;
    for (const a of ATTRS) {
      attrs[a] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); attrs[a].setUsage(THREE.DynamicDrawUsage);
      if (old) attrs[a].array.set(old[a].array);
      inst.setAttribute(a, attrs[a]); winst.setAttribute(a, attrs[a]);
    }
  };
  alloc(512);
  const ground = new THREE.Mesh(inst, groundMaterial(uniforms, consts, paint));
  ground.frustumCulled = false; ground.receiveShadow = true; ground.name = 'tiled-ground';
  const sea = new THREE.Mesh(winst, waterMaterial(uniforms, consts, envMap));
  sea.frustumCulled = false; sea.renderOrder = 1; sea.name = 'tiled-water'; sea.visible = false;
  group.add(ground); if (water) group.add(sea);

  // ---- streaming ----
  let frame = 0, thermal = 1, frameEma = targetMs, dtSel = 1 / 60, refined = null, loading = 0, queue = [], draw = [], prev = null, disposed = false, ver = 0, refreshes = 0;
  const rawVel = new THREE.Vector3(), thrashAt = [];
  const vel = new THREE.Vector3(), frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), box3 = new THREE.Box3(), size = new THREE.Vector2(), viewDir = new THREE.Vector3();
  const rec = (d, i, j) => {
    const k = key(d, i, j);
    let r = tiles.get(k);
    if (!r) tiles.set(k, (r = { key: k, d, i, j, state: 'none', slot: -1, minH: NaN, maxH: NaN, retryAt: 0, error: null, ver: -1, refreshing: false }));
    return r;
  };
  const ready = (d, i, j) => tiles.get(key(d, i, j))?.state === 'ready';
  // A node's vertical extent: its tile's, else its nearest known ancestor's, else a wide default.
  const bounds = (d, ni, nj) => {
    const ex = uniforms.uEx.value;
    for (let dd = d, i = ni >> 1, j = nj >> 1; dd >= 0; dd--, i >>= 1, j >>= 1) {
      const r = tiles.get(key(dd, i, j));
      if (r && !Number.isNaN(r.minH)) return [r.minH * ex, r.maxH * ex];
    }
    return [-1000 * ex, 9000 * ex];
  };
  // A tile from source version v. A refresh lands in the slot the tile already has.
  const arrive = (r, t, v) => {
    loading--;
    if (disposed) return;
    const refresh = r.refreshing; r.refreshing = false; r.ver = v;
    if (refresh) refreshes++;
    if (t === null) { r.state = 'empty'; return; } // open sea / not baked: never drawn, its parent keeps drawing
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < LAYER; k++) { const h = t.height[k], w = t.water[k]; if (h < lo) lo = h; if (h > hi) hi = h; if (w === w) { if (w < lo) lo = w; if (w > hi) hi = w; } }
    r.minH = lo; r.maxH = hi;
    const slot = refresh && r.state === 'ready' ? r.slot : lru.alloc(r.key);
    if (slot >= 0 && !refresh && lru.lastAge <= THRASH_FRAMES) thrashAt.push(performance.now());
    if (slot < 0) { r.state = 'none'; r.retryAt = performance.now() + FULL_RETRY_MS; return; }
    const o = slot * LAYER, hd = H.image.data, wd = Wt.image.data, sd = SP.image.data;
    hd.set(t.height, o);
    for (let k = 0; k < LAYER; k++) { const w = t.water[k]; wd[o + k] = w === w ? w : NONE; }
    for (let k = 0; k < LAYER; k++) { sd[(o + k) * 4] = t.splat[k * 3]; sd[(o + k) * 4 + 1] = t.splat[k * 3 + 1]; sd[(o + k) * 4 + 2] = t.splat[k * 3 + 2]; sd[(o + k) * 4 + 3] = t.material[k]; }
    if (shore) {
      CO.image.data.set(t.coast, o); SL.image.data.set(t.slope, o);
      const pd = PH.image.data;   // no phase is NONE on the GPU as water's is: GLSL's isnan is unreliable
      for (let k = 0; k < LAYER; k++) { const p = t.phase[k]; pd[o + k] = p === p ? p : NONE; }
    }
    for (const tex of TEXS) { tex.addLayerUpdate(slot); tex.needsUpdate = true; }
    r.slot = slot; r.state = 'ready'; r.error = null;
    for (const fn of subs) fn(t, r.d, r.i, r.j);
  };
  const pump = () => {
    const now = performance.now();
    for (const w of queue) {
      if (loading >= inFlight) break;
      const r = rec(w.d, w.i, w.j), v = ver, src = source;
      if (r.state === 'ready' && r.ver !== v && !r.refreshing) {
        // stale: keep drawing it while the new one loads; a failure keeps the old one for this version
        r.refreshing = true; loading++;
        src.load(w.d, w.i, w.j).then(t => { arrive(r, t, v); pump(); },
          err => { loading--; r.refreshing = false; r.ver = v; r.error = err.message; });
      } else if ((r.state === 'error' || r.state === 'none') && now >= r.retryAt) {
        r.state = 'loading'; loading++;
        src.load(w.d, w.i, w.j).then(t => { arrive(r, t, v); pump(); },
          err => { loading--; r.state = 'error'; r.error = err.message; r.retryAt = performance.now() + retryMs; }); // asked for again from a later frame's pump, never from here (a tile failing at once would spin)
      }
    }
  };

  function update(camera, dt = 1 / 60, frameMs = dt * 1000) {
    const f = ++frame;
    lru.pin(f);
    const cam = camera.position;
    if (prev) { rawVel.subVectors(cam, prev).divideScalar(Math.max(dt, 1e-3)); if (rawVel.length() * Math.max(dt, 1e-3) > TELEPORT) vel.set(0, 0, 0); else vel.lerp(rawVel, 1 - Math.exp(-dt / VEL_TAU)); } else prev = new THREE.Vector3();
    prev.copy(cam);
    if (thermalOn) ({ thermal, ema: frameEma } = thermalStep(thermal, frameMs, targetMs, frameEma, dt)); else thermal = 1;
    // the motion blur term scales with the frame's length: a smoothed, clamped one, so one long frame does not coarsen
    // every depth at once for that frame (and refine it all again on the next)
    dtSel += (Math.min(DT_MAX, Math.max(DT_MIN, dt)) - dtSel) * (1 - Math.exp(-dt / VEL_TAU));
    const h = renderer ? renderer.getSize(size).y : 720;
    const K = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov ?? 50) / 2));
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const sel = selectNodes({
      grid, cam, vel, view: camera.getWorldDirection(viewDir), K, dt: dtSel, sseBase: sse, thermal, kMotion: K_MOTION, maxDepth, lookAhead: LOOK_AHEAD,
      ready, bounds, visible: b => { box3.min.set(b.x0, b.y0, b.z0); box3.max.set(b.x1, b.y1, b.z1); return frustum.intersectsBox(box3); }, refined,
    });
    refined = sel.refined;
    draw = [];
    const org = ORG;
    for (const n of sel.draw) {
      const r = tiles.get(key(n.d, n.ni >> 1, n.nj >> 1));
      if (r?.state !== 'ready') continue;
      n.slot = r.slot; n.ox = (n.ni & 1) * NODE; n.oz = (n.nj & 1) * NODE;
      const p = n.d > 0 ? tiles.get(key(n.d - 1, n.ni >> 2, n.nj >> 2)) : null, g = n.d > 1 ? tiles.get(key(n.d - 2, n.ni >> 3, n.nj >> 3)) : null;
      n.pslot = p?.state === 'ready' ? p.slot : -1; n.gslot = n.pslot >= 0 && g?.state === 'ready' ? g.slot : -1;
      // the atlas handle's names ([V-7]): the node's tile, its layer and its square in world metres
      n.i = n.ni >> 1; n.j = n.nj >> 1; n.layer = n.slot; n.size = grid.nodeSize(n.d);
      grid.nodeOrigin(n.d, n.ni, n.nj, org); n.x0 = org[0]; n.z0 = org[1];
      draw.push(n);
      for (let d = n.d, i = n.ni >> 1, j = n.nj >> 1; d >= 0; d--, i >>= 1, j >>= 1) lru.touch(key(d, i, j), f); // keep the drawn tile and its ancestors
    }
    for (const w of sel.want) if (ready(w.d, w.i, w.j)) lru.touch(key(w.d, w.i, w.j), f);
    // stale drawn tiles and the ancestors they morph toward go first, coarse before fine
    const stale = new Map();
    for (const n of draw) for (let d = n.d, i = n.ni >> 1, j = n.nj >> 1; d >= 0; d--, i >>= 1, j >>= 1) {
      const k = key(d, i, j), r = tiles.get(k);
      if (r?.state === 'ready' && r.ver !== ver && !stale.has(k)) stale.set(k, { d, i, j, priority: -1 + d * 1e-3 });
    }
    queue = stale.size ? [...stale.values()].sort((a, b) => a.priority - b.priority).concat(sel.want) : sel.want;
    pump();

    // instances
    if (draw.length > cap) alloc(Math.max(draw.length, cap * 2));
    const cx = cam.x, cz = cam.z;
    count = draw.length;
    for (let q = 0; q < count; q++) {
      const n = draw[q];
      attrs.iNode.array.set([n.x0 - cx, n.z0 - cz, n.size, n.d], q * 4);
      attrs.iTex.array.set([n.slot, n.ox, n.oz, 0], q * 4);
      attrs.iPar.array.set([n.pslot, n.gslot, n.ni & 7, n.nj & 7], q * 4);
      attrs.iMorph.array.set([n.morph[0], n.morph[1], n.pmorph[0], n.pmorph[1]], q * 4);
    }
    for (const a of ATTRS) { attrs[a].clearUpdateRanges(); attrs[a].addUpdateRange(0, count * 4); attrs[a].needsUpdate = true; }
    inst.instanceCount = winst.instanceCount = count;
    ground.visible = count > 0; sea.visible = water && count > 0;
    ground.position.set(cx, 0, cz); sea.position.set(cx, 0, cz);
    ground.updateMatrixWorld(); sea.updateMatrixWorld();
    return draw;
  }

  // The finest resident tile at (x, z), and the sample position in it.
  const finest = (x, z) => {
    for (let d = maxDepth; d >= 0; d--) {
      const T = manifest.cells * grid.spacing(d), i = Math.floor((x + manifest.half) / T), j = Math.floor((z + manifest.half) / T);
      const r = tiles.get(key(d, i, j));
      if (r?.state !== 'ready') continue;
      const s = grid.spacing(d), u = Math.min(S - 1.001, Math.max(0, (x + manifest.half - i * T) / s + A)), v = Math.min(S - 1.001, Math.max(0, (z + manifest.half - j * T) / s + A));
      return { r, d, u, v };
    }
    return null;
  };
  // sample(x, z) → { h, w, d, splat: [A, B, share 0..1], material, coast, phase, slope } from the finest resident tile
  // (h bilinear, the rest at the nearest sample; w null where dry; coast metres to the shoreline, positive in water;
  // phase NaN where the tile has none; its texture holds −1e30 there, as water's does), or null before any tile covers it. Heights are true metres.
  function sample(x, z) {
    const f = finest(x, z);
    if (!f) return null;
    const { r, d, u, v } = f, k = Math.floor(u), l = Math.floor(v), fu = u - k, fv = v - l, o = r.slot * LAYER, q = o + l * S + k, Hd = H.image.data;
    const h = (Hd[q] * (1 - fu) + Hd[q + 1] * fu) * (1 - fv) + (Hd[q + S] * (1 - fu) + Hd[q + S + 1] * fu) * fv;
    const n = o + Math.round(v) * S + Math.round(u), w = Wt.image.data[n], sp = SP.image.data;
    const s = { h, w: w > -1e29 ? w : null, d, splat: [sp[n * 4], sp[n * 4 + 1], sp[n * 4 + 2] / 255], material: manifest.materials?.[sp[n * 4 + 3]] ?? sp[n * 4 + 3] };
    if (shore) { s.coast = CO.image.data[n]; s.phase = PH.image.data[n] > NONE ? PH.image.data[n] : NaN; s.slope = SL.image.data[n]; }
    return s;
  }
  const heightAt = (x, z) => sample(x, z)?.h ?? null;

  function stats() {
    const drawn = new Array(maxDepth + 1).fill(0), readyPerDepth = new Array(maxDepth + 1).fill(0);
    for (const n of draw) drawn[n.d]++;
    let nReady = 0, error = 0, empty = 0, lastError = null;
    for (const r of tiles.values()) {
      if (r.state === 'ready') { nReady++; readyPerDepth[r.d]++; }
      else if (r.state === 'error') { error++; lastError = `${r.key}: ${r.error}`; }
      else if (r.state === 'empty') empty++;
    }
    let stale = 0; for (const r of tiles.values()) if (r.state === 'ready' && r.ver !== ver) stale++;
    while (thrashAt.length && thrashAt[0] < performance.now() - 1000) thrashAt.shift();
    return { frame, thermal, thrash: thrashAt.length, sse: sse * thermal, drawn, nodes: count, version: ver, stale, refreshes, readyPerDepth, ready: nReady, loading, error, lastError, empty, wanted: queue.length, slots: lru.size, slotsTotal: nLayers };
  }

  function setSource(s) {
    const m = s?.manifest;
    if (typeof s?.load !== 'function') fail('setSource needs a tile source');
    if (m && (m.half !== manifest.half || m.cells !== manifest.cells || m.apron !== manifest.apron || m.rootSpacing !== manifest.rootSpacing)) fail('setSource needs a source over the same grid (half, cells, apron, rootSpacing); make a new view for another world');
    source = s; ver++;
    for (const r of tiles.values()) if (r.state === 'empty' || r.state === 'error') { r.state = 'none'; r.retryAt = 0; }
  }
  function setOverlay(texture, box) {
    uniforms.uOverlay.value = texture ?? blank;
    if (texture) uniforms.uOverlayBox.value.set(box.x0, box.z0, box.size, 1); else uniforms.uOverlayBox.value.w = 0;
  }

  function dispose() {
    disposed = true;
    group.removeFromParent();
    for (const t of TEXS) t.dispose();
    subs.clear();
    inst.dispose(); winst.dispose(); ground.material.dispose(); sea.material.dispose();
    tiles.clear();
  }

  return {
    group, update, sample, heightAt, stats, dispose, manifest, grid,
    get exaggeration() { return uniforms.uEx.value; },
    setExaggeration(ex) { uniforms.uEx.value = ex; },
    setWireframe(on) { ground.material.wireframe = on; },
    setSource, setOverlay,
    tilesPerSide: d => tilesPerSide(manifest, d),
    // [V-7] the read-only atlas handle: the uploaded textures (one layer per resident tile), a tile's layer (−1 when not
    // resident), the nodes drawn this frame (the array update() returned, reused: read it, don't keep it), the grid,
    // and onTile(fn) → unsubscribe: fn(tile, d, i, j) for each tile as it lands from now on (the decoded tile is valid
    // during the call only; tiles resident before the call are not replayed)
    atlas: {
      textures: shore ? { height: H, water: Wt, splat: SP, coast: CO, phase: PH, slope: SL } : { height: H, water: Wt, splat: SP },
      layerOf: (d, i, j) => { const r = tiles.get(key(d, i, j)); return r?.state === 'ready' ? r.slot : -1; },
      drawn: () => draw,
      grid: manifest,
      onTile: fn => { subs.add(fn); return () => subs.delete(fn); },
    },
  };
}
