// [V-8] The optional painted ground for the tiled terrain view, from flight-sim's ground shader made general: everything
// it does keys off each material layer's kind, a table the game passes, so nothing here names a game's materials.
// paintingProgram(painting, library) → { defines, uniforms, key } | null (null: the plain splat shading, the 0.18 program).
// painting = { kinds: { [layer]: 'plants' | 'rock' | 'snow' | 'loose' | 'field' | 'woods' }, cliffLayer?, relief = 1,
//   fill = 1, canopyFrom = 0, warp = true, lite = false }; a layer not in kinds is 'other'.
import * as THREE from 'three';
import { MAX_LAYERS } from './library.js';

export const KIND = { other: 0, plants: 1, rock: 2, snow: 3, loose: 4, field: 5, woods: 6 };
const fail = m => { throw new Error(`terrain view: ${m}`); };

export function paintingProgram(p, library) {
  if (!p) return null;
  const known = new Set((library?.layers ?? []).map(l => l.index));
  const kind = new Float32Array(MAX_LAYERS);
  for (const [k, name] of Object.entries(p.kinds ?? {})) {
    const i = +k;
    if (!known.has(i)) fail(`painting.kinds names layer ${i}, which the library does not have`);
    if (!Object.hasOwn(KIND, name)) fail(`painting.kinds[${i}] must be one of ${Object.keys(KIND).join(', ')} (got ${name})`);
    kind[i] = KIND[name];
  }
  if (p.cliffLayer != null && !known.has(p.cliffLayer)) fail(`painting.cliffLayer ${p.cliffLayer} is not a library layer`);
  const lite = !!p.lite, warp = !lite && p.warp !== false, cliff = p.cliffLayer != null;
  const defines = { PAINTED: '', ...(lite ? { PAINT_LITE: '' } : {}), ...(warp ? { PAINT_WARP: '' } : {}), ...(cliff ? { PAINT_CLIFF: '' } : {}) };
  const uniforms = { uLibKind: { value: kind }, uGround: { value: new THREE.Vector4(p.fill ?? 1, p.cliffLayer ?? 0, p.relief ?? 1, p.canopyFrom ?? 0) } };
  return { defines, uniforms, key: `painted${lite ? '-lite' : ''}${warp ? '-warp' : ''}${cliff ? '-cliff' : ''}` };
}

// Vertex: how hollow the ground is (vCurv), and the node's cell (metres per sample). vCurv is a curvature: the four
// heights o samples away less the centre's, over the baseline squared, times HOLLOW_M (+ in a hollow, − on a crest).
// The baseline is about HOLLOW_M metres, never past the tile's apron. A node finer than HOLLOW_STEP metres per sample
// reads its parent's or grandparent's tile instead (hollowPlan), so the fine relief does not read as hollows and every
// depth sees the same land the same way: a level change does not step the shading. hollowAt is hollow() in JS.
export const HOLLOW_M = 24, HOLLOW_STEP = 8;
// hollowPlan(cell, { parent, grand }) → { level: 0 own | 1 parent | 2 grandparent, step }: the tile hollow() reads.
export function hollowPlan(cell, { parent, grand }) {
  if (cell >= HOLLOW_STEP || !parent) return { level: 0, step: cell };
  if (cell * 2 >= HOLLOW_STEP || !grand) return { level: 1, step: cell * 2 };
  return { level: 2, step: cell * 4 };
}
// hollowAt(h, step, A): h(dx, dz) the height dx, dz samples from the point.
export function hollowAt(h, step, A) {
  const o = Math.min(Math.max(HOLLOW_M / step, 1.5), A), b = o * step;
  return (h(-o, 0) + h(o, 0) + h(0, -o) + h(0, o) - 4 * h(0, 0)) / (b * b) * HOLLOW_M;
}
export const paintVertPars = ({ A }) => /* glsl */`
varying float vCurv; flat varying float vStep;
float hollow(float layer, vec2 t, float step) {
  float o = clamp(${HOLLOW_M}.0 / step, 1.5, ${A}.0), c = hBil(layer, t), b = o * step;
  return (hBil(layer, t - vec2(o, 0.0)) + hBil(layer, t + vec2(o, 0.0)) + hBil(layer, t - vec2(0.0, o)) + hBil(layer, t + vec2(0.0, o)) - 4.0 * c) / (b * b) * ${HOLLOW_M}.0;
}
`;
// After vertPosition: gm is the vertex in the node's grid, and hParent/hGrand's texel offsets place it in the ancestors.
export const paintVert = ({ A, NODE }) => /* glsl */`
vStep = cell;
{
  float hl = iTex.x, hs = cell; vec2 ht = vLoc;
  if (cell < ${HOLLOW_STEP}.0 && iPar.x >= 0.0) {
    if (cell * 2.0 >= ${HOLLOW_STEP}.0 || iPar.y < 0.0) { hl = iPar.x; hs = cell * 2.0; ht = vec2(${A}.0) + mod(iPar.zw, 4.0) * ${NODE / 2}.0 + gm * 0.5; }
    else { hl = iPar.y; hs = cell * 4.0; ht = vec2(${A}.0) + iPar.zw * ${NODE / 4}.0 + gm * 0.25; }
  }
  vCurv = hollow(hl, ht, hs) * uEx;
}
`;

// Fragment (look.md § 13 in flight-sim). The splat is coarse data (layer A, layer B, B's share per sample); read plainly
// it gives soft round blobs of one flat colour each. So:
//  1. the place the splat is read at is moved by world-space noise (± ~25 m; PAINT_WARP), and the layers are
//     height-blended at every distance, so a natural boundary is a crisp, ragged line. Where any of the four samples
//     holds a man-made (sharp) layer nothing is moved and the cut stays straight. The move fades out toward the tile's
//     edge, where the neighbouring tile's read would differ;
//  2. rock wins on steep ground and loses on gentle, snow and plants the other way; ground steeper than ~45° that the
//     splat calls soil shows the cliff layer (PAINT_CLIFF);
//  3. no layer is one colour: plants drift between lush and dry over 1.3 km, 210 m and 37 m, with dabs; rock has broad
//     warm and cool beds; woods show their crowns as cells past canopyFrom and their floor nearer; hollows are darker
//     and crests lighter (vCurv);
//  4. rock is chunky: each cell of two sizes is one flat facet with its own tilt of the shading normal (tTilt), and a
//     crown is a dome. The tilt is known exactly per cell, so nothing here uses screen derivatives.
// Every term fades out before its wavelength reaches the pixel size, so far ground does not shimmer.
export const paintFrag = ({ S, A }) => /* glsl */`
  uniform highp usampler2DArray uSplat;
  uniform sampler2D uOverlay;
  uniform vec4 uOverlayBox; // x0, z0, size, on
  uniform float uLibKind[${MAX_LAYERS}];   // 0 other | 1 plants | 2 rock | 3 snow | 4 loose | 5 field | 6 woods
  uniform vec4 uGround;                    // the fill's gain, the cliff layer, the relief's strength, canopyFrom (m)
  varying vec2 vLoc;
  varying vec3 vWPos, vWNrm;
  varying float vCurv;
  flat varying float vLayer, vStep;
  vec2 tTilt = vec2(0.0);
  void splatAt(vec2 loc, out int id[8], out float wt[8]) {
    vec2 f = fract(loc);
    ivec2 i0 = clamp(ivec2(floor(loc)), ivec2(0), ivec2(${S - 2}));
    for (int c = 0; c < 4; c++) {
      ivec2 o = ivec2(c & 1, c >> 1);
      uvec4 s = texelFetch(uSplat, ivec3(i0 + o, int(vLayer)), 0);
      float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y), share = float(s.z) / 255.0;
      id[c * 2] = int(s.x); wt[c * 2] = w * (1.0 - share);
      id[c * 2 + 1] = int(s.y); wt[c * 2 + 1] = w * share;
    }
  }
  bool anySharp(int id[8], float wt[8]) { for (int a = 0; a < 8; a++) if (wt[a] > 0.002 && uLibSharp[id[a]] > 0.5) return true; return false; }
#ifndef PAINT_LITE
  vec4 lCell(vec2 p) {
    vec2 i = floor(p), f = fract(p), v = vec2(0.0); float d = 8.0, h = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)); float a = lHash(i + g);
      vec2 r = g + vec2(a, lHash(i + g + vec2(37.0, 91.0))) - f; float q = dot(r, r);
      if (q < d) { d = q; h = a; v = r; }
    }
    return vec4(v, sqrt(d), h);
  }
#endif
  vec3 terrainColour() {
    if (uOverlayBox.w > 0.5) return texture(uOverlay, (vWPos.xz - uOverlayBox.xy) / uOverlayBox.z).rgb;
    vec3 n = normalize(vWNrm), gx = dFdx(vWPos), gy = dFdy(vWPos);
    vec2 P = vWPos.xz;
    float px = max(length(gx), length(gy));
    #define FADE(l) clamp(1.6 - px * 3.0 / (l), 0.0, 1.0)
    float f37 = FADE(37.0), f210 = FADE(210.0);
    int id[8]; float wt[8];
    splatAt(vLoc, id, wt);
    bool man = anySharp(id, wt);
#ifdef PAINT_WARP
    if (!man) {
      vec2 w = (vec2(lNoise(P / 83.0), lNoise(P / 83.0 + 41.7)) - 0.5) * 50.0 + (vec2(lNoise(P / 19.0 + 7.1), lNoise(P / 19.0 + 23.9)) - 0.5) * 14.0 * FADE(19.0);
      // in samples from the tile's edge (the apron is past it): the move fades to nothing at the edge, so two tiles agree there
      vec2 e = min(vLoc - vec2(${A}.0), vec2(${S - 1 - A}.0) - vLoc);
      w *= smoothstep(0.0, 32.0, min(e.x, e.y) * vStep);
      int id2[8]; float wt2[8];
      splatAt(clamp(vLoc + w / vStep, vec2(0.0), vec2(${(S - 1.001).toFixed(3)})), id2, wt2);
      if (!anySharp(id2, wt2)) { id = id2; wt = wt2; }
    }
#endif
    for (int a = 1; a < 8; a++) for (int b = 0; b < a; b++) if (id[a] == id[b] && wt[a] > 0.0) { wt[b] += wt[a]; wt[a] = 0.0; }
    int L[3]; float W[3];
    for (int k = 0; k < 3; k++) {
      int best = 0; float bw = -1.0;
      for (int a = 0; a < 8; a++) if (wt[a] > bw) { bw = wt[a]; best = a; }
      L[k] = id[best]; W[k] = max(bw, 0.0); wt[best] = -1.0;
    }
    float ws = W[0] + W[1] + W[2];
    W[0] /= ws; W[1] /= ws; W[2] /= ws;
    float near = uLibOn * (1.0 - smoothstep(2000.0, 4000.0, length(vViewPosition)));
    float m1 = lNoise(P / 1300.0 + 5.0), m2 = lNoise(P / 210.0 + 9.0), m3 = lNoise(P / 37.0 + 2.0);
    if (man) {
      float d = W[0] - W[1], cut = clamp(0.5 + 0.5 * d / max(fwidth(d), 1e-4), 0.0, 1.0);
      bool two = W[1] > 0.001;
      vec3 c = two ? mix(uLibMean[L[1]], uLibMean[L[0]], cut) : uLibMean[L[0]];
      if (near > 0.001) {
        vec4 t0 = libSample(L[0], vWPos, n, gx, gy);
        vec3 tc = two ? mix(libSample(L[1], vWPos, n, gx, gy).rgb, t0.rgb, cut) : t0.rgb;
        c = mix(c, tc, near);
      }
      return c * (1.0 + (m2 - 0.5) * 0.14 * f210 + (m3 - 0.5) * 0.10 * f37);
    }
    // Height blending: a layer's weight, plus its height, plus what the slope and the hollow give its kind.
    float slope = 1.0 - n.y, hs[3]; vec3 col[3];
    for (int k = 0; k < 3; k++) {
      hs[k] = -9.0; col[k] = vec3(0.0);
      if (W[k] < 0.004) continue;
      float fl = float(L[k]), kind = uLibKind[L[k]];
      float hn = 0.5 + (lNoise(P / 47.0 + fl * 13.1) - 0.5) * 0.3 * f37 + (lNoise(P / 15.0 + fl * 9.3) - 0.5) * 0.45 * FADE(15.0);
      col[k] = uLibMean[L[k]];
      if (near > 0.001) { vec4 t = libSample(L[k], vWPos, n, gx, gy); col[k] = mix(col[k], t.rgb, near); hn = mix(hn, 0.6 * hn + 0.2 + (t.a - 0.5) * 0.8, near); }
      float bias = kind == 2.0 ? (smoothstep(0.10, 0.36, slope) - 0.4) * 0.7 - clamp(vCurv, -0.5, 0.5) * 0.4
                 : kind == 3.0 ? -smoothstep(0.2, 0.45, slope) * 0.8
                 : kind == 1.0 || kind == 6.0 ? -smoothstep(0.22, 0.42, slope) * 0.5 + clamp(vCurv, -0.5, 0.5) * 0.2 : 0.0;
      hs[k] = W[k] + (hn - 0.5) * 0.9 + bias;
    }
    float top = max(hs[0], max(hs[1], hs[2])) - (0.07 + (1.0 - f37) * 0.9);
    float b0 = max(hs[0] - top, 0.0), b1 = max(hs[1] - top, 0.0), b2 = max(hs[2] - top, 0.0), bs = b0 + b1 + b2;
    b0 /= bs; b1 /= bs; b2 /= bs;
    vec3 c = b0 * col[0] + b1 * col[1] + b2 * col[2];
    vec3 kk = vec3(uLibKind[L[0]], uLibKind[L[1]], uLibKind[L[2]]), bb = vec3(b0, b1, b2);
    float rock = dot(bb, vec3(equal(kk, vec3(2.0)))), plants = dot(bb, vec3(equal(kk, vec3(1.0)))), snow = dot(bb, vec3(equal(kk, vec3(3.0)))), wood = dot(bb, vec3(equal(kk, vec3(6.0))));
#ifdef PAINT_CLIFF
    // Cliffs: soil steeper than ~45° shows the cliff layer, the line broken by noise.
    float cliff = smoothstep(0.29, 0.38, slope + (m3 - 0.5) * 0.10 * f37) * (1.0 - rock) * (1.0 - snow * 0.7);
    if (cliff > 0.003) {
      int R = int(uGround.y);
      vec3 rc = uLibMean[R];
      if (near > 0.001) rc = mix(rc, libSample(R, vWPos, n, gx, gy).rgb, near);
      c = mix(c, rc, cliff); rock += (1.0 - rock) * cliff; plants *= 1.0 - cliff; wood *= 1.0 - cliff;
    }
#endif
    // Plants: lush and dark ↔ dry and golden, over four scales; a little darker on steep ground.
    float dry = (m1 - 0.5) * 0.9 + (m2 - 0.5) * 0.9 * f210 + (m3 - 0.5) * 0.5 * f37 - clamp(vCurv, -0.4, 0.4) * 0.8;
    vec3 veg = c * mix(vec3(0.78, 0.92, 0.80), vec3(1.15, 1.08, 0.84), smoothstep(-0.75, 0.75, dry)) * (1.0 - 0.2 * smoothstep(0.12, 0.35, slope));
#ifndef PAINT_LITE
    if (plants > 0.01) {
      vec4 dab = lCell(P / 13.0);
      veg *= 1.0 + ((dab.w - 0.5) * 0.16 - smoothstep(0.35, 0.7, dab.z) * 0.05) * FADE(13.0);
    }
#endif
    // Woods: the canopy from above past canopyFrom (where a game draws no trees), the floor nearer (under its trees).
    vec3 wd = c * mix(vec3(0.84, 0.94, 0.86), vec3(1.14, 1.10, 0.86), smoothstep(-0.75, 0.75, dry * 0.8));
    vec2 tilt = vec2(0.0);
    float canopy = uGround.w > 0.0 ? smoothstep(uGround.w * 0.75, uGround.w, length(vViewPosition)) : 1.0;
    wd = mix(wd * vec3(0.80, 0.78, 0.66), wd, canopy);
#ifndef PAINT_LITE
    if (wood > 0.01 && canopy > 0.0) {
      float f9 = clamp(FADE(9.0) * 1.5, 0.0, 1.0) * canopy, f26 = FADE(26.0) * canopy;
      vec4 cr = lCell(P / 9.0), cl = lCell(P / 26.0 + 3.0);
      wd *= mix(1.0, (0.60 + 0.58 * (1.0 - cr.z)) * (0.84 + 0.32 * cr.w), f9) * mix(1.0, 0.80 + 0.40 * cl.w, f26 * (1.0 - 0.5 * f9));
      tilt += wood * (f9 * cr.xy * 1.3 + f26 * (1.0 - f9) * cl.xy * 0.5);
    }
#endif
    wd *= mix(vec3(1.0), vec3(0.70, 0.76, 0.72), canopy);
    // Rock, painted: broad beds of height a little lighter or darker, warm or cool; chunky facets of two sizes.
    float yw = vWPos.y + (lNoise(P / 90.0 + 1.7) - 0.5) * 46.0;
    float q31 = yw / 31.0, f31 = FADE(31.0), band31 = lNoise(vec2(floor(q31) * 3.1 + 40.0, 0.5));
    float steep = smoothstep(0.08, 0.32, slope);
    float val = (band31 - 0.5) * 0.14 * f31 * (0.3 + 0.7 * steep) + (m2 - 0.5) * 0.22 * f210 + (m1 - 0.5) * 0.16;
#ifndef PAINT_LITE
    if (rock > 0.01) {
      float f34 = FADE(34.0), f110 = FADE(110.0);
      vec4 a = lCell(P / 34.0 + vec2(yw / 50.0)), b = lCell(P / 110.0 + vec2(yw / 160.0) + 9.0);
      vec2 ta = vec2(a.w, fract(a.w * 57.3)) - 0.5, tb = vec2(b.w, fract(b.w * 57.3)) - 0.5;
      tilt += rock * (ta * 1.1 * f34 + tb * 0.7 * f110) * (0.35 + 0.65 * steep);
      val += (fract(a.w * 13.7) - 0.5) * 0.07 * f34 + (fract(b.w * 13.7) - 0.5) * 0.08 * f110;
    }
#endif
    vec3 rk = c * (1.0 + val);
    rk *= mix(vec3(1.05, 1.0, 0.93), vec3(0.95, 0.98, 1.04), band31 * f31 + 0.5 * (1.0 - f31));
    rk = mix(rk, rk * vec3(1.12, 1.09, 1.02), (1.0 - steep) * 0.6);
    float rest = max(1.0 - plants - rock - wood, 0.0);
    c = plants * veg + wood * wd + rock * rk + rest * c * (1.0 + (m2 - 0.5) * 0.16 * f210 + (m3 - 0.5) * 0.10 * f37);
    c *= clamp(1.0 - vCurv * 0.5, 0.66, 1.16);   // hollows darker, crests lighter
    tTilt = tilt;
    return c;
  }
`;

// After three's normal: the ground's own normal tilted by the painted relief, into view space.
export const paintBump = /* glsl */`
  {
    vec3 nw = normalize(vWNrm);
    nw = normalize(nw / max(nw.y, 0.25) - vec3(tTilt.x, 0.0, tTilt.y) * uGround.z);
    normal = normalize(mat3(viewMatrix) * nw);
  }
`;
// The fill (hemisphere) light's gain on the ground: a slope out of the sun stays readable.
export const paintFill = 'reflectedLight.indirectDiffuse *= uGround.x;';
