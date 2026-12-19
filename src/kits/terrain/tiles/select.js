// [V-2] CDLOD node selection for the tiled terrain view (pure: no three.js, no DOM, so Node tests it). Ported from
// flight-sim's world_hd/select.js and made general over a world's grid ([W-1] manifest: half, cells, rootSpacing).
//
// Every tile draws as 2 × 2 nodes of cells / 2 cells, so the four children of node (d, ni, nj) are exactly the nodes of
// tile (d + 1, ni, nj) and "children only as a complete set" is one readiness check. Each frame the quadtree is walked
// from the roots; a node refines when its spacing projects to more than an SSE (screen-space error, pixels), scaled up
// by the ground's angular speed (detail streaming past too fast to see is not worth fetching) and by a frame-time
// controller. The motion factor is worked out once per depth, not per node, so every node of a depth shares one band
// and the bands stay nested: a node's morph toward its parent then closes the seam to a coarser neighbour.
import { tilesPerSide } from './grid.js';

export const HYSTERESIS = 1.15;
const THERMAL_RATE = 0.003, THERMAL_TAU = 1, THERMAL_DEAD = 1.4, THERMAL_MIN = 0.75, THERMAL_MAX = 3, MORPH_START = 0.7, CLOSING_FLOOR = 20, PREFETCH_BAND = 1.5, PREFETCH_BASE = 0.1;

// The node grid of a world: spacing, node size and origin per depth.
export function nodeGrid(m) {
  const spacing = d => m.rootSpacing / 2 ** d, nodeCells = m.cells / 2;
  return {
    half: m.half, nodeCells, spacing,
    nodeSize: d => nodeCells * spacing(d),
    nodesPerSide: d => 2 * tilesPerSide(m, d),
    nodeOrigin: (d, ni, nj, out = [0, 0]) => { const s = nodeCells * spacing(d); out[0] = -m.half + ni * s; out[1] = -m.half + nj * s; return out; },
    inWorld: (d, i, j) => { const n = tilesPerSide(m, d); return i >= 0 && j >= 0 && i < n && j < n; },
  };
}

// The frame-time controller: thermalStep(thermal, frameMs, targetMs, ema, dt) → { thermal, ema }. ema is the frame time
// smoothed over THERMAL_TAU seconds; thermal holds while ema / target is within × THERMAL_DEAD of it, and otherwise
// drifts toward it by THERMAL_RATE a frame. Frame times are vsync-quantised (a frame just over budget reads twice the
// target), and a coarser view renders faster: following each frame made it pump, every node at a band edge flipping at
// once. Now a sustained slow rate coarsens it over a few seconds and nothing short of that moves it.
export const thermalStep = (thermal, frameMs, targetMs, ema = targetMs, dt = targetMs / 1000) => {
  ema += (frameMs - ema) * (1 - Math.exp(-dt / THERMAL_TAU));
  const ratio = ema / targetMs;
  if (ratio > thermal * THERMAL_DEAD) thermal = Math.min(THERMAL_MAX, thermal * (1 + THERMAL_RATE));
  else if (ratio < thermal / THERMAL_DEAD) thermal = Math.max(THERMAL_MIN, thermal / (1 + THERMAL_RATE));
  return { thermal, ema };
};
// The distance inside which a depth-d node refines at this SSE; K = viewport height / (2 tan(fov / 2)) in pixels.
export const refineDist = (spacing, K, sse) => spacing * K / sse;

// The SSE of each depth 0 … maxDepth this frame: ω = |v⊥| / D · K · dt at D = the depth's still refine distance.
export function depthSSE({ grid, vel, view, K, dt, sseBase, thermal, kMotion, maxDepth }) {
  const along = view ? vel.x * view.x + vel.y * view.y + vel.z * view.z : 0;
  const perp = view ? Math.hypot(vel.x - along * view.x, vel.y - along * view.y, vel.z - along * view.z) : Math.hypot(vel.x, vel.y, vel.z);
  const out = [];
  for (let d = 0; d <= maxDepth; d++) out.push(sseBase * (1 + kMotion * (perp / refineDist(grid.spacing(d), K, sseBase)) * K * dt) * thermal);
  return out;
}

// selectNodes(o) → { draw, want, refined }. o = { grid (nodeGrid), cam, vel, view?, K, dt, sseBase, thermal, kMotion, maxDepth,
// ready(d, i, j), bounds(d, ni, nj) → [y0, y1], visible(box), lookAhead?, refined? }. refined: the keys ('d/ni/nj') of
// the nodes the last frame refined (its result's refined); such a node stays refined out to HYSTERESIS × its refine
// distance, so a node at the boundary does not flip between levels from frame to frame. visible gets one reused
// { x0, x1, y0, y1, z0, z1 } object and must not keep it.
// draw: { d, ni, nj, dist, morph: [start, end], pmorph: [start, end] }; morph is the last 30 % of the node's band, which
// ends at the parent depth's refine distance, and pmorph is the parent depth's own range (the vertex shader morphs a
// fully morphed vertex on as the parent level does). want: { d, i, j, priority }, sorted: needed now (< 0.012), then
// the prefetch band (0.1 + time to need), then the look-ahead point's (+ 1).
export function selectNodes(o) {
  const { grid, cam, vel, K, maxDepth, ready, bounds, visible } = o, last = o.refined ?? null, refined = new Set();
  const lookAhead = o.lookAhead ?? 4;
  const sse = depthSSE(o), R = sse.map((v, d) => refineDist(grid.spacing(d), K, v));
  const band = d => (d > 0 ? R[d - 1] : 2 * R[0]), range = d => [MORPH_START * band(d), band(d)];
  const draw = [], wants = new Map(), org = [0, 0];
  const box = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 };
  const want = (d, i, j, priority) => {
    const k = `${d}/${i}/${j}`, w = wants.get(k);
    if (!w) wants.set(k, { d, i, j, priority }); else if (priority < w.priority) w.priority = priority;
  };
  const visit = (d, ni, nj, p, drawing, bump) => {
    const s = grid.nodeSize(d), [x0, z0] = grid.nodeOrigin(d, ni, nj, org), [y0, y1] = bounds(d, ni, nj);
    const dx = Math.max(x0 - p.x, 0, p.x - (x0 + s)), dy = Math.max(y0 - p.y, 0, p.y - y1), dz = Math.max(z0 - p.z, 0, p.z - (z0 + s));
    const dist = Math.max(1, Math.hypot(dx, dy, dz));
    const rx = x0 + s / 2 - p.x, ry = (y0 + y1) / 2 - p.y, rz = z0 + s / 2 - p.z, rl = Math.hypot(rx, ry, rz) || 1;
    const along = (vel.x * rx + vel.y * ry + vel.z * rz) / rl, Rd = R[d];
    const nk = `${d}/${ni}/${nj}`, split = d < maxDepth && grid.inWorld(d + 1, ni, nj);
    const refine = split && (last?.has(nk) ? HYSTERESIS * Rd : Rd) > dist;   // refined last frame: it keeps a margin before coarsening
    let complete = false;
    if (refine) {
      complete = ready(d + 1, ni, nj);
      if (!complete) want(d + 1, ni, nj, d * 1e-3 + Math.min(dist / Rd, 1) * 1e-4 + bump);
    } else if (split && dist < PREFETCH_BAND * Rd && !ready(d + 1, ni, nj)) {
      want(d + 1, ni, nj, PREFETCH_BASE + (dist - Rd) / Math.max(along, CLOSING_FLOOR) + d * 1e-3 + bump);
    }
    if (drawing) {
      box.x0 = x0; box.x1 = x0 + s; box.y0 = y0; box.y1 = y1; box.z0 = z0; box.z1 = z0 + s;
      if (!visible(box)) return;
    }
    if (complete) {
      if (drawing) refined.add(nk);
      const ci = 2 * ni, cj = 2 * nj;
      visit(d + 1, ci, cj, p, drawing, bump); visit(d + 1, ci + 1, cj, p, drawing, bump);
      visit(d + 1, ci, cj + 1, p, drawing, bump); visit(d + 1, ci + 1, cj + 1, p, drawing, bump);
    } else if (drawing) draw.push({ d, ni, nj, dist, morph: range(d), pmorph: range(Math.max(d - 1, 0)) });
  };
  const n0 = grid.nodesPerSide(0), ahead = { x: cam.x + vel.x * lookAhead, y: cam.y + vel.y * lookAhead, z: cam.z + vel.z * lookAhead };
  for (let ni = 0; ni < n0; ni++) for (let nj = 0; nj < n0; nj++) want(0, ni >> 1, nj >> 1, 0);
  for (let ni = 0; ni < n0; ni++) for (let nj = 0; nj < n0; nj++) visit(0, ni, nj, cam, true, 0);
  for (let ni = 0; ni < n0; ni++) for (let nj = 0; nj < n0; nj++) visit(0, ni, nj, ahead, false, 1);
  return { draw, want: [...wants.values()].sort((a, b) => a.priority - b.priority), refined };
}
