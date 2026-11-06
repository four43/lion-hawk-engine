# Lion Hawk: tiled ground research (2026-11-06)

Background for spec §3.8 ([W-1]–[W-9]) and the step gate [R-9]: putting flight-sim's baked worlds (131 km, served as
quadtree tiles) under the terrain kit. Section 1 states what each side has today. Section 2 is what we measured; section
3 is what the literature says; section 4 is the choices that follow. Nothing is built yet.

**(summary)** marks a claim that rests on a search-result summary rather than a full read.

## 1. Today

- **Lion Hawk** (`src/kits/terrain/sim.js`, `view.js`): one row-major height grid in memory, one Rapier heightfield over
  all of it, `heightAt`/`normalAt` on Rapier's own triangle split, view chunks with stride LODs and skirts.
- **flight-sim** (`physics/ground.js`, `bake_hd/hd-format.js` v4): tiles at depths 0–6, 133² samples each (129² own and a
  2-sample apron), height and water quantised per tile (`hMin` + `q · hStep`, `hStep` 1 cm when the tile's range fits in
  655 m, coarser otherwise). The physics ring is a heightfield per d = 6 tile (2,048 m, 16 m cells), 3 × 3 round each
  body plus the tile 2 s ahead, at 120 Hz.

## 2. Measured

Throwaway probes against Lion Hawk's `@dimforge/rapier3d-compat` 0.21.0 and flight-sim's default world `15cf7d969cfb`.

### 2.1 Seams between flush heightfields

Four 64 m heightfields in a row against one 256 m field with the same heights, flat and bumpy
(`0.4 sin(0.21x) cos(0.17z) + 0.02x`); a 0.35 m ball and a 0.35 m × 0.24 m wheel (cylinder) launched along x at 5–80 m/s,
friction 0.9, CCD on, with and without `FIX_INTERNAL_EDGES`.

- **With identical edge heights, a seam is not felt.** Penetration at a seam differs from the single field's by
  millimetres, in both directions (solver noise); neither layout is consistently worse. Rapier issue #182 (capsules
  sinking through seams between heightfields) is closed, with a non-regression test added in PR #979.
- **`FIX_INTERNAL_EDGES` matters on any heightfield.** Without it, a body crossing flat ground at 20–60 m/s is kicked up
  at 0.8–7 m/s by internal triangle edges; with it, 0.

### 2.2 Tunnelling and the step rate

The same runs, counting a body found 5 m under the field: **4 of 112 at 60 Hz, 0 of 112 at 120 Hz.** The 60 Hz falls
happened on the single field too, so they are a step-rate matter, not a tiling one. Hence [W-9].

### 2.3 Shared edges in flight-sim's v4 tiles

Every pair of east–west neighbours at d = 6 (3,522 pairs, 454,338 shared samples): **97.6% of shared samples decode to
different heights in the two tiles, the worst by 5.2 cm** (tile 31,5, both tiles with `hStep` ≈ 5 cm). 716 pairs (20%)
have an `hStep` above 1 cm. This is the per-tile quantisation: two tiles round the same height to different lattices.
Given 2.1, matching edges are what make seams safe, hence [W-1]'s world-wide lattice.

## 3. Literature

- **Ghost contacts at seams** are a known problem across engines: separate shapes don't form one connected surface, so a
  body pressed into the ground can touch an internal edge. Remedies: one merged surface, chamfered or round bodies, chain
  shapes, smaller time steps ([Unity Physics: ghost collisions], [Godot forum]) (summary).
- **Rapier determinism.** The WASM build is "fully cross-platform deterministic", given the same version, the same
  initial values, bodies and colliders "added/removed in the exact same order", and no platform transcendental functions
  (`Math.sin`, `Math.cos`) feeding it. A snapshot's hash after the same number of steps should match across machines
  ([Rapier determinism]). Hence [W-3]/[W-4]'s tile-key order.
- **Large worlds.** The common pattern is a floating origin: shift the world back near zero past a threshold, moving
  bodies in the same frame so velocities and joints are kept ([Unity floating origin]) (summary). For a deterministic sim
  the shift must be decided by sim state at a step boundary ([Gaffer: floating-point determinism]). Hence [W-7].
- **Streaming.** Prefetch along the velocity, use hysteresis on unload radii, and keep separate load, prefetch and unload
  radii ([Tile streaming], [Open world in the browser]) (summary). Adding many colliders at once can spike the
  broadphase: an Unreal report shows 85–90 ms frames during World Partition streaming ([Unreal broadphase spike]). Hence
  `addsPerStep`.
- **Tile formats.** Border samples shared between tiles (a buffer-extended grid) keep normals continuous across tile
  edges ([terrain-codec]) (summary); Cesium's heightmap-1.0 is deprecated in favour of quantized-mesh
  ([Cesium heightmap-1.0]).

## 4. Choices

| Question | Chosen | Instead of | Why |
| --- | --- | --- | --- |
| Collider layout | A heightfield per physics tile, in a ring | One sliding window per body; per-tile trimeshes | 2.1: seams are safe with matched edges; adds are small and spread; no duplicate fields where bodies overlap. The window needs no format change, but swaps a whole field at once and needs a window per detached part |
| Edge mismatch | Tile format v5 on a world-wide lattice | The kit stitching edges from neighbours | A collider then depends only on its own tile |
| Format owner | The engine | Each game's bake | The engine promises sampling equals colliders; it must own the decoder |
| Determinism | Strict: ring from sim state, changes in key order, the step gated on must tiles | Relaxed in the browser | Tiles are baked, so content is a function of the key; only arrival time varies, and the gate hides it |
| Origin | Fixed by default; `follow` opt-in, offline only | Always fixed; per-peer regions | 8 mm at 65 km is too coarse for a wheel in single-player; spread-out peers can't share a moving origin |

## Sources

- [Rapier determinism]: https://rapier.rs/docs/user_guides/javascript/determinism/
- [Rapier #182]: https://github.com/dimforge/rapier/issues/182
- [Rapier PR #979]: https://github.com/dimforge/rapier/pull/979
- [Rapier HeightFieldFlags]: https://rapier.rs/javascript3d/enums/HeightFieldFlags.html
- [Unity Physics: ghost collisions]: https://docs.unity3d.com/Packages/com.unity.physics@1.4/manual/ghost-collisions.html
- [Godot forum]: https://forum.godotengine.org/t/vehicle-gets-stuck-at-collisonshape-from-gridmap/43142
- [Unity floating origin]: https://bugnet.io/blog/how-to-fix-unity-floating-origin-physics-jitter-large-world
- [Gaffer: floating-point determinism]: https://gafferongames.com/post/floating_point_determinism
- [Tile streaming]: https://untoldengine.github.io/UntoldEngine/Architecture/tilebasedstreaming/
- [Open world in the browser]: https://cinevva-site.pages.dev/blog/2026-02-25-open-world-browser-part-04-streaming-before-fancy
- [Unreal broadphase spike]: https://forums.unrealengine.com/t/large-frame-spike-caused-by-chaos-physics-broadphase-rebuild-during-world-partition-streaming/2705818
- [terrain-codec]: https://github.com/reearth/terrain-codec
- [Cesium heightmap-1.0]: https://www.github.com/CesiumGS/cesium/wiki/heightmap-1.0-terrain-format
