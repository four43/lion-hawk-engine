// [V-4] The ground material library for the tiled terrain view: N seamlessly tiling RGBA layers (alpha = blend height)
// in one sRGB DataArrayTexture, per-layer uniforms (repeat scale, linear mean colour, triplanar and sharp-edge flags),
// and the GLSL that samples them. Ported from flight-sim's world_hd/materials.js; the library format is the one its bake
// writes (materials.json: { size, layers: [{ index, name, scale, physics, mean: [r, g, b] sRGB 0–255, edge, path }] }).
import * as THREE from 'three';

export const MAX_LAYERS = 32;
const TRIPLANAR = new Set(['rock', 'lava']);
const srgbToLinear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

// Minimal PNG decoder: 8-bit RGBA (colour type 6), non-interlaced. Not a canvas or ImageBitmap: browsers premultiply
// 2D-canvas pixels, which corrupts colour wherever the alpha (the layer's blend height) is low.
export async function decodePNG(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0) !== 0x89504e47) throw new Error('library: not a PNG');
  let p = 8, w = 0, h = 0;
  const idat = [];
  while (p < u8.length) {
    const len = dv.getUint32(p), type = String.fromCharCode(...u8.subarray(p + 4, p + 8));
    if (type === 'IHDR') {
      w = dv.getUint32(p + 8); h = dv.getUint32(p + 12);
      const depth = u8[p + 16], ctype = u8[p + 17], interlace = u8[p + 20];
      if (depth !== 8 || ctype !== 6 || interlace !== 0) throw new Error(`library: a layer PNG must be 8-bit RGBA, not interlaced (got depth ${depth}, type ${ctype}, interlace ${interlace})`);
    } else if (type === 'IDAT') idat.push(u8.subarray(p + 8, p + 8 + len));
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const raw = new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const bpp = 4, stride = w * bpp, out = new Uint8Array(w * h * bpp);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride, prev = dst - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0, b = y > 0 ? out[prev + x] : 0, c = x >= bpp && y > 0 ? out[prev + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[dst + x] = v;
    }
  }
  return { width: w, height: h, data: out };
}

// The uniforms with every layer a mid grey and textures off: what the view draws with before (or without) a library.
export function emptyLibrary() {
  const tex = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1);
  tex.needsUpdate = true;
  return {
    layers: [], size: 1, byName: {}, ready: Promise.resolve(0),
    uniforms: {
      uLib: { value: tex }, uLibScale: { value: new Float32Array(MAX_LAYERS).fill(8) },
      uLibMean: { value: Array.from({ length: MAX_LAYERS }, () => new THREE.Vector3(0.2, 0.2, 0.2)) },
      uLibTri: { value: new Float32Array(MAX_LAYERS) }, uLibSharp: { value: new Float32Array(MAX_LAYERS) }, uLibOn: { value: 0 },
    },
  };
}

// loadMaterialLibrary(url, { anisotropy, fetch }) → { layers, size, byName, uniforms, ready }. It resolves once the table
// is read (mean colours are all a far view needs); `ready` resolves when the textures are decoded and uploaded, and turns
// them on (uniforms.uLibOn = 1). Layer paths are relative to the JSON's directory's parent, as the bake writes them.
export async function loadMaterialLibrary(url, { anisotropy = 8, fetch: fetchFn = globalThis.fetch, base } = {}) {
  const r = await fetchFn(url);
  if (!r.ok) throw new Error(`library: HTTP ${r.status} for ${url}`);
  const lib = await r.json(), layers = lib.layers, n = layers.length, size = lib.size;
  if (n > MAX_LAYERS) throw new Error(`library: ${n} layers, the view allows ${MAX_LAYERS}`);
  const root = base ?? new URL('..', new URL(url, globalThis.location?.href)).href;
  const L = emptyLibrary().uniforms;
  for (const l of layers) {
    L.uLibScale.value[l.index] = l.scale;
    L.uLibMean.value[l.index].set(...l.mean.map(c => srgbToLinear(c / 255)));
    L.uLibTri.value[l.index] = TRIPLANAR.has(l.physics) ? 1 : 0;
    L.uLibSharp.value[l.index] = l.edge === 'sharp' ? 1 : 0; // man-made edges (crops, paving) cut; natural ones height-blend
  }
  const data = new Uint8Array(size * size * 4 * n), tex = new THREE.DataArrayTexture(data, size, size, n);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy; tex.unpackAlignment = 4;
  const uniforms = { ...L, uLib: { value: tex } };
  const ready = (async () => {
    await Promise.all(layers.map(async l => {
      const res = await fetchFn(new URL(l.path, root).href);
      if (!res.ok) throw new Error(`library: HTTP ${res.status} for ${l.path}`);
      const img = await decodePNG(await res.arrayBuffer());
      if (img.width !== size || img.height !== size) throw new Error(`library: ${l.path} is ${img.width}×${img.height}, the library says ${size}`);
      data.set(img.data, l.index * size * size * 4);
    }));
    tex.needsUpdate = true; uniforms.uLibOn.value = 1;
    return n;
  })();
  return { layers, size, byName: Object.fromEntries(layers.map(l => [l.name, l.index])), uniforms, ready };
}

// GLSL: needs a vWPos (world position) varying. libSample(L, w, n, gx, gy) is layer L at world position w with world
// normal n: top-down for soils, triplanar for rock; gx, gy are dFdx/dFdy of w taken outside any branch.
export const LIB_GLSL = /* glsl */`
  uniform highp sampler2DArray uLib;
  uniform float uLibScale[${MAX_LAYERS}];
  uniform vec3 uLibMean[${MAX_LAYERS}];
  uniform float uLibTri[${MAX_LAYERS}];
  uniform float uLibSharp[${MAX_LAYERS}];
  uniform float uLibOn;
  // An integer hash: world coordinates reach tens of km, where fract(sin()) hashes break down.
  float lHash(vec2 c) {
    uvec2 q = uvec2(ivec2(c) + 1000000);
    uint h = q.x * 1597334677u ^ q.y * 3812015801u;
    h *= 0x9E3779B9u; h ^= h >> 16; h *= 0x85EBCA6Bu; h ^= h >> 13;
    return float(h) * (1.0 / 4294967295.0);
  }
  float lNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(lHash(i), lHash(i + vec2(1, 0)), u.x), mix(lHash(i + vec2(0, 1)), lHash(i + vec2(1, 1)), u.x), u.y);
  }
  // Anti-tiled: a second read rotated 37° and scaled 1.37×, cross-faded by value noise, so the repeat does not show.
  vec4 libPlanar(int L, vec2 p, vec2 gx, vec2 gy) {
    float s = uLibScale[L], s2 = s * 1.37;
    const mat2 R = mat2(0.7986, 0.6018, -0.6018, 0.7986);
    vec4 a = textureGrad(uLib, vec3(p / s, float(L)), gx / s, gy / s);
    vec4 b = textureGrad(uLib, vec3(R * p / s2 + vec2(0.31, 0.67), float(L)), R * gx / s2, R * gy / s2);
    return mix(a, b, smoothstep(0.3, 0.7, lNoise(p / (s * 3.1) + float(L) * 7.3)));
  }
  vec4 libSample(int L, vec3 w, vec3 n, vec3 gx, vec3 gy) {
    if (uLibTri[L] < 0.5) return libPlanar(L, w.xz, gx.xz, gy.xz);
    vec3 b = pow(abs(n), vec3(4.0)); b /= b.x + b.y + b.z;
    vec4 c = vec4(0.0); float t = 0.0;
    if (b.y > 0.02) { c += b.y * libPlanar(L, w.xz, gx.xz, gy.xz); t += b.y; }
    if (b.x > 0.02) { c += b.x * libPlanar(L, w.zy + 517.0, gx.zy, gy.zy); t += b.x; }
    if (b.z > 0.02) { c += b.z * libPlanar(L, w.xy + 911.0, gx.xy, gy.xy); t += b.z; }
    return c / t;
  }
`;
