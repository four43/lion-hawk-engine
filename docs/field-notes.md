# Field notes: what the games teach the engine

This is a running log of oddities and challenges found while moving real games onto Lion Hawk. Each entry records:
- the game;
- what happened;
- the workaround used in the game;
- what the engine should change;
- its status: `open`, `planned` (in a plan), `done`, or `won't` (with the reason).

Add entries as you go. Don't wait for the end of a phase. Plans pull their engine work from the `open` entries.

## Index by theme

| # | Theme | Game | Status |
|---|---|---|---|
| 1 | Library upgrades change feel, and range checks don't notice | Rally | done (0.8.0, 3c): `PINNED_DEFAULTS` pins every Rapier 0.21 integration parameter per World; a Rapier bump fails `test/physics-rapier.test.mjs` and the version pin in `test/physics-fixtures.test.mjs` |
| 2 | Rapier 0.21 wakes sleeping bodies on their first step | Rally | done (0.8.0, 3c): `body: { sleep: true }` re-sleeps after the first step inside the World (the sleepers pass in `lh.physics.read`); Rally can drop `afterStep()` when it migrates |
| 3 | One-sided range checks hide regressions | Rally | open |
| 4 | Flow state lives in the view | Tractor Pickup, Pig Pens, Rally | done (Rally 2c-rally R2–R3; Pig Pens 2e P2–P4: farm scene 932f19a; Tractor Pickup 2f T4–T5 sim half, 2g G1–G6 view halves that only read state and events; the old `main.js` loop deleted in 2g G7) |
| 5 | Positional input can't be expressed as actions | Pig Pens, Tractor Pickup | done (2d D1, D3) |
| 6 | Async loading vs synchronous scene `enter` | Rally, Tractor Pickup | done (Rally 2c; S-6 protocol 2d D4; Tractor new farms 2f T5 `frames: 1`, 78 ms build) |
| 7 | The world must survive menu screens | Rally | done (2c-rally) |
| 8 | Device needs beyond axes and buttons | all | done for Rally's needs; Pig Pens' fixed pad done (2e P-E2, see #53; scene scope not needed); Tractor Pickup's radial pair merge done (2f T-E8: `axis({ pair })` + device `map` hook; one `map` option on all devices); gamepad.mapping open |
| 9 | UI controls need more than a text label | Tractor Pickup, Rally | done (2c E4 adoption; 2d D6 ui.hold; custom content = adopted markup; keyboard/gamepad focus and activation: menu navigation, #138) |
| 10 | `onRender` is a single slot | all | done (2d D9) |
| 11 | Engine code must not import three/Rapier until builds alias them | all | done (0.8.0, 3d): `lion-hawk build` bundles with esbuild and the `dedupe` plugin (pinned by an engine-side probe package); each game adopts it at its build step |
| 12 | Tests borrowed tools from a parent folder | engine | done |
| 13 | Short presses fall between steps | Rally | done (2c-rally) |
| 14 | Keyboard feel needs stateful ramps, chords and release by key code | Rally | done (2c-rally) |
| 15 | Enter on a focused button fires twice | Rally | done (2c-rally) |
| 16 | One pad button, two actions | Rally | done (2c-rally) |
| 17 | The touch steering slider is the game's own markup | Rally | done (2c-rally) |
| 18 | Rich menus vs. a registry of plain buttons | Rally | done (2c-rally) |
| 19 | View halves need the frame time | Rally | done (2c-rally) |
| 20 | Async view loads and `settled()` | Rally | done (2c-rally) |
| 21 | A loading toast needs a paint before a synchronous build | Rally | done (2c-rally; engine 2d D4: ctx.load hold) |
| 22 | Flow and HUD timers on `setTimeout` | Rally | done (2c-rally) |
| 23 | Pause was a state of the game's own state machine | Rally | done (2c-rally) |
| 24 | Browser-only defaults inside sim modules | Rally | done (2c-rally) |
| 25 | Presets can't step the engine to reach a state | Rally | open (worked around in 2c-rally R3) |
| 26 | Policies that run slower than the sim | Rally | done (2d D10) |
| 27 | Events are delivered after physics, not inside game logic | Rally | won't (documented; 2c-rally R4) |
| 28 | Sim objects live in the scene's `state` | Rally, Pig Pens | done (0.8.0, 3c): each main scene owns a World holding the Rapier world (S-3) and view halves read `engine.world`; games move off `ctx.state` in their migration steps |
| 29 | "Active touch overrides" vs. largest-value merge | Rally | won't (accepted; 2c-rally R5) |
| 30 | First pad only vs. every pad merged | Rally | won't (accepted; 2c-rally R5) |
| 31 | Two sets of safe-area variables | Rally | done (2c-rally) |
| 32 | CDP `touchEnd` semantics disagree | Rally, engine | done (Rally was right; engine helper fixed, #43) |
| 33 | Every debug jump rebuilds the world | Rally | won't for now (2c-rally R3) |
| 34 | Stale browser tooling | Rally | done (2c-rally) |
| 35 | A fixed engine seed gives every visitor the same first track | Rally | done (2c-rally) |
| 36 | Can't ask "is this overlay open or pending?" | Rally | done (2d D5) |
| 37 | Policies have no per-handle state or rate | Rally | done (2d D10) |
| 38 | No "a frame has been drawn" signal for deferring heavy sim work | Rally | done (2d D4: frame acks, engine.onPresent) |
| 39 | A control can't both trigger an action and be gated | Rally | done (2d D5) |
| 40 | Determinism makes some comparisons meaningless | Rally | done for Rally (final-fix: run 2 perturbed); engine guidance done (2d D10) |
| 41 | The input latch drops a second tap if no step sees the key go up | Rally | done (2d D7) |
| 42 | `bindHold` lets the button take focus | Rally | done (2d D8) |
| 43 | Playwright `touch.end(id)` lifted the wrong finger | engine test helper | done |
| 44 | Device ramps use uncapped frame time | Rally | done (2d D7) |
| 45 | No query for "is this control enabled?" | Rally | done (2d D5) |
| 46 | An overlay view half's `enter` runs before `ui.sync()` | Rally | done (2d D5) |
| 47 | Under `?lh-test` the driver still renders every frame | Rally | done (2d D11) |
| 48 | `expectTappable` only accepts test IDs | Rally | done (2d D11) |
| 49 | Commands to a scene under a pausing overlay are dropped | engine, Tractor Pickup | done (2d D12: documented in spec I-7); schema'd commands are game-wide only, enforced at registration (2f T-E5) |
| 50 | Playwright until vs view.wait loads | Rally | done (0.5.1 final review) |
| 51 | policy.every restart on sim swap | Rally | done (0.5.1 final review) |
| 52 | `bindPointer`'s `at()` can't tell a move from a press | Pig Pens | done (2e P-E1) |
| 53 | A fixed-centre thumb pad vs the floating stick | Pig Pens | done (2e P-E2) |
| 54 | Screen-space aim offsets under a finger | Pig Pens | done (2e P3, P6) |
| 55 | A tap acts on what was picked at pointer down | Pig Pens | done (2e P3 2dff968) |
| 56 | A long press on capped device time runs slow at low frame rates | Pig Pens | done (2f T-E9: `bindPointer({ uncapped })`, `ui.hold({ wall })`, devices get raw time); Pig Pens adoption open (final pass) |
| 57 | A game-owned event queue next to engine events | Pig Pens | done for Pig Pens (2e P2 932f19a: farm.events re-emits sim.events each step, no allocation); kit-herd open |
| 58 | The game's RNG and seed live outside the engine streams | Pig Pens | open (phase 4/7) |
| 59 | Camera gestures need a second pointer tracker on the same canvas | Pig Pens | done (2f T-E9: `bindGesture`); Pig Pens adoption open (final pass) |
| 60 | Sim inputs computed per frame in the view | Pig Pens | done (2e P2–P4) |
| 61 | `pointercancel` counted as a lift (a cancelled touch could tap) | Pig Pens | done (2e P3 2dff968) |
| 62 | Stale browser scripts and print-only tests | Pig Pens | done (2e P5, P9 c7af1cc) |
| 63 | Safe areas read `env()` directly | Pig Pens | done (2e P6, P8); Get out restyle open (final pass) |
| 64 | No finite invariant before the World | engine, Pig Pens | done (0.8.0, 3c): the always-on `finite` check runs over the pose pool and every body's velocities after each headless step (`worldFinite`) |
| 65 | No helper for mouse gestures on world points | engine, Pig Pens | done (2e P-E4) |
| 66 | The old loop zeroed its remainder after a capped frame | Pig Pens | won't (invisible) |
| 67 | Audio unlock needs a user-gesture hook | Pig Pens | open (audio service) |
| 68 | Goldens compare to 6 digits | Pig Pens | done (2f T-E2) |
| 69 | Control when/get receive the engine, not ctx | Pig Pens | done (2f T-E1) |
| 70 | Headless has no h.debug | Pig Pens | done (2f T-E2) |
| 71 | Events emitted outside a step appear after the next step | Pig Pens | done (2f T-E2) |
| 72 | Command data passed by reference when not recording | Pig Pens | done (2f T-E1) |
| 73 | view.project returns no depth / on-screen flag | Pig Pens | done (2f T-E10: `{ x, y, z, onScreen }`; `game.point` refuses off-screen) |
| 74 | openGame has no init-script hook | Pig Pens | done (2f T-E10: `openGame({ initScript })` on the context) |
| 75 | Network messages are handled on arrival, between frames | Tractor Pickup | done (2f T-E6 port; T6–T7: handled at the next step; sweep 98/99 on `TP_MP=engine`, the frozen-frame rate test the one by-design exception; relay rate drops 1178 → 1137 from the window phase only) |
| 76 | Two clocks in the net code: wall time and the frame's step stamp | Tractor Pickup | done (2f T-E3) |
| 77 | The player number is game state; the transport knows only peer ids | Tractor Pickup | done (2f T-E5/T-E6 reserved keys, the port fills `from`; T6: the host drops a frame whose sender is not the peer's player) |
| 78 | Binary replica frames vs plain-JSON tapes | Tractor Pickup | done (2f T-E4, T-E6, T6, T8: guest and solo tapes are plain JSON, log `net.frame` commands and replay alone) |
| 79 | The show writes sim animals from the view, paced by the voice | Tractor Pickup | done (2f T4 sim half: `show` event, `show.done { spots, gen }`; 2g G3: the view animates copies on `update(dt)` time and acks with the event's `gen`) |
| 80 | A guest's welcome needs its new farm synchronously | Tractor Pickup | done (2f T5 host; T6 guest: welcome deferred, `farmReady` applies it after `ctx.load`; one step later than the old path, parity row 23; two repair tests step 2) |
| 81 | The reverse cone is screen-relative; a world vector can't say "down" | Tractor Pickup | done (2f T-E8 engine `map` hook; 2f T3 `stickToWorld`; 2g G1 devices map through `PILOT.revCone`); the stick under a swinging chase camera is on the playtest list |
| 82 | Keys override the stick and a pad overrides both, vs a length merge | Tractor Pickup | accepted (2f T-E8: longest vector wins, ties to the first source); on the 2g playtest list; `goBack` is a button ORed across devices, so S on the keys with the stick forward drives the stick's way in reverse |
| 83 | Holds measured on `performance.now` vs capped engine time | Tractor Pickup | done (2f T-E9/T4–T5 sim holds on wall time; 2g G2–G4 adopted markup: `farm.parent`, `show.skip`, `sleep.wake`; G6 touch tests); the feel is on the playtest list |
| 84 | Player records in browser storage are read by the flow | Tractor Pickup | done (2f T4 sim half; 2g G4: the entry loads the records as farm args and saves the `progress`, `settings` and `bed` events) |
| 85 | Bedtime counts in epoch time across reloads and hidden tabs | Tractor Pickup | done (2f T5 sim half; 2g G4: a 1 Hz `clock` command and one on `visibilitychange`) |
| 86 | `randomSeed()` with `Math.random` inside a sim module | Tractor Pickup | done (2f T1: the one allowlisted exception in the purity test; no sim module calls it) |
| 87 | Per-step sound cues computed in the frame loop | Tractor Pickup | done (2f T3 sim events; 2g G1: the view plays them) |
| 88 | Tests poke sync internals (monkeypatching, game reassignment) | Tractor Pickup | done (2f T6–T7: per-step sync lookup and the harness `game`/`sync` accessors keep them working) |
| 89 | The vendored `handshake.js` stays game-side | Tractor Pickup, engine | open (spec §10) |
| 90 | Systems keep running while a scene loads; only `step` is suspended | engine, Tractor Pickup | done for Tractor (2f T3: the whole pipeline is the farm `step` hook, goldens bit-exact); engine-level rule still open |
| 91 | Schema-derived binary commands would change the wire | Tractor Pickup | built, not adopted (2f T-E5: `wireCodec` json + binary; fixed/angle quantise like the replica; NET_VERSION stays 3) |
| 92 | A summed wall clock drifts; recorded wall stamps are not replayed | engine | fixed (2f T-E3 fix 1: re-anchored base); replay caveat documented |
| 93 | A late peer's virtual wall is an ulp off the hub's | engine | open (tolerance in tests; `wallStep0` engine option if exactness is ever needed) |
| 94 | The hub drops at send, so in-flight messages still land after a blackout starts | engine, Tractor Pickup | kept (Tractor's M-53 behaviour; documented by the mp drop test) |
| 95 | `engine.overlay` throws on an overlay already open or pending | engine, Tractor Pickup | done (0.7.3, 3a): `engine.overlay(name, args, { once: true })` is a no-op when the overlay is open or pending, and is never recorded; Tractor can drop `flow.open`'s guard |
| 96 | Host diffs that arrive while a guest farm builds are dropped until the next keyframe | Tractor Pickup | accepted (same as the old show-deferred path; settles within M-58) |
| 97 | An interop test that only checks the guest's view passes with the guest→host link cut | Tractor Pickup | fixed (2f T7 fix 1: host-side train, paint and a cross-path boop, proven by a drop probe) |
| 98 | The sim reads `time.wall`, so browser-recorded tapes would not replay exactly | engine, Tractor Pickup | open (only headless/`mp()` tapes replay exactly; fix option: per-step wall stamps on tapes) |
| 99 | Playwright bindings resolve asynchronously, so a two-page bridge needs sequence numbers | engine | done (2g G-E1: per-call seq, `room.step` waits for each page's calls; early events queued by an init-script stub; reload unsupported) |
| 100 | `untilLoaded` right after `game.command` returns at once | engine, Tractor Pickup | done (0.7.3, 3a): headless and Playwright `untilLoaded` first take the step that delivers the commands pending at the call (commands the stepped systems issue do not hold it); `window.engine.commands` |
| 101 | `bindStick` places an adopted floating base by its centre | Tractor Pickup | worked around (2g G1: `#stickBase.tp-stick` translate −50%; the engine could document the centre anchoring) |
| 102 | The view writes sim animals for other players' carried riders (`players.drawAt`) | Tractor Pickup | fixed (2g G5: read-only `players.poseAt` + view pose map; G5 fix: poses carry `type`/`golden`; G7 deleted `drawAt`) |
| 103 | A failing `assert.equal` on a DOM node can use gigabytes | engine, all games | fixed (2g G-E2: `same()` identity helper, guard test; `--test-concurrency=4` in every unit script); suites with four Rapier processes peak ~1.1–1.2 GB, so caps need 2 GB (2g G4) |
| 104 | Late game markup needs re-adoption (`menus.js` builds screens on open) | engine, Tractor Pickup | done (0.7.2: late adoption on sync and `ui.adopt()`) |
| 105 | A view half cannot read its overlay's open args | engine, Tractor Pickup | done (0.7.3, 3a): view halves enter as `enter(engine, view, args)`, and `engine.scene.overlayArgs(name)` returns an open overlay's args |
| 106 | `?fps` times Rapier by wrapping the sim world's `step` from the view | engine, Tractor Pickup | done (0.8.0, 3c): `createEngine(game, { timer })` and `boot(…, { timer })` fill `world.stats.stepMs`/`stepMsTotal`, never `state()` (`test/world-engine.test.mjs`, `test/render-timer.test.mjs`) |
| 107 | `peers()` defaults to `render: 'auto'`, which starves the second SwiftShader page | engine, Tractor Pickup | done (0.7.3, 3a): `peers()` defaults to `render: 'manual'` (`render: 'auto'` opts out) |
| 108 | Feel constants are module state: tapes replay exactly only from the shipped values | engine, Tractor Pickup | done (0.7.3, 3a): `defineGame({ reset })` runs first in every `createEngine`, so replays and `mp()` peers start from the shipped tunables; tunables stay per process and off the tape (tune after all peers exist) |
| 109 | `bindGesture` counts holds in whole frames, so a tap at ~2 fps reads as a hold | engine, Tractor Pickup | done (0.7.3, 3a): holds and taps are timed on the pointer events' clock (`event.timeStamp`, injectable `now`), not summed frame time; `uncapped` is ignored; a late-dispatched lift at frames of about 860 ms or more is #114 |
| 110 | `bindGesture` reads the event clock, so holds are real time at any frame rate | engine | done (0.7.3, 3a) |
| 111 | `untilLoaded` waits for the commands pending at the call, not while any are pending | engine | done (0.7.3, 3a) |
| 112 | `reset()` runs in every `createEngine`, so in `mp()` a later peer resets an earlier peer's tunables | engine, Tractor Pickup | done (0.7.3, 3a) |
| 113 | After a fallback swap, focus on the old element is not moved to the new one | engine | open |
| 114 | A lift dispatched late can still read as a hold | engine, Tractor Pickup | open |
| 115 | The material hash skips `look` and `game`, so a stale baked look is not caught | engine | done (0.7.4, 3b) |
| 116 | Material pairs are order-dependent: moving body first, ground second | engine | done (0.7.4, 3b) |
| 117 | A renderer that cannot start is reported once as `render: …` and the page runs on | engine, all games | done (0.7.5, 3e): boot reports `render: <message>` into `engine.errors` and sets `view.gfx`, `view.materials`, `view.assets`, `view.sync` to `null`; a game e2e that stubs WebGL now sees one error |
| 118 | Turning a post pass on compiles a render-target variant of each lit material | engine, Pig Pens | open (0.7.5, 3e): tilt-shift on adds 4 programs on SwiftShader (3 passes + 1 variant); `gfx.warm` never goes through post, so warm with the post pass on |
| 119 | SwiftShader handles half-float MSAA (`samples: 4`) | engine | done (0.7.5, 3e): GL error 0 with tilt-shift on (`test/e2e-render.test.mjs`); sky pixel within 3 observed |
| 120 | Rapier handles are NaN-boxed float64s, and handle 0 is valid | engine | documented (0.8.0, 3c) |
| 121 | Rapier mass changes apply at the next step unless recomputed | engine | done (0.8.0, 3c) |
| 122 | Moving a fixed body is invisible to queries until colliders are propagated | engine | done (0.8.0, 3c) |
| 123 | A body can fall asleep at the end of the step that moved it | engine | done (0.8.0, 3c) |
| 124 | The read-after-sleep guard cannot be proven by mutation in Rapier 0.21.0 | engine | open |
| 125 | `used_heap_size` does not see ArrayBuffer or WASM memory | engine | open |
| 126 | Rapier's `body.sleep()` zeroes the body's velocity | engine | documented (0.8.0, 3c) |
| 127 | Despawning while iterating a live `with()` list skips entities | engine | documented (0.8.0, 3c) |
| 128 | gltf-transform `quantize()` and `meshopt()` move mesh nodes | engine | documented (0.8.0, 3d) |
| 129 | `GLTFLoader` sanitises node names, and Kenney models repeat them | engine, all | done (0.8.0, 3d) |
| 130 | A multi-material part loads as a `Group` of meshes | engine | open |
| 131 | Kenney decorations carry flat decal primitives | engine, Tractor Pickup | done (0.8.0, 3d) |
| 132 | `bake --check` does not see config changes | engine | done (0.12.0) |
| 133 | Pet anim tables moved from nlerp to slerp | Tractor Pickup | documented (0.8.0, 3d) |
| 134 | Rapier's f32 principal frame drifts on repeated principal inertia | engine | documented (0.8.0, 3d) |
| 135 | gltf-transform `prune` drops single-colour textures | engine | done (0.8.0, 3d) |
| 136 | `GLTFLoader` names every node and the scene in one namespace | engine | done (0.8.0, 3d) |
| 137 | A dedupe test needs an engine-side importer of three | engine | done (0.8.0, 3d) |
| 138 | Menus can't be driven with a controller | Rally, Tractor Pickup | done (menu-nav, 2026-10-18) |
| 139 | A view half's `frame` lost its `this` | Rally | done (menu-nav, 2026-10-18) |
| 140 | The test machine's controllers reach browser tests | Rally, Tractor Pickup | done (menu-nav, 2026-10-18) |
| 141 | `lion-hawk dev` can't serve a game that has its own server | Flight Sim | done (flight-sim port, 2026-12-13) |
| 142 | A touch throttle lever springs back to zero | Flight Sim | done (flight-sim port, 2026-12-13) |
| 143 | Tiled terrain flickers between levels while panning | flight-sim | done (`feat/tiled-terrain-view`, 2026-11-08) |
| 144 | One convex hull per part fills in a concave aircraft part | flight-sim | open |
| 145 | A game's ground look needs more than a plain splat | Flight Sim | done (flight-sim port 2a, 2026-12-19) |

## Entries

### 1. Library upgrades change feel, and range checks don't notice: Rally (Rapier 0.14 → 0.21)
- **What happened:**
  - Rapier's new contact defaults (prediction distance 0.002 → 0.02, max corrective velocity 10 → 3) make hull strikes harsher.
  - Stages run 0.2–1.2% slower, and one verge sample dropped from 54.2 to 25.6 km/h.
  - Every range check still passed.
- **Workaround:** Rapier's defaults were kept, the golden was re-blessed once with metrics, and the change is flagged for a playtest.
- **Engine change:**
  - The physics wrapper (phase 4) should pin integration parameters explicitly per game, so a library bump can't change feel silently.
  - Golden tests should record a "feel" sample set (stage times, bump speeds) alongside trajectories.
- **Status:** done (0.8.0, 3c): `PINNED_DEFAULTS` pins every Rapier 0.21 integration parameter per World; a Rapier bump fails `test/physics-rapier.test.mjs` and the version pin in `test/physics-fixtures.test.mjs`.

### 2. Rapier 0.21 wakes sleeping bodies on their first step: Rally
- **What happened:** marker posts created asleep woke up and fell over.
- **Workaround:** `TrackWorld.afterStep()` puts untouched new posts back to sleep after their first step.
- **Engine change:** `world.spawn({ body: { sleep: true } })` (E-5) must handle this itself.
- **Status:** done (0.8.0, 3c): `body: { sleep: true }` re-sleeps after the first step inside the World (the sleepers pass in `lh.physics.read`); Rally can drop `afterStep()` when it migrates.

### 3. One-sided range checks hide regressions: Rally `verge.mjs`
- **What happened:** the check `[-5, 55]` is effectively "speed must stay under 55 km/h". It can't detect a car that bogs down.
- **Engine change:**
  - The headless helpers should push tests toward two-sided expectations, or toward relative comparisons against a baseline.
  - Rally's check needs a real lower bound, decided after a playtest.

### 4. Flow state lives in the view: Tractor Pickup, Pig Pens, Rally
- **What happened:**
  - Rally: `main.js` owns the flow (`toTitle`, `drive`, `restart`, the results card shown by a 1.5 s `setTimeout`, the hidden-page pause); the `Game` class only owns the run's sub-states.
  - Tractor Pickup: `main.js` sets `g.mode = 'reward'`, and the sim waits on `showDone`/`rewardDone`, which come from view animations.
  - Pig Pens: `driving`, `tool` and `selected` live in `main()`'s closures.
- **Engine change:** scenes own flow (S-4). View animations end with an ack event, which needs scene-scoped listeners (`ctx.on`).
- **Status:** Rally part done in 2c-rally R2–R3; Pig Pens done (2e P2–P4: `tool`, `selected`, `driving` and the per-gesture state in the `farm` scene's `ctx.state`; drive mode is farm sub-state); Tractor Pickup done (2f T4–T5: trip, show ack, reward, bedtime and menus in the farm scene and non-pausing overlays; 2g G1–G6: view halves that read `engine.scene.state` and react to events, the show cutscene acks with `show.done`; 2g G7: the old `main.js` loop, `window.tp` and `window.game` deleted).

### 5. Positional input can't be expressed as actions: Pig Pens, Tractor Pickup
- **What happened:**
  - In Pig Pens, tapping a pig, drags, hose aim, toss and gate taps all carry world x/z.
  - In Tractor Pickup, network claims and host answers are messages, not axes or buttons.
- **Engine change:** a recorded command channel (`engine.command(type, data)`), applied at the step boundary and included in replays (T-9).
- **Status:** done (2d D1, D3).

### 6. Async loading vs synchronous scene `enter`: Rally, Tractor Pickup
- **What happened:** `RAPIER.init()` and Rally's `await loadTrack()` are async, while scene `enter` is synchronous.
- **Engine change:** async init in `boot` before `createEngine`, plus a loading protocol (S-6) that has a synchronous headless path.
- **2c-rally plan:** Rally's entry awaits `RAPIER.init()` before calling `boot` (no engine option: one `await` in the entry is all it needs). Track generation and the Rapier build are already synchronous, so the stage builds in `enter` and during a sim-side `loading` hold (#21). The async part that remains is the three.js track view (a dynamic import), which goes through `view.wait` (#20). S-6 itself stays open.
- **Status:** done (Rally 2c; S-6 protocol 2d D4): `ctx.load({ build, then, hold, frames, settle })` suspends the scene's step and builds in its slot; headless and `?lh-test` count every step as a presented frame, so the path stays synchronous; `settle` waits for `view.wait` (`engine.block`).

### 7. The world must survive menu screens: Rally
- **What happened:** Rally's title is "the menu over the live scene". If title were its own scene, `go()` would dispose the world (S-3).
- **Engine change:**
  - Rally uses one main `stage` scene, with title, pause and results as overlays.
  - Results must not pause, because the car keeps rolling.
  - Restart is a method inside the scene, not a `go`.
- **Status:** done (2c-rally R2).

### 8. Device needs beyond axes and buttons: all
- **What happened:**
  - Rally: a horizontal-only steering slider whose range depends on the viewport; non-linear keyboard ramps; gamepad expo curves; Shift+R.
  - Tractor Pickup: point-to-go needs a 2D radial dead zone.
  - Pig Pens: a fixed stick, active only while driving; mouse tools must not start the stick.
- **2c-rally plan:** Rally's needs land in E1–E3 (#13–#17): function ramps, `shift+` chords, release by `e.code`, press latching, gamepad curves and multi-binding, an x-only slider with a function radius. Still open: Tractor Pickup's radial pair dead zone and vector merge, Pig Pens' scene-scoped stick and pointer filters, `gamepad.mapping`.
- **Engine change:**
  - device options for curves, slider mode, modifiers, and `pointerType`/`button` filters;
  - scene-scoped devices;
  - a per-source vector merge for stick pairs.
- **2d:** pointer filters done (2d D3: `bindPointer` `filter`).
- **Status:** done for Rally's needs; Pig Pens' pad done (2e P-E2, `bindStick({ origin: 'centre' })`, #53). Pig Pens doesn't need a scene-scoped stick: `#drive` is `display: none` outside drive mode, so the pad gets no pointers, and the sim reads `throttle`/`steer` only while driving. Its mouse-vs-tool filter is `bindPointer`'s `filter.button`. Tractor Pickup's radial pair merge planned (2f T-E8: `axis({ pair })` plus a device `map` hook to world-frame axes, #81, #82). gamepad.mapping open.

### 9. UI controls need more than a text label: Tractor Pickup, Rally
- **What happened:**
  - Tractor Pickup's horn is an SVG button; its hold-to-fire button has a filling ring.
  - Rally's menus are rich HTML.
- **Engine change:** custom content in controls (icon or render hook), a `ui.hold` control on engine time, and keyboard/gamepad focus and activation of UI buttons.
- **2c-rally plan:** E4 adds `ui.choice`, `ui.field` and slot adoption (#18); adopted elements keep the game's own content, which covers icon buttons. Still open: `ui.hold`, focus and gamepad activation of UI buttons.
- **Status:** done (2c E4 adoption; 2d D6 `ui.hold`; custom content = adopted markup): `u.hold({ id, label, seconds, action, when })` on engine time, `engine.ui.press/release` (recorded, replayable), `--lh-progress` and `data-lh-down` on the DOM button, Space/Enter on a focused hold; Tractor Pickup's SVG horn and ring ride on slot adoption. Gamepad activation and focus navigation of UI buttons: done with menu navigation (#138).

### 10. `onRender` is a single slot: all
- **What happened:** a game calling `engine.onRender` after `boot` silently disables view-half frames.
- **Engine change:** make it additive and return an unsubscribe.
- **2c-rally:** not needed: Rally renders from its `stage` view half's `frame`, never `engine.onRender`. Stays open for the other games.
- **Status:** done (2d D9): `engine.onRender(fn)` appends and returns an unsubscribe; `boot` keeps its own slot.

### 11. Engine code must not import three/Rapier until builds alias them: all
- **What happened:** the engine lives in its own repo with its own `node_modules`. A bare `import 'three'` in engine source would bundle a second copy of three.js.
- **Workaround:** a workspace test asserts that engine source imports neither.
- **Engine change:** the phase 3 CLI aliases three and Rapier to the game's copies.
- **Status:** done (0.8.0, 3d): `lion-hawk build` bundles with esbuild and the `dedupe` plugin (pinned by an engine-side probe package); each game adopts it at its build step.

### 12. Tests borrowed tools from a parent folder: engine
- **What happened:** the e2e test used esbuild from the old games workspace. It broke once the engine moved to its own repo.
- **Fix:** esbuild became an engine devDependency.
- **Lesson:** test standalone early.

### 13. Short presses fall between steps: Rally
- **What happened:** Rally queues key and pad presses as events (`controls.events`) and handles every one, however short. In the engine, devices write a level once per frame and `apply()` turns levels into edges once per step. A key pressed and released between two device updates, or a `bindHold` tap that starts and ends between two steps, is never seen. On a 120 Hz iPad with a 60 Hz sim this loses taps; Rally's shift buttons fire on `pointerdown` and are tapped fast.
- **Engine change (2c-rally E1):** `createInput` latches a button that any `device()` call set true since the last `apply()`, so it is down for that step even if it was released again. `bindKeyboard` reports a key tapped between two updates as held for one update. `hold`/`set` still override the latch.
- **Status:** done (2c-rally). 2d D7: several taps between steps each count (#41).

### 14. Keyboard feel needs stateful ramps, chords and release by key code: Rally
- **What happened:**
  - Rally's keyboard steering has a rate that grows with how long the key has been held (1.2 → 4.2 /s over 0.35 s), snaps through centre at 6 /s when reversing, and returns at 4.5 /s. The engine's `{ rise, fall }` ramps are constant rates and can't express it.
  - Rally binds R to reset and Shift+R to restart. The engine keyboard has no modifier bindings.
  - A shifted symbol key goes down as one character and comes up as another (`` ` `` / `~`), so releasing by `e.key` can leave it held.
- **Engine change (2c-rally E1):** a ramp may be a function `(value, target, dt, scratch) => value` with a per-axis scratch object; bindings may be `shift+<key>` (wins over the plain key while Shift is down); keys are released by `e.code` as well as `e.key`.
- **Status:** done (2c-rally).

### 15. Enter on a focused button fires twice: Rally
- **What happened:** in 2b, `bindKeyboard` doesn't prevent Enter/Space on a focused button (so the button clicks) but still holds their bindings. Rally binds Enter to `confirm` (Drive on the title, Retry on the results card). After a click on a title choice (say "Stage"), focus stays on that button, so Enter would both click the choice and fire `confirm`, starting a run the player didn't ask for; Space (handbrake) would likewise click whatever is focused. Rally's own keyboard returns early for Enter on a button for this reason.
- **Engine change (2c-rally E1):** Enter and Space on a focused `<button>` belong to the button: not prevented and not bound. This changes 2b's tested behaviour.
- **Status:** done (2c-rally).

### 16. One pad button, two actions: Rally
- **What happened:** pad A is the handbrake while driving and Drive/Retry (`confirm`) on menus. `bindGamepad` maps one action per button index. Rally's left stick also uses a slight expo curve (`0.35·s·|s| + 0.65·s`) after the dead zone.
- **Engine change (2c-rally E2):** a button entry may be a list of bindings; an axis entry may take a curve function as its third element.
- **Status:** done (2c-rally).

### 17. The touch steering slider is the game's own markup: Rally
- **What happened:** Rally's steering is a horizontal slider, not a stick: vertical movement is ignored, travel clamps per axis, there is no dead zone, and full lock is `clamp(innerWidth · 0.12, 60, 110)` px, read when the thumb lands. The slider is Rally's own `#steerBase`/`#steerKnob` (sized from the range), the hint hides while steering, and the pedals show an `on` look while held. `bindStick` clamps radially (so a diagonal drag reduces steering), applies a radial dead zone, takes a fixed radius, and creates its own `.lh-stick` element.
- **Engine change (2c-rally E3):** `bindStick({ axis: 'x' | 'y', radius: number | () => px, base, knob })`: single-axis slider mode, a function radius read on `pointerdown`, adopted base/knob elements (left in place on dispose) with `--lh-r` set on the base; the surface carries `data-lh-active` while driven; `bindHold` marks its element `data-lh-down` while pressed.
- **Status:** done (2c-rally).

### 18. Rich menus vs. a registry of plain buttons: Rally
- **What happened:** Rally's title menu is segmented choices (mode, track, style, theme, obstacles, car), a seed text field with a dice button, and footer buttons; its pause and results cards and settings sheet are styled markup with icons (`❚❚ Pause`, `🎲`). The 2b registry renders plain text buttons in its own container, has no choice or text control, and listens for clicks only inside its own root.
- **Engine change (2c-rally E4):**
  - `ui.choice({ id, options, get, set })` registers one control per option (`<scene>.<id>.<value>`, `aria-pressed`);
  - `ui.field({ id, label, get, set })` is a text input, filled with `engine.ui.fill(id, text)` / `h.fill` / `game.fill`;
  - an element marked `data-lh-slot="<scene>.<id>"` (a `<button>`, or an `<input>` for a field) is adopted as that control: the engine manages its test id, `disabled`, `aria-pressed` and value but never its content; on removal it keeps its place, loses the test id and is disabled;
  - clicks are delegated from the document.
- **Status:** done (2c-rally).

### 19. View halves need the frame time: Rally
- **What happened:** Rally's chase camera, title orbit and the camera's FOV smoothing integrate frame time (`1 - exp(-dt·k)`). View-half `frame(engine, alpha, view)` gets no frame time.
- **Engine change (2c-rally E5):** `view.dt` is the seconds since the previous driver frame during a driver frame, and 0 for renders the driver didn't start (hook renders).
- **Status:** done (2c-rally).

### 20. Async view loads and `settled()`: Rally
- **What happened:** Rally's renderer loads the track view with a dynamic `import()` after the world swaps. `window.engine.settled()` only looks for `data-lh-state` attributes, so a test could screenshot or measure before the track exists.
- **Engine change (2c-rally E5):** `view.wait(promise)` marks the page unsettled until the promise settles (a rejection goes to `window.engine.errors`). This is the view half of S-6.
- **Status:** done (2c-rally).

### 21. A loading toast needs a paint before a synchronous build: Rally
- **What happened:** Rally shows "Building the track…", awaits one `requestAnimationFrame` so the toast paints, then generates the track (0.07–0.23 s) and builds the Rapier world synchronously. Inside the engine the build happens in a step, and all of a frame's steps run before the frame renders, so a toast set in the same step never paints.
- **Workaround (2c-rally R2):** a title change puts the stage in `loading` and the build runs once 0.05 s of engine time has passed (12 steps at 240 Hz). In the browser that spans a few frames, so the toast paints; headless it is just 12 steps. The first build (in `enter`) is immediate, behind the page's own loading screen.
- **Engine change:** S-6's loading protocol should offer "hold N seconds of engine time, then build" as its synchronous path.
- **Status:** done (2c-rally); engine change done (2d D4: ctx.load hold; builds in the same step as Rally's LOAD_HOLD counter).

### 22. Flow and HUD timers on `setTimeout`: Rally
- **What happened:** the results card opens 1.5 s after the finish by `setTimeout` in `main.js`; `GameHud` hides banners, the split pill and the countdown lights with `setTimeout`; the toast too. These break U-5 and can't run headless or under `?lh-test`.
- **Change:** the results timer moves into the stage scene on engine time (R2); `GameHud` and the toast take an engine-time clock (R5).
- **Status:** done (2c-rally).

### 23. Pause was a state of the game's own state machine: Rally
- **What happened:** `Game` had `paused` (with `resumeTo`) and the frame loop skipped `game.step()`/`sim.step()` while paused; `title` and `loading` were states too.
- **Change (2c-rally R2):** pause is the `pause` overlay with `pauses: true`; `Game.pause()/resume()` go away and `paused` no longer appears in Rally's `state` events (nothing listened for it). `title` and `loading` stay as stage sub-states, with the title overlay open in `title`.
- **Status:** done (2c-rally).

### 24. Browser-only defaults inside sim modules: Rally
- **What happened:** `makeBests()` defaults to `globalThis.localStorage` (the purity scan doesn't flag it); new seeds come from `Math.random()` in `main.js` and `menus.js`; settings are loaded and saved in `main.js`.
- **Change (2c-rally R1, R2):** bests take an injected store (in-memory by default), seeds come from `engine.rng('seeds')`, settings are normalised by a pure module and loaded/saved by the browser entry. Rally gets its own purity test, with extra rules for `localStorage`, timers and Rally's view modules.
- **Status:** done (2c-rally).

### 25. Presets can't step the engine to reach a state: Rally
- **What happened:** `rally.debug.screen('countdown', { n })` and `'running'` stepped the game and physics until the state was reached (`runTo`). A preset runs inside a transition; calling `stepN` there would run a step inside the drain.
- **Workaround (2c-rally R3):** presets set the sub-state directly (e.g. `countdown` sets `t` and `countN`), deterministically and without stepping.
- **Engine change:** consider `jump(..., { warm: n })` (T-6's `warm:N`) applied after the transition drains.

### 26. Policies that run slower than the sim: Rally
- **What happened:** the autopilot runs at 60 Hz inside the 240 Hz sim (every 4th step) in the golden and the game tests. A policy is called every step with no per-handle state.
- **Workaround (2c-rally R2):** the `autopilot` policy caches its last output per engine in a `WeakMap` and recomputes every 4 steps.
- **Engine change:** a `policy.every(n, fn)` helper, or a per-handle scratch object passed to policies. Status: done (2d D10): `policy.every(n, fn, { phase })`; see #37.

### 27. Events are delivered after physics, not inside game logic: Rally
- **What happened:** `Game` listeners ran synchronously inside `game.step()`, before that step's physics. Engine events flush at `events.flush`, after physics. A test that teleports the car when it sees a `split` acts one step later than before.
- **Decision:** won't change: flushing at the end of the step is the engine's model (E-13). `test/game.mjs`'s teleport check compares event sequences, which this doesn't change; event times are taken from `e.step`.

### 28. Sim objects live in the scene's `state`: Rally
- **What happened:** view halves only see `engine.scene.state` (the main scene's `ctx.state`), so Rally keeps its `Sim`, Rapier world and track there, next to plain data.
- **Workaround (2c-rally R2):** `ctx.state` holds them; `game.state()` returns a JSON-safe summary for tests and the hook.
- **Engine change:** the phase 4 `World` (E-2) should own the Rapier world and be what view halves read.
- **Status:** done (0.8.0, 3c): each main scene owns a World holding the Rapier world (S-3) and view halves read `engine.world`; games move off `ctx.state` in their migration steps.

### 29. "Active touch overrides" vs. largest-value merge: Rally
- **What happened:** in Rally, an active touch steer (even at 0, thumb resting at the centre) overrode keyboard and pad steering. The engine merges sources by largest |value|.
- **Decision:** won't: holding a key while resting a thumb on the slider is not a real case; accepted.

### 30. First pad only vs. every pad merged: Rally
- **What happened:** Rally read only the first connected gamepad; `bindGamepad` merges all pads.
- **Decision:** won't: merging is harmless for a single-player game.

### 31. Two sets of safe-area variables: Rally
- **What happened:** Rally's CSS reads `--sa-t/r/b/l` (set from `env()` and by its mobile test); the engine injects and the Playwright helpers set `--lh-sa-*`.
- **Change (2c-rally R5):** Rally's `--sa-*` default to `var(--lh-sa-*, env(...))`, so both the old and the engine path work and `openGame` presets apply.
- **Status:** done (2c-rally R5).

### 32. CDP `touchEnd` semantics disagree: Rally, engine
- **What happened:** Rally's mobile test lifts one of two touches with `touchEnd` listing the point that lifts ("CDP: touchEnd lists the points that lift"); the engine's `game.touch.end` sends `touchEnd` listing the points that stay down. Both have passed their own checks.
- **Status:** done. Rally was right: Chromium's `touchEnd` lists the points that LIFT. The engine helper was wrong (fixed, see #43).

### 33. Every debug jump rebuilds the world: Rally
- **What happened:** `engine.jump('stage', preset)` re-enters the stage, so each jump generates the track and builds the Rapier world again (about 0.2 s). `rally.debug.screen` reused the live world.
- **Decision:** won't for now: tests and phones can afford it, and re-entering is what makes presets deterministic. Revisit with S-6.

### 34. Stale browser tooling: Rally
- **What happened:** `test/browser.py` uses selectors that no longer exist (`#gasPad`, `#brakePad`) and `window.rally.pause()`; nothing runs it.
- **Change (2c-rally R8):** deleted; the Playwright suites cover it.
- **Status:** done (2c-rally R8: `test/browser.py` deleted; `window.rally` removed in R9, Rally 0b6fa13).

### 35. A fixed engine seed gives every visitor the same first track: Rally
- **What happened:** `boot` seeds the engine with `?seed` or 1. Once Rally draws new seeds from `engine.rng('seeds')` (#24), every first visit would get the same track; today it's `Math.random()`.
- **Change (2c-rally R5):** the browser entry passes a random `seed` to `boot` (view code may use `Math.random`); `?seed=` and `?lh-test` still fix it.
- **Status:** done (2c-rally R5).

### 36. Can't ask "is this overlay open or pending?": Rally (phase 2c R2)
- **What happened:** results can be requested from several places in one step. A second `overlay('results')` throws "already open" at request time, which is the F2 ruling.
- **Workaround:** Rally's `openOnce` swallows only that error.
- **Engine change:** add `engine.isOpen(name, { pending: true })`, or an `overlay(name, args, { ifClosed: true })` option. Status: done (2d D5): `engine.isOpen(name, { pending })`; an unknown scene throws.

### 37. Policies have no per-handle state or rate: Rally (phase 2c R2; see #26)
- **What happened:** Rally's autopilot runs at 60 Hz inside the 240 Hz sim and keeps controller state between calls.
- **Workaround:** a per-engine WeakMap in Rally.
- **Engine change:** `policy.every(n, fn)`, plus a per-handle scratch object passed as `fn(h, i, scratch)`. Status: done (2d D10): `policy` moved to `lion-hawk/sim` (re-exported by `lion-hawk/test`); every policy is called `fn(h, i, scratch)` with one scratch object per (handle, policy function); `every` follows engine steps and re-anchors after a gap of n steps or more.

### 38. No "a frame has been drawn" signal for deferring heavy sim work: Rally (phase 2c R2; see #21, S-6)
- **What happened:** Rally shows a "Building the track…" toast, waits LOAD_HOLD (12 steps), then builds. With maxCatchUp 12, all 12 steps can run in a single rAF frame, so the toast never paints.
- **Engine change:** a render-ack, either `engine.afterRender(fn)` or a view-side "frame presented" event that the loading protocol can wait on; headless runs treat every step as a frame. Status: done (2d D4: frame acks, engine.onPresent): `engine.time.frames`, `engine.presented()` (the browser driver acks a rendered frame at the start of the next tick), `ctx.load({ frames })`.

### 39. A control can't both trigger an action and be gated: Rally (phase 2c R2)
- **What happened:** the Pause chip opens the overlay directly. A pause key and a chip tap in the same frame then open and close pause. Routing the chip through the `pause` action conflicts with the `when` gate on overlay state.
- **Engine change:** let `u.button({ action: 'pause', when })` press the action with the gate evaluated at tap time, and document "controls press actions; scenes own transitions". Status: done (2d D5): semantics plus docs only; taps already pressed the action for the next step with `when` decided at tap time. Controls press actions; scenes own transitions.

### 40. Determinism makes some comparisons meaningless: Rally (phase 2c R4)
- **What happened:** with the engine's step-exact policies, both runs of the "best kept only if faster" test finish in exactly 167.400 s. That check can no longer tell `min(a, b)` from `a`.
  - Before the port, the old harness's 60 Hz autopilot phase happened to differ between the two runs: 167.72 s vs 167.633 s.
  - The old harness was also phase-sensitive: shifting the phase gave 167.49–168.41 s.
- **Engine change:**
  - `policy.every(n, fn, { phase })` (see #37), so tests can vary phase explicitly.
  - Guidance: when a test compares two runs, perturb one of them on purpose.
  - Status: engine side done (2d D10): `policy.every` takes `{ phase }`; spec T-2 carries the guidance.
- **Game change:** final-pass fix to Rally `test/game.mjs`: run 2 starts one step later (the autopilot's phase shifts), giving 167.400 s vs 167.492 s, and the test asserts the two differ. Status: done for Rally; the engine guidance is open.

### 41. The input latch drops a second tap if no step sees the key go up: Rally (phase 2c R5)
- **What happened:** under manual stepping, two Esc taps with no step between them collapse into one press. A double tap faster than one sim step could do the same.
- **Workaround:** the Rally test steps once between the taps.
- **Engine change:** the latch queues a forced release for the next apply, so press → release → press within one step yields two pressed edges across two steps. Status: done (2d D7): each source counts its rising edges and every one is owed as a press (cap 3).

### 42. `bindHold` lets the button take focus: Rally (phase 2c R5; see #15)
- **What happened:** after tapping a held pedal, Space and Enter belong to that button.
- **Workaround:** Rally prevents focus locally.
- **Engine change:** `bindHold(..., { focus: false })`, default false for pedals: `preventDefault` on `pointerdown`, or `tabindex=-1`. Status: done (2d D8): `focus: false` by default prevents `pointerdown` and `mousedown` on the button.

### 43. Playwright `touch.end(id)` lifted the wrong finger: engine test helper (phase 2c R5; confirms #32)
- **What happened:** `game.touch.end(2)` lifted the steering touch instead of the gas touch.
- **Engine change:** CDP `touchEnd` lists the fingers that lift, not the ones that stay down; `touch.end` now sends exactly the lifted points (test/touch-e2e.test.mjs). A zero-velocity move before the lift did not avoid the fling, so the 150 ms wait stays. Status: done.

### 44. Device ramps use uncapped frame time: Rally (phase 2c R5 review)
- **What happened:** Rally's old controls ramped with `min(0.1, dt)`. The engine's `bindKeyboard` `{rise, fall}` ramps take the driver's raw dt, so a 0.3 s hitch snaps the throttle from 0.58 to 1.0.
- **Workaround:** Rally uses function ramps that cap dt (R6).
- **Engine change:** the driver passes devices a dt clamped like the loop's `maxFrame` (or 0.1 s), or `bindKeyboard` caps dt itself. Status: done (2d D7): the driver passes devices `min(dt, sim.maxFrame)`.

### 45. No query for "is this control enabled?": Rally (phase 2c R5 review)
- **What happened:** Rally's hidden-page auto-pause tells expected tap failures apart by matching the error text (`/is disabled|is covered|no control/`), which is brittle.
- **Engine change:** `engine.ui.enabled(id)`, or a `tryTap(id) → boolean`. Status: done (2d D5): `engine.ui.enabled(id)` and `engine.ui.tryTap(id)` (also on the hook and `h.enabled`/`h.tryTap`); neither throws for a missing, covered or disabled control.

### 46. An overlay view half's `enter` runs before `ui.sync()`: Rally (phase 2c R6)
- **What happened:** when an overlay's view `enter` runs, its buttons are still disabled, so it can't focus the default button.
- **Workaround:** Rally retries focus every frame.
- **Engine change:** `boot`'s refresh should sync the UI before calling view-half `enter`, or add `view.focus(testid)`, applied after the next sync. Status: done (2d D5): `boot` syncs the UI before view-half `enter`, and `view.focus(testid)` focuses once the control exists and is enabled, unless the player moved focus first.

### 47. Under `?lh-test` the driver still renders every frame: Rally (phase 2c R6)
- **What happened:** a test can't observe what `exit` left in the DOM across page calls, because the next automatic render changes it.
- **Engine change:** a full-manual option, `driver.manual('all')` or `?lh-test=render`, that also stops automatic renders. Tests then call `render()` themselves. Status: done (2d D11): `?lh-test=render` (`flags.lhRender`) boots with `driver.manual('all')`; `openGame(…, { render: 'manual' })`; devices still update, nothing steps or renders, so no frame ack.

### 48. `expectTappable` only accepts test IDs: Rally (phase 2c R7)
- **What happened:** Rally's pedals and HUD chips aren't registry controls (they're devices and plain DOM), so `mobile.mjs` keeps local box/hit checks for them. The research predicted `mobile.mjs` would shrink to about 80 lines; measured, it stayed at 197 lines (727 → 797 checks).
- **Size of the migration:** Rally's `src` did not shrink either. It was 4123 lines before the migration (a39cbaf) and is 4316 after (+193, of which +81 is the autopilot moved from `test/` into `src`). The gain is structure, not size: a single flow owner, headless-testable flow, and no wall-clock timers in the sim.
- **Engine change:** `expectTappable`, `expectFitsSafeArea` and `expectNoOverlap` accept any selector or locator. Status: done (2d D11): a string, `{ testid }`, `{ css }` or a Playwright locator; failure messages name the target.

### 49. Commands to a scene under a pausing overlay are dropped: engine (phase 2d D1 review)
- **What happened:** scene-scoped command handlers skip covered scenes, and the command is dropped, not held. That suits positional taps.
- **Rule for Tractor Pickup:** network messages and view acks must be game-wide handlers, or they are lost behind the pause menu. Status: done (2d D12: documented in spec [I-7]). 2f plan: Tractor's overlays never pause (a paused host would freeze its guests), and T-E5 makes the rule enforced for commands declared with a schema (`ctx.command` throws for them).

### 50. Playwright `until` can't wait out a load held by `view.wait`: Rally (phase 2d R1)
- **What happened:** `until`/`step` run in one in-page `evaluate` loop. A load whose settle waits on a view promise (a dynamic import) never settles inside that synchronous loop under `?lh-test`.
- **Workaround:** Rally reverted its stage view's `built` hook, so the track view doesn't block the load.
- **Engine change:** in-page `until`/`step` returns control to Node and awaits `settled()` whenever `engine.loading.phase === 'settle'` with blocks pending, or add a `game.untilLoaded()`. Status: done (0.5.1 final review): `step`, `until` and `untilEvent` pause in Node while a settle is blocked, poll until the blocks clear (bounded `timeout`), then continue; `game.untilLoaded({ maxSteps, timeout })` added. Rally can restore its stage view's `built` hook.

### 51. `policy.every` doesn't restart when the sim behind it is replaced: Rally (phase 2d R1)
- **What happened:** Rally's old autopilot cache was keyed by the `Sim` object. `policy.every` keys its cadence to engine steps only, so after a jump or rebuild it can repeat a stale output for up to n−1 steps. The goldens are unaffected.
- **Engine change:** `policy.every(n, fn, { key: (h) => object })`, which recomputes immediately when the key changes. Status: done (0.5.1 final review): `key(h)` is compared with `===` on every call; a change recomputes at once and re-anchors the cadence.

### 52. `bindPointer`'s `at()` can't tell a move from a press: Pig Pens (phase 2e plan)
- **What happened:** the Hand tool must send nothing while the finger drags (the view turns the drag into a camera orbit) but must still send the 0.75 s press on the tractor. `at(clientX, clientY, event)` gets `undefined` as the event for both the coalesced move and the press that `update(dt)` sends, so it can't return `null` for one and a payload for the other.
- **Engine change:** pass the phase: `at(clientX, clientY, event, phase)`. Status: done (2e P-E1).

### 53. A fixed-centre thumb pad vs the floating stick: Pig Pens (phase 2e plan; see #8)
- **What happened:** Pig Pens' drive pad (`#stick`, 132 px, bottom left) is always visible while driving and deflects from its own centre on the first touch (`main.js:489-497`, travel 36% of its width, no dead zone). `bindStick` with an adopted base hides the base when idle, moves it under the thumb and reads zero on the first touch.
- **Decision:** add `bindStick({ origin: 'centre' })`: the origin is the base's centre at pointerdown, the down position is the first move, and the base is never hidden or moved. The floating stick would change the feel of the main drive control. Status: done (2e P-E2).

### 54. Screen-space aim offsets under a finger: Pig Pens (phase 2e plan)
- **What happened:** with a finger, Grab lifts the held animal to 80 px above the finger, eased over 0.18 s, and the Hose aims 55 px above it (v2 spec §16.2). Both are screen-space offsets eased per frame in `main.js`, so they can't be a sim input as they stand.
- **Workaround:** the view's `at()` sends a second ray (`aim`) through the lifted point; the sim takes plane hits from both rays and blends them over 0.18 s. The start and end points are the same as before; the path during the ease is a world-space blend, not a screen-space one (flagged for the playtest).
- **Engine lesson:** send rays, not hits, in positional commands. The sim then does all picking, and replays reproduce it. Status: done (2e P3, P6).

### 55. A tap acts on what was picked at pointer down: Pig Pens (phase 2e plan)
- **What happened:** `main.js` classifies the Hand's target on pointerdown and acts on it at the tap; `bindPointer`'s `tap` carries the up position.
- **Workaround:** the sim keeps per-gesture state (`ctx.state.gesture = { tool, pointer, down, target }`), picked on `down`, used on `tap` and `press`. A gesture also finishes with the tool it started with.
- **Engine change:** none; per-gesture state is game state. Status: done (2e P3); engine won't.

### 56. A long press on capped device time runs slow at low frame rates: Pig Pens (phase 2e plan)
- **What happened:** the v2 spec's defect 8 ("press and hold did not start the drive at a low frame rate") was fixed with a 750 ms `setTimeout`. `bindPointer` counts the press on device time, which the driver caps at `maxFrame` (0.1 s for Pig Pens, #44). Below 10 fps the hold still fires, but later in wall time (at 5 fps, about 1.5 s).
- **Decision:** accepted for 2e (ruling: engine time, no timers); flagged for a real-device check.
- **Engine change (maybe):** a `press` option that counts uncapped frame time. Status: done (2f T-E9: `bindPointer({ uncapped })`, `ui.hold({ wall })`, devices get raw time); Pig Pens adoption open (final pass).

### 57. A game-owned event queue next to engine events: Pig Pens (phase 2e plan)
- **What happened:** `createSim` pushes events into its own `sim.events` (at most 64 queued) and `main.js` drains them once per frame for sound and hints. The phase-0 golden drains them per step.
- **Workaround:** a `post` system drains `sim.events` into `engine.emit` every step (so the cap now applies per step). The farm's own events use other types (`FARM_EVENTS`), so the engine-path test can filter them and compare against the phase-0 golden.
- **Engine change:** `kit-herd` (phase 7) emits through the engine. Status: done for Pig Pens (2e P2 bridge); kit open.

### 58. The game's RNG and seed live outside the engine streams: Pig Pens (phase 2e plan)
- **What happened:** `createSim` seeds its own mulberry32 from `opts.seed` (default 1); every first visit gets the same farm. `engine.rng` streams are not used.
- **Workaround:** the farm passes `args.seed ?? engine.seed`; `boot`'s default seed 1 matches today's default, so unlike Rally (#35) the fixed first farm is kept.
- **Engine change:** game randomness on `engine.rng` streams when the herd moves into `World`/kits (phases 4 and 7). Status: open.

### 59. Camera gestures need a second pointer tracker on the same canvas: Pig Pens (phase 2e plan)
- **What happened:** the canvas carries the tools (positional commands) and view-only camera gestures: one-finger Hand orbit after 10 px, two-finger orbit/pan/pinch, mouse right/middle drag, wheel, and the drive chase drag. `bindPointer` owns the tool gesture and cancels it on a second finger, but has no way to hand the multi-touch gesture to the view.
- **Workaround:** a view-only listener on the same canvas keeps its own pointer map; it and `bindPointer` agree on the Hand's orbit through `at()` (#52). Two trackers could disagree about which finger came first.
- **Engine change (maybe):** a view camera-gesture helper, or a `bindPointer` callback for the multi-touch gesture. Status: done (2f T-E9: `bindGesture`); Pig Pens adoption open (final pass).

### 60. Sim inputs computed per frame in the view: Pig Pens (phase 2e plan; part of #4)
- **What happened:** besides the flow state (#4), `main.js` feeds the sim from frame-time code:
  - it eases the hose nozzle per frame and passes the eased value to `sim.setHose` as the spray source, which the zooming pigs use, so the sim depends on the frame rate;
  - it sets the tractor's input and calls `rightIfTipped` per frame;
  - it eases the grab lift per frame;
  - it flips `lay.coop.open` directly;
  - it limits Feed taps on `performance.now()`.
- **Change:** each moves into a farm system or handler on engine time (`farm.ease`, `farm.keys`, `toggleDoor`, `TOSS_GAP`). Status: done (2e P2–P4).

### 61. `pointercancel` counted as a lift: Pig Pens (phase 2e plan)
- **What happened:** `main.js` handles `pointercancel` with the same `end` as `pointerup`, so a touch the browser cancelled (iOS) could still count as a tap and select, toss or act.
- **Change:** `bindPointer` sends `cancel`, never a tap. This is a user-visible fix, listed in the plan's parity table. Status: done (2e P3 2dff968).

### 62. Stale browser scripts and print-only tests: Pig Pens (phase 2e plan; like #34)
- **What happened:**
  - `test/interact*.mjs` and `shot.mjs` use hard-coded `/opt/pw-browsers` and `/mnt/user-data/outputs` paths, `window.piggies`, and a removed `look` tool. Nothing runs them.
  - The headless scripts (`day`, `door`, `food`, `gates_fox`, `grain`, `hose`, `nan`, `night`, `scenarios`, `tractor`, …) print results; `npm test` runs only the golden.
  - `createSim` ignores the `hour` option that `day.mjs`, `grain.mjs` and `gates_fox.mjs` pass, so `gates_fox.mjs`'s fox part never starts a visit.
- **Change:** the browser scripts are deleted, and the e2e suite covers their flows. `nan.mjs` becomes an engine-path invariant test, and the v2 spec's §13.1 facts are asserted in `sim.test.mjs`; the other tuning scripts stay manual. Status: done (2e P5; P9 c7af1cc deleted the browser scripts).

### 63. Safe areas read `env()` directly: Pig Pens (phase 2e plan; like #31)
- **What happened:** `template.html` uses `env(safe-area-inset-*)`, which Chromium can't emulate, so the Playwright presets' `--lh-sa-*` variables don't apply.
- **Change:** `var(--lh-sa-X, env(safe-area-inset-X, 0px))` everywhere. P8 also measures the Get out button, which its CSS makes (earlier estimate superseded) tall (under the 44 px guideline); no restyling in 2e: measured 101.7 × 42 px (2e P8). Known gap: the e2e asserts `{ min: 40 }` only, and the restyle is planned in the final pass. Status: done (2e P6, P8); Get out restyle open.

### 64. No finite invariant before the World: engine, Pig Pens (phase 2e plan)
- **What happened:** [T-1] says a `finite()` invariant over every `xf` and body is always on, but there is no `World` yet (phase 4), so nothing checks. `nan.mjs` checks the birds' positions by hand.
- **Engine change:** `invariants.finite(select, label)` in `lion-hawk/test`, naming the path, seed and step. (2e P-E3)
- **Status:** done (0.8.0, 3c): the always-on `finite` check runs over the pose pool and every body's velocities after each headless step (`worldFinite`).

### 65. No helper for mouse gestures on world points: engine, Pig Pens (phase 2e plan)
- **What happened:** `game.touch.*` resolves `{ world }` targets through `view.project`, but desktop presets have no touch, and Pig Pens' tools need left clicks and drags on world points (and right-drags for the camera).
- **Engine change:** `game.point(target)` exposes the resolver for `page.mouse`. Status: done (2e P-E4).

### 66. The old loop zeroed its remainder after a capped frame: Pig Pens (phase 2e plan)
- **What happened:** `main.js` set `acc = 0` whenever it ran 4 catch-up steps, even with less than one step left over; the engine loop keeps a sub-step remainder after the cap (`acc %= dt`).
- **Decision:** won't change: it only shifts the next step's phase by less than one step and is invisible.

### 67. Audio unlock needs a user-gesture hook: Pig Pens (phase 2e plan)
- **What happened:** Web Audio must be unlocked from a user gesture. `main.js` calls `sound.unlock()` from each game control's handler, but registry controls and devices give the game no first-gesture hook.
- **Workaround:** the view adds one capturing `pointerdown`/`keydown` listener on the document, so audio now unlocks on any first tap or key (flagged as a small change).
- **Engine change:** an audio service with its own unlock. Status: open (audio service).

### 68. Goldens compare to 6 digits; bit-exact comparison needs its own test: Pig Pens (phase 2e P2)
- **What happened:** to prove the engine path reproduces `farm-seed3.json` exactly, P2 needed an extra `deepStrictEqual` against a direct `createSim` run, because `golden()` rounds to 6 digits.
- **Engine change:** `golden(file, value, { exact: true })`, which skips rounding. Status: done (2f T-E2; the file records `exact`, and a mode mix throws).

### 69. Control `when`/`get` receive the engine, not the scene context: Pig Pens (phase 2e P2 review)
- **What happened:** farm controls read `e.scene.state`, which is always the main scene's state. That breaks for overlay controls and after re-entry.
- **Workaround:** close over `ctx.state` from `ui(u, e, ctx)`.
- **Engine change:** pass `ctx` as a second argument (`when(engine, ctx)`, `get(engine, ctx)`, `set(v, engine, ctx)`), or document the closure pattern. Status: done (2f T-E1: the control's own scene ctx, and game-wide command handlers get the main scene's ctx).

### 70. Headless has no `h.debug`: Pig Pens (phase 2e P3)
- **What happened:** tests call `h.engine.game.debug(h.engine)` by hand.
- **Engine change:** a memoised `h.debug` getter, mirroring `window.engine.debug`. Status: done (2f T-E2).

### 71. Events emitted outside a step appear only after the next step: Pig Pens (phase 2e P3)
- **What happened:** a debug or preset call that emits an event, outside any step, isn't visible in `h.events` until a step flushes it. Tests have to call `h.step(1)` first.
- **Engine change:** flush on read in `since()`/`h.events`, or document the behaviour clearly in T-4. Status: done (2f T-E2: `engine.flushEvents()` outside a step, called by `h.events`, `h.since` and the hook's `events.since`).

### 72. Command data is passed by reference when not recording: Pig Pens (phase 2e P3 review)
- **What happened:** the farm scene stores `d.ray` and `d.aim` from a command in the held grab state. If the view reuses ray arrays to avoid allocation, that state changes underneath it. Recording copies the data, so tests don't see this.
- **Rule for games:** the view sends fresh arrays per command, or the handler copies the arrays it keeps.
- **Engine change:** document this in the command spec; optionally add a debug-mode freeze of command data. Status: done (2f T-E1: command data is always checked as plain JSON and delivered as a copy, recording or not; a behaviour change for callers that passed non-JSON data).

### 73. `view.project` returns no depth or on-screen flag: Pig Pens (phase 2e P6–P7)
- **What happened:** the HUD has to project with the camera itself to hide labels behind the camera. Playwright's `game.point` can't reject points that are off-screen or behind the camera.
- **Engine change:** the `view.project` contract returns `{ x, y, z, onScreen }`, and `game.point` throws when a point is behind the camera or off-screen. Status: done (2f T-E10: `{ x, y, z, onScreen }`; `game.point` refuses off-screen).

### 74. `openGame` has no init-script hook: Pig Pens (phase 2e P8)
- **What happened:** a test can't stub WebGL or other globals before the page boots, so the "no WebGL" frame guard has no browser test.
- **Engine change:** `openGame(browser, url, { initScript })`, passed to `context.addInitScript`. Status: done (2f T-E10: `openGame({ initScript })` on the context).

### 75. Network messages are handled on arrival, between frames: Tractor Pickup (phase 2f plan)
- **What happened:** `host.js` and `guest.js` subscribe to the transport's `message` events and change the game inside the callback, whenever the data channel delivers (WebRTC) or when the in-memory hub ticks (tests). Nothing records those changes, so no tape can replay a room, and a test can count handled messages with no step run (`mp.test.mjs`: "the rate limits count in wall time: with the game frozen").
- **Change:** a port (`lion-hawk/net`) turns every transport event and message into a game-wide command (`net.open`, `net.peer`, `net.frame`, `host.*`, `guest.*`) with `from`, `at` and `reliable`; the syncs handle them at the next step's `input.apply`. In the browser that is the same frame (the step after the message); in the frozen-frame test it is never, until a step runs: that test is the engine-path sweep's one named exception (2f T7).
- **Status:** done (2f T-E6 port; T6–T7: handled at the next step; sweep 98/99 on `TP_MP=engine`, the frozen-frame rate test the one by-design exception; relay rate drops 1178 → 1137 from the window phase only).

### 76. Two clocks in the net code: wall time and the frame's step stamp: Tractor Pickup (phase 2f plan)
- **What happened:** the syncs read `clock()` (`performance.now`) for rate limits, the silence watchdog, horn and regrow limits, trust following and the barn hold, and take `now` (the frame time less the time still owed, M-69) for sending and interpolation. The engine had neither: its `time.sim` stops while the tab is hidden, which would make a returning host's stamps lag its guests' by the hidden time and freeze their interpolation for tens of seconds.
- **Change:** `engine.time.wall`, the stamp of each step on an injected clock (N-4): the browser driver passes the rAF timestamp and each step is stamped as M-69 does; headless steps are `1000/hz` apart from `wall0`. Messages carry their arrival time as `at`; the syncs' clock is `at` while a message is handled and `time.wall` otherwise.
- **Status:** done (2f T-E3).

### 77. The player number is game state; the transport knows only peer ids: Tractor Pickup (phase 2f plan)
- **What happened:** the reserved source key on a network command can only be the transport's peer id: the host assigns player numbers (`byPeer`), and a guest's frame names its own sender, which the host overwrites before decoding (`setUint8(1, n)`, M-50).
- **Change:** commands carry `from` (the peer id); the host maps it to a player. The port decodes frames with their claimed sender, and the host drops a frame whose sender is not that peer's number. The one difference from today: an empty frame with a wrong sender no longer counts as "heard" for the silence watchdog (it was decoded under the overwritten sender before).
- **Status:** done (2f T-E5/T-E6 reserved keys, the port fills `from`; T6: the host drops a frame whose sender is not the peer's player).

### 78. Binary replica frames vs plain-JSON tapes: Tractor Pickup (phase 2f plan)
- **What happened:** replica frames are `ArrayBuffer`s; tapes must be plain JSON ([T-9]).
- **Change:** the port decodes frames (`decodeFrame`, the N-3 check) and issues `net.frame` with `frameToJson`'s plain form; the sync gets `frameFromJson`'s decoded form, the same values `decodeFrame` gave. Binary stays in the outbox and on the wire only. A guest's tape then replays without its host (2f T8).
- **Status:** done (2f T-E4, T-E6, T6, T8: guest and solo tapes are plain JSON, log `net.frame` commands and replay alone).

### 79. The show writes sim animals from the view, paced by the voice: Tractor Pickup (phase 2f plan)
- **What happened:** `ui/show.js` sets each rider's `state = 'show'` and tweens its `x/y/z/yaw` (a sim object) from the view, with waits on `setTimeout` and on the voice's promises; the layout depends on the screen (portrait vs landscape). After the show the herd walks the animals into the barn from wherever the view left them, so the sim's next state depends on the view.
- **Decision:** the show stays a view cutscene (word timing is the voice's, which the sim cannot know). At the `show` cue the sim freezes the riders (`state = 'show'`); the view animates copies and ends with a game-wide `show.done { spots }` carrying where each animal stands, which the sim applies before `finishShow`. Replays reproduce it (the spots are in the tape).
- **Cost (playtest):** other players see your riders stay in the trailer during your show; today they see them hop out to the line-up.
- **Status:** done (2f T4: `show` event, `show.done { spots, gen }` places riders before `finishShow`; 2g G3: the view animates copies of the riders, its waits count `update(dt)` time on the raw frame time, and the ack always carries the `show` event's `gen`).

### 80. A guest's welcome needs its new farm synchronously: Tractor Pickup (phase 2f plan)
- **What happened:** `guest.js`'s `applyWelcome` calls `onFarm(seed, you)` and uses the returned game at once. A farm rebuilt through `ctx.load` arrives later.
- **Change:** `onFarm` may return `null`; the welcome then waits exactly as a welcome deferred by a show does (M-19: frames go to the store, the host's keyframe is kept), and `sync.farmReady(game)` applies it. The farm pipeline is suspended while the load runs, so `before`/`after` never mix the old game with the new farm's data.
- **Cost (playtest):** a guest's farm appears one step and one presented frame after the welcome.
- **Status:** done (2f T5 host; T6 guest: welcome deferred, `farmReady` applies it after `ctx.load`; one step later than the old path, parity row 23; two repair tests step 2).

### 81. The reverse cone is screen-relative; a world vector can't say "down": Tractor Pickup (phase 2f plan)
- **What happened:** point to go (C-2, C-8) wants the stick in the world frame (camera heading plus stick angle), but reversing depends on the stick's screen angle (within 35° of straight down), which a world-frame vector loses once the camera lags the tractor.
- **Change:** the device `map` hook writes `goX`/`goZ` (world frame, length = stick distance) and a `goBack` button decided on the screen angle (`stickToWorld`); `pilot.drive` reproduces `pilot.update` within 1e-9 (2f T3's property test).
- **Status:** engine half done (2f T-E8: the game's map `to` gets the screen-relative stick; the sign is the game's); sim half done (2f T3: `stickToWorld` keeps the cone on the screen; `pilot.update`/`drive` share one core); view adoption done (2g G1: the stick, keys and pad share one map through `stickToWorld`, with `PILOT.revCone` for `goBack`). How it feels under a swinging chase camera is on the 2g playtest list.

### 82. Keys override the stick and a pad overrides both, vs a length merge: Tractor Pickup (phase 2f plan)
- **What happened:** `ui/input.js` `read()` lets any held direction key replace the stick and any moved pad stick replace both. The engine merges sources per action (largest |value|), and a pair by vector length.
- **Decision:** accept the length merge (a held key is length 1 and wins over a partial stick anyway); flagged for the playtest.
- **Status:** accepted (2f T-E8: longest vector wins, ties to the first source); on the 2g playtest list; `goBack` is a button ORed across devices, so S on the keys with the stick forward drives the stick's way in reverse.

### 83. Holds measured on `performance.now` vs capped engine time: Tractor Pickup (phase 2f plan)
- **What happened:** the parent gear (2 s), the wake button (5 s) and the show's skip (1 s) are `holdToFire` on `performance.now`. `ui.hold` counts engine time, which `maxCatchUp` caps: below 20 fps a 5 s hold would take longer in wall time (as #56).
- **Change:** `ui.hold({ wall: true })` counts `engine.time.wall` from the press; headless that is virtual and deterministic.
- **Status:** done (2f T-E9 engine; T4–T5: parent 2 s, skip 1 s, wake 5 s as `ui.hold({ wall: true })`; 2g G2–G4: the gear, skip and wake buttons are adopted markup; G6: touch tests of the wake hold). The feel on a real iPad is on the playtest list.

### 84. Player records in browser storage are read by the flow: Tractor Pickup (phase 2f plan)
- **What happened:** `main.js` loads progress, settings and bedtime from `localStorage` and the flow reads them (the start screen needs a paint choice, hats ride on boops, the reward unlocks paints and hats, power sets the tractor).
- **Change:** the sim owns them: the entry passes the stored records as scene args (clamped as today), menus change them through commands, and the sim emits `progress`, `settings` and `bed` events that the entry saves. Tapes carry them in the args.
- **Status:** done (2f T4: sim owns progress/settings via commands; events carry copies; 2g G4: the entry loads the stored records as the farm's args, clamped, and saves the `progress`, `settings` and `bed` events).

### 85. Bedtime counts in epoch time across reloads and hidden tabs: Tractor Pickup (phase 2f plan)
- **What happened:** bedtime is stored as a `Date.now()` time so it counts while the page is closed or hidden; `stepBedtime` reads `Date.now()` every step.
- **Change:** the entry sends `clock { date }` once a second and on becoming visible; `bed.set` carries the date it was set. The check runs in the farm step against the last date.
- **Cost (playtest):** the last drive starts up to a second late.
- **Status:** done (2f T5: bedtime checked each step against the last `clock`/`bed.set` date; 2g G4: the entry sends `clock { date }` at 1 Hz and when the page becomes visible).

### 86. `randomSeed()` with `Math.random` inside a sim module: Tractor Pickup (phase 2f plan)
- **What happened:** `src/sim/rng.js` exports `randomSeed()` (`Math.random`), which the purity scan flags; its unit test imports it from there.
- **Decision:** it stays, as the purity test's one allowlisted line, and the test also checks that no sim module calls it. New farm seeds in the sim come from `engine.rng('seeds')`; the entry seeds the engine randomly per visit (Rally #35).
- **Status:** done (2f T1: the one allowlisted exception in the purity test; no sim module calls it).

### 87. Per-step sound cues computed in the frame loop: Tractor Pickup (phase 2f plan)
- **What happened:** `main.js`'s `stepSounds` runs after each `game.step` and reads wheel contacts to fire `whee`, `cheer` and the sandbox's squelch; the view cannot see steps.
- **Change:** the farm step emits `whee`, `cheer` and `squelch` events; the view plays them.
- **Status:** done (2f T3: `whee`/`cheer`/`squelch` events in `stepSounds` order; 2g G1: the farm view half plays them).

### 88. Tests poke sync internals: Tractor Pickup (phase 2f plan)
- **What happened:** the mp suites replace `sync.after`, wrap `sync.handlers.claim`, reassign `w.host.game` and call `sync.before` directly.
- **Change:** the farm step looks the sync up on `state.net` every step and calls its methods by name; the engine-path harness exposes `game` with a setter. No test file changes.
- **Status:** done (2f T6–T7: per-step sync lookup and the harness `game`/`sync` accessors keep them working).

### 89. The vendored `handshake.js` stays game-side: Tractor Pickup, engine (phase 2f plan)
- **What happened:** spec §10 leaves Handshake vendoring open; Tractor's contract test reads `src/net/handshake.js` by path and checks its first line.
- **Decision:** keep it (and `session.js`) game-side in 2f/2g; the engine's room link takes a Room object and imports nothing from it.
- **Status:** open (spec §10).

### 90. Systems keep running while a scene loads; only `step` is suspended: engine, Tractor Pickup (phase 2f plan)
- **What happened:** [S-6] suspends a loading scene's `step` hook, but `ctx.system`s keep running. A farm pipeline built from systems would step the old game (or none) during a rebuild.
- **Decision:** Tractor's whole pipeline is the farm scene's `step` hook (as Rally's stage), so a load suspends it; command handlers still run and only record.
- **Status:** done for Tractor (2f T3: the whole pipeline is the farm `step` hook, goldens bit-exact); engine-level rule still open.

### 91. Schema-derived binary commands would change the wire: Tractor Pickup (phase 2f plan)
- **What happened:** the round asks for a schema-derived wire codec; Tractor's event messages are JSON today, and NET_VERSION 3 devices are deployed.
- **Decision:** the engine builds both codecs (`json`, `binary`) from the same schema; Tractor uses `json`, so its wire is unchanged, NET_VERSION stays 3, and an old-path device plays with an engine-path one (2f T7's interop test). Adopting `binary` is a NET_VERSION 4 decision for a later release.
- **Status:** built, not adopted (2f T-E5: `wireCodec` json + binary; fixed/angle quantise like the replica; NET_VERSION stays 3).

### 92. A summed wall clock drifts; recorded wall stamps are not replayed: engine (phase 2f T-E3)
- **What happened:** the first `time.wall` added `1000 / hz` each virtual step, so 60 steps at 60 Hz read 999.9999999999991. This is the same class of bug as phase 2a's `time.sim`. Two tests were relaxed to hide it.
- **Decision:**
  - The virtual wall is computed, not summed: `wallBase + (step - wallBaseStep) * 1000 / hz`, re-anchored on every real stamp. The strict tests were restored.
  - Tapes carry only `wall0`, so a browser-recorded tape replays with a virtual wall. Wall-dependent state must not feed tape-checked sim results.
- **Status:** fixed (fix round 1).

### 93. A late peer's virtual wall is an ulp off the hub's: engine (phase 2f T-E7)
- **What happened:** `mp()` sets the hub to `k * 1000 / hz`. A peer that joins at step `j` reads `wall0 + m * 1000 / hz` with `wall0 = j * 1000 / hz`, which differs from `(j + m) * 1000 / hz` by one ulp in about a quarter of cases at 60 Hz.
- **Decision:** tests compare a late peer's wall with a tolerance. The exact fix, if one is ever needed, is a `createEngine({ wallStep0 })` option: wall0 becomes 0 and the base step becomes `-wallStep0`, so the virtual wall is `(j + n) * 1000 / hz`. Tapes would carry it.
- **Status:** open.

### 94. The hub drops at send, so in-flight messages still land after a blackout starts: engine, Tractor Pickup (phase 2f T-E7)
- **What happened:** the plan's mp test expected nothing to arrive once `hub.drop` returned true, but with a 200 ms delay the messages already sent still land. The hub decides a drop at send time, as Tractor's `link.js` did.
- **Decision:** keep drop-at-send. Moving it to delivery would change Tractor's blackout tests. The test now asserts that in-flight messages land, then that nothing new arrives.
- **Status:** kept.

### 95. `engine.overlay` throws on an overlay already open or pending: engine, Tractor Pickup (phase 2f T4)
- **What happened:** Tractor can reach the same overlay from a cue, a command or a hold, so it can request the overlay again. `engine.overlay(name)` throws in that case, so every caller needs an `isOpen(name, { pending: true })` guard. Tractor wraps this in `flow.open`.
- **Decision:** the guard stays game-side for now. If a second game needs it too, add `engine.overlay(name, args, { once: true })` (a no-op when already open or pending).
- **Status:** done (0.7.3, 3a): `engine.overlay(name, args, { once: true })` is a no-op when the overlay is open or pending, and is never recorded; Tractor can drop `flow.open`'s guard.

### 96. Host diffs that arrive while a guest farm builds are dropped until the next keyframe: Tractor Pickup (phase 2f T6)
- **What happened:** diffs that land during the one- to two-step farm build go into the store, then `useFarm` clears the store and re-applies only the kept keyframe. Anything that changed in those steps is stale until the next host keyframe.
- **Decision:** accept it. The old show-deferred path did the same, and it settles within M-58.
- **Status:** accepted.

### 97. An interop test that only checks the guest's view passes with the guest→host link cut: Tractor Pickup (phase 2f T7)
- **What happened:** the first interop test compared `disagreements()`, which reads the guest's view. The host gets the roster from the JSON hello, so a probe that dropped every guest→host frame still passed.
- **Decision:** multiplayer parity tests assert both directions: the host has the guest's train, the guest's paint, and a claimed and granted cross-path boop. A drop probe proves each direction can fail. Engine-level, `mp()` might offer a `both(w, check)` helper later.
- **Status:** fixed (fix round 1).

### 98. The sim reads `time.wall`, so browser-recorded tapes would not replay exactly: engine, Tractor Pickup (phase 2f T8)
- **What happened:** Tractor's sim reads the wall clock in its syncs (`game/net.js`: rate limits, the silence watchdog, hello/horn/regrow timers, the barn wait), in `sync.before`/`after` (placing the other tractors the herd reacts to), and in three `ui.hold({ wall })` controls. Headless and `mp()` engines run a virtual wall, so their tapes replay exactly. A browser tape would carry only `wall0` and replay on a virtual wall, so it would diverge after a hitch or a hidden tab (#92).
- **Decision:** browser recording stays out of scope ([T-9]); no tests may assert on browser-recorded tapes. If browser recording lands, tapes must carry per-step wall stamps and replay must feed them back as real stamps.
- **Status:** open.

### 99. Playwright bindings resolve asynchronously, so a two-page bridge needs sequence numbers: engine (phase 2g G-E1)
- **What happened:** an exposed binding call may reach Node after the `evaluate` that caused it has resolved. Events can also reach a page before the game creates its transport.
- **Decision:** every bridge call carries a sequence number, and `room.step` waits until Node has each page's calls. An init-script stub queues early events and replays them in a microtask after `bridgeTransport()`, so the port is created in the same turn. Reloading a `peers()` page is unsupported, because the counter would restart and the bridge would stall.
- **Status:** done (0.7.1).

### 100. `untilLoaded` right after `game.command` returns at once: engine, Tractor Pickup (phase 2g G1)
- **What happened:** `game.command('farm.new')` only queues the command until the next step ([I-7]). `untilLoaded` checks `engine.loading.active` before stepping, finds no load, and returns 0.
- **Decision:** Tractor's test steps once between the two calls. Engine option: headless and Playwright `untilLoaded` keep stepping while `engine.commands.pending` > 0 (`untilEvent` already steps). Drop Tractor's extra `step(1)` when it lands.
- **Status:** done (0.7.3, 3a): headless and Playwright `untilLoaded` first take the step that delivers the commands pending at the call (commands the stepped systems issue do not hold it); `window.engine.commands`.

### 101. `bindStick` places an adopted floating base by its centre: Tractor Pickup (phase 2g G1)
- **What happened:** `bindStick` sets `left`/`top` to the thumb point, but Tractor's CSS placed the box's top-left at thumb − R.
- **Decision:** the adopted base gets the class `lh-stick` with `translate(-50%, -50%)`. The old path is unchanged.
- **Status:** worked around (the class became the game-owned `tp-stick` in 2g G2). The engine could document the centre anchoring.

### 102. The view writes sim animals for other players' carried riders: Tractor Pickup (phase 2g G1)
- **What happened:** `players.drawAt(now, herd)` places other players' carried animals in `game.herd` every frame (M-65). It moved unchanged into the farm view's `frame`, which breaks "view halves never write the sim". A tape recorded in a room could depend on frame timing.
- **Decision:** kept in G1, which moved code without rewriting it (no room is bound in G1, so it never runs). The G1 review found it is wider: `players.sample(now)` also advances the forecast state (`last`, the error fade, the `next` record) that the sim's `before` reads. G5 must give the view a read-only `players.poseAt(now, out)` and draw carried riders from a view pose-override map (as #79).
- **Outcome:** G5 added `players.poseAt(now, out)`: the view's own forecast per player, fed the same records, so nothing the sim's step reads moves. The farm frame draws other players' trains and carried riders from that map. The G5 review found the remote rider poses had no `type` (animals3d threw every frame); the fix copies `type` and `golden` and a two-page test covers it. G7 deleted `drawAt` with the old `main.js`.
- **Status:** fixed.

### 103. A failing `assert.equal` on a DOM node can use gigabytes: engine, all games (phase 2g G-E2)
- **What happened:**
  - A half-finished G-E2 test file grew to 16 GB in about 10 seconds, and the user's machine ran out of memory.
  - When `assert.equal` fails on a happy-dom node, Node inspects the node's whole window (about 2.2 MB of text). Its diff then takes memory quadratic in the line count.
  - On a 32-core machine, `node --test` ran about 31 files at once, so several such failures together exhausted memory.
- **Decision:**
  - DOM nodes are compared by identity through `same()` in `test/helpers/dom.mjs`. A guard test rejects `assert.equal`/`deepEqual` on node expressions (it catches common shapes, not plain variables).
  - Every unit test script runs `--test-concurrency=4`.
  - Agents run suites in a capped scope with a node heap limit below the cap, so a runaway dies inside node and the user gets no KDE low-memory notice.
- **Later (2g G4):** with `--test-concurrency=4`, the Tractor unit suite and the games workspace suite still peak at about 1.1–1.2 GB, because four Rapier processes run at once. A 1 GB cap OOM-killed them. The rule is now `MemoryMax=2G` with a 512 MB node heap per process for unit and workspace suites, and 3 GB (2 GB heap) for one browser suite at a time.
- **Status:** fixed.

### 104. Late game markup needs re-adoption: engine, Tractor Pickup (phase 2g G2)
- **What happened:** uiDom adopted `data-lh-slot` markup only when a control first appeared. Tractor's `menus.js` builds each screen after its overlay registers its controls, and removes the screen on close. So pre-made markup would be destroyed, and late markup was never used.
- **Decision:** in 0.7.2, a sync swaps an engine-made control onto a slot element that appears later, and re-adopts or falls back when an adopted element leaves the document. `ui.adopt()` forces the swap at once. Without a `MutationObserver`, late adoption happens only through `adopt()`.
- **Status:** done.

### 105. A view half cannot read its overlay's open args: engine, Tractor Pickup (phase 2g G4)
- **What happened:** the sim opens the `sleep` overlay with `{ quiet }` (a sleep restored at boot is quiet: no spoken goodnight and no dusk wait). The view half needs `quiet` to decide whether the wake button shows at once or after `BED.dusk`. Overlay args do not reach view halves.
- **Workaround:** the sleep half reads the latest `sleep` event from `engine.events.since(0)`. If the log has lost it (more than 256 events in between, or a boot-time open before any flush), it assumes quiet, so the button is never hidden for good.
- **Engine change:** pass the overlay's args to its view half (`enter(engine, view, args)`, or `engine.scene.overlayArgs(name)`).
- **Status:** done (0.7.3, 3a): view halves enter as `enter(engine, view, args)`, and `engine.scene.overlayArgs(name)` returns an open overlay's args.

### 106. `?fps` times Rapier by wrapping the sim world's `step` from the view: engine, Tractor Pickup (phase 2g G4)
- **What happened:** the X-4 hitch readout shows Rapier's share of each frame. The old `main.js` wrapped `world.step` for timing (B-1). The view half does the same under `?fps`. It only measures, but it replaces a method on a sim object from the view.
- **Workaround (2g final fix wave):** the view no longer wraps anything. Under `?fps` the entry passes `performance.now` as `tractorGame({ timer })`. The sim's physics step adds its own `World.step` time to `game.phys.worldMs`, a running total that is not in `state()` or a checksum. The view reads it each step.
- **Engine change:** a physics-timing hook would replace the game-side timer, for example `engine.onStep` reporting each step's sim and physics milliseconds, or a `debug.timing` the sim fills.
- **Status:** done (0.8.0, 3c): `createEngine(game, { timer })` and `boot(…, { timer })` fill `world.stats.stepMs`/`stepMsTotal`, never `state()` (`test/world-engine.test.mjs`, `test/render-timer.test.mjs`).

### 107. `peers()` defaults to `render: 'auto'`, which starves the second SwiftShader page: engine, Tractor Pickup (phase 2g G5)
- **What happened:** with the default, each manual-stepping page still renders every rAF under SwiftShader. The guest took 13 s to reach WebGL init, and `waitForFunction(window.engine)` timed out at 30 s with about 12 cores busy. With `render: 'manual'` (`?lh-test=render`) both pages open in 2.8 s.
- **Workaround:** Tractor's two-page test passes `render: 'manual'`. The test still takes about 80 s (after the G5 fix added the carried-rider check).
- **Engine change:** `peers()` defaults to `render: 'manual'`.
- **Status:** done (0.7.3, 3a): `peers()` defaults to `render: 'manual'` (`render: 'auto'` opts out).

### 108. Feel constants are module state, so tapes replay exactly only from the shipped values: engine, Tractor Pickup (phase 2g G4b)
- **What happened:** the `tune` command (user ruling: `?tune` goes through game flow) writes Tractor's feel constants (`P`, `PILOT`, `TP`, …), which are module-level objects. They are not in the scene state or on the tape. A tape with `tune` commands replays exactly only if the constants are back at their shipped values first, and two sims in one process (`mp()`) share them. A guest that tuned while solo keeps its values after joining.
- **Workaround:** the tune tests restore the constants in `afterEach` and before a replay. Feel constants are not replicated.
- **Engine change:** a tunables hook (the game declares its tunables; the engine resets them on boot and on replay, and records them on the tape), or a game-reset hook that replay calls first.
- **Status:** done (0.7.3, 3a): `defineGame({ reset })` runs first in every `createEngine`, so replays and `mp()` peers start from the shipped tunables; tunables stay per process and off the tape (tune after all peers exist).

### 109. `bindGesture` counts holds in whole frames, so a tap at ~2 fps reads as a hold: engine, Tractor Pickup (phase 2g G6)
- **What happened:** `bindGesture` adds each frame's `rawDt` to a press, and a lift is seen only after its frame. SwiftShader drew the iPad preset (pixel ratio 1.5, 1791×1251) at about 570 ms a frame, so a short tap on the show became a 1 s hurry hold.
- **Workaround:** the iPad gesture test runs at `deviceScaleFactor: 1` (about 380–400 ms a frame), with a speech stub. Harmless at real frame rates, but a stuttering device (X-4) could turn a tap into a hold.
- **Engine change:** measure the hold from the pointer events' `timeStamp`s (down to up), not from summed frame time.
- **Status:** done (0.7.3, 3a): holds and taps are timed on the pointer events' clock (`event.timeStamp`, injectable `now`), not summed frame time; `uncapped` is ignored; a late-dispatched lift at frames of about 860 ms or more is #114.

### 110. `bindGesture` reads the event clock, so holds are real time at any frame rate: engine (phase 3a)
- **What happened:** #109's outcome. Summing frame time overcounted the frame before the down, so a short tap at about 2 fps read as a hold. A hidden tab cancels the fingers, so nothing pauses a hold.
- **Workaround:** before 0.7.3, Tractor's iPad gesture test ran at `deviceScaleFactor: 1` (#109).
- **Engine change:** `bindGesture` times a hold from the down event's `timeStamp` on `now()` (default `performance.now`, the same clock) and a tap from `up.timeStamp − down.timeStamp`; `uncapped` is accepted and ignored.
- **Status:** done (0.7.3, 3a): holds and taps on the event clock; a real-Chromium probe (CDP touch and mouse) confirmed `event.timeStamp` is on `performance.now`'s clock.

### 111. `untilLoaded` waits for the commands pending at the call, not while any are pending: engine (phase 3a)
- **What happened:** #100's outcome. A loop that stepped while `engine.commands.pending` > 0 would never settle in a game whose systems issue commands every step.
- **Workaround:** none needed: the rule was chosen before any game hit it.
- **Engine change:** headless and Playwright `untilLoaded` take the step that delivers the commands pending at the call, then wait only for `engine.loading.active` to clear. With commands pending, `untilLoaded({ maxSteps: 0 })` throws.
- **Status:** done (0.7.3, 3a): `untilLoaded` takes the delivering step only.

### 112. `reset()` runs in every `createEngine`, so in `mp()` a later peer resets an earlier peer's tunables: engine, Tractor Pickup (phase 3a)
- **What happened:** #108's outcome. Module tunables are per process. In `mp()`, each peer's `createEngine` calls the game's `reset()`, so a later peer's engine resets tunables that an earlier peer's run changed.
- **Workaround:** a test that tunes must tune after all its `mp()` peers are created. Tunables are still not on the tape.
- **Engine change:** `defineGame({ reset })`, called first in every `createEngine` ([G-1a]). Recording tunables on the tape stays open.
- **Status:** done (0.7.3, 3a): documented in spec [G-1a] and [T-9]; tunables on the tape not planned.

### 113. After a fallback swap, focus on the old element is not moved to the new one: engine (phase 3a)
- **What happened:** when an adopted `data-lh-slot` element leaves the document, the engine re-adopts a new slot element or creates a control. Focus that was on the old element is not moved to the new one (a G-E2 parked minor).
- **Workaround:** none yet; no game has hit it.
- **Engine change:** move focus to the replacement when the old element had it.
- **Status:** open (no code change in 0.7.3).

### 114. A lift dispatched late can still read as a hold: engine, Tractor Pickup (phase 3a)
- **What happened:** #109's residual. `update` checks the hold before a queued `pointerup` is seen. At frames of roughly 860 ms or more, a short tap whose lift arrives after a frame that ends `hold.seconds` or more past the down still fires the hold. 570 ms frames are fixed.
- **Workaround:** keep test frame times under about 860 ms (Tractor's iPad gesture test at 1x).
- **Engine change:** drain pending pointer events before the hold check, or check the hold against the latest event stamp.
- **Status:** open (#109 residual).

### 115. The material hash skips `look` and `game`, so a stale baked look is not caught: engine (phase 3b)
- **What happened:** the registry hash (`registry.hash`, recorded in `baked/phys.json`) covers only the ids in order, each material's effective `phys` and pair `friction`/`restitution` (3b contract issue 6). A `look` or `game` tweak changes no hash, so it needs no re-bake, but a stale `look` baked into a GLB is not caught by `checks.materials` or `bake --check`.
- **Workaround:** the view reads `look` live from the registry; re-bake by hand after a `look` change that a GLB bakes in.
- **Engine change:** the hash rule in `src/defs/materials.js` (spec [M-3] clarification); base library hash `2f4f4f95`.
- **Status:** done (0.7.4, 3b): hash rule documented in the spec; a `phys` or pair change makes every game's `bake --check` stale.

### 116. Material pairs are order-dependent: moving body first, ground second: engine (phase 3b)
- **What happened:** M-8's tie rule gives the cues to `a`, and the tyre comes from `b` first, so `pair(a, b)` and `pair(b, a)` can differ. The overview said "cached per unordered pair", which would have returned whichever order was asked first (3b contract issue 1).
- **Workaround:** none needed; kits pass the moving body as `a` and the ground as `b`.
- **Engine change:** `pair()` is cached per ordered pair (spec [M-8] clarification).
- **Status:** done (0.7.4, 3b): convention documented; kits (3h) must follow it.

### 117. A renderer that cannot start is reported once as `render: …` and the page runs on: engine, all games (phase 3e)
- **What happened:** the spec is silent on a page without WebGL. 3e's boot render pipeline (contract issue 6, RF1) has to choose between throwing and running on.
- **Workaround:** none needed. View halves must check `view.gfx` before drawing. A game e2e that stubs WebGL now sees exactly one `render: …` error and should expect it.
- **Engine change:** `src/view/render/pipeline.js`: boot reports `render: <message>` once into `engine.errors` and runs on with `view.gfx`, `view.materials`, `view.assets` and `view.sync` set to `null` (`engine.assets` unset); the sim, UI and hook are unaffected.
- **Status:** done (0.7.5, 3e): verified in unit (`test/render-pipeline.test.mjs`) and in the SwiftShader browser test (`test/e2e-render.test.mjs`).

### 118. Turning a post pass on compiles a render-target variant of each lit material: engine, Pig Pens (phase 3e)
- **What happened:** turning tilt-shift on compiled 4 programs on SwiftShader, not the plan's 3: the 3 passes plus a variant of the scene's lit material, since a material drawn into a non-null render target compiles without the output colour-space/tone-mapping step. Pig Pens has the same behaviour today.
- **Workaround:** a game that enables a post pass mid-game should warm with the pass on, because `gfx.warm` never goes through `gfx.post`; otherwise it pays one compile per lit material when the pass turns on.
- **Engine change:** none; `test/e2e-render.test.mjs` bounds the delta at `>= 3 && <= 4` (3e ruling, see 3e's Task 10 report).
- **Status:** open (0.7.5, 3e): documented; a warm-through-post option is not planned yet.

### 119. SwiftShader handles half-float MSAA (`samples: 4`): engine (phase 3e)
- **What happened:** tilt-shift's post target is a half-float render target with `samples: 4` (`src/view/render/tiltShift.js`). It was unknown whether SwiftShader (the browser suites' GPU) supports it.
- **Workaround:** none needed.
- **Engine change:** none; `test/e2e-render.test.mjs` asserts GL error 0 with tilt-shift on (the sky pixel within 3 was observed in 3e's Task 10, not asserted).
- **Status:** done (0.7.5, 3e): SwiftShader handled it with GL error 0, sky pixel within 3.

### 120. Rapier handles are NaN-boxed float64s, and handle 0 is valid: engine (phase 3c)
- **What happened:** Rapier 0.21 collider and body handles are float64 values that box an index and a generation. The first handle is 0, which is falsy.
- **Workaround:** Never test a handle for truthiness; compare with `null`/`undefined`.
- **Engine change:** The World keeps handles internally and checks them only against `null` (3c).
- **Status:** documented (0.8.0, 3c).

### 121. Rapier mass changes apply at the next step unless recomputed: engine (phase 3c)
- **What happened:** `setDensity` and `setAdditionalMassProperties` take effect at the next step, so a mass read right after them is stale.
- **Workaround:** Call `body.recomputeMassPropertiesFromColliders()` after the change.
- **Engine change:** The World always recomputes after a collider, density or material change (`src/sim/world/world.js`), and `setMaterial` keeps a declared `body.mass`.
- **Status:** done (0.8.0, 3c).

### 122. Moving a fixed body is invisible to queries until colliders are propagated: engine (phase 3c)
- **What happened:** After a fixed body is moved, scene queries still see its colliders at the old place until the next step.
- **Workaround:** Call `propagateModifiedBodyPositionsToColliders()` after the move.
- **Engine change:** `world.place` does it for fixed bodies (`src/sim/world/place.js`).
- **Status:** done (0.8.0, 3c).

### 123. A body can fall asleep at the end of the step that moved it: engine (phase 3c)
- **What happened:** Reading only awake bodies missed the last move of a body that fell asleep in the same step, so its pose lagged Rapier's.
- **Workaround:** Read a body once more after it falls asleep.
- **Engine change:** `lh.physics.read` writes `curr` for bodies awake now or at the previous read (`test/world-step.test.mjs`).
- **Status:** done (0.8.0, 3c).

### 124. The read-after-sleep guard cannot be proven by mutation in Rapier 0.21.0: engine (phase 3c)
- **What happened:** Dropping `|| r.awake` from the read (#123) still passes every test in Rapier 0.21.0, so no failing test guards that line.
- **Workaround:** The code and its test are kept.
- **Engine change:** None yet; a scene where the mutation is observable would pin it.
- **Status:** open (0.8.0, 3c).

### 125. `used_heap_size` does not see ArrayBuffer or WASM memory: engine (phase 3c)
- **What happened:** `checks.zeroAlloc` measures V8's `used_heap_size`, which excludes ArrayBuffer backing stores and WASM memory, so growth in Rapier's heap or in typed arrays goes unseen.
- **Workaround:** None; review typed-array and Rapier allocations by hand.
- **Engine change:** None yet; a WASM-memory probe could extend `zeroAlloc`.
- **Status:** open (0.8.0, 3c).

### 126. Rapier's `body.sleep()` zeroes the body's velocity: engine (phase 3c)
- **What happened:** A test that put a body to sleep and expected it to keep its velocity failed: `sleep()` zeroes it.
- **Workaround:** Set the velocity after `sleep()` with `wakeUp: false` (`body.setLinvel(v, false)`).
- **Engine change:** None; behaviour of Rapier.
- **Status:** documented (0.8.0, 3c).

### 127. Despawning while iterating a live `with()` list skips entities: engine (phase 3c)
- **What happened:** `world.with(...)` returns a live list; despawning inside a forward loop shrinks it under the loop, so the next entity is skipped.
- **Workaround:** Iterate backwards, or copy the list first.
- **Engine change:** None; live lists are the contract (E-3).
- **Status:** documented (0.8.0, 3c).

### 128. gltf-transform `quantize()` and `meshopt()` move mesh nodes: engine (phase 3d)
- **What happened:** `quantize()` and gltf-transform's `meshopt()` re-parent or re-transform mesh nodes to encode POSITION, which breaks engine parts (named nodes with their own matrices).
- **Workaround:** None needed in games.
- **Engine change:** The bake keeps POSITION unquantized and every named node, parent and world matrix; float positions cost some compression.
- **Status:** documented (0.8.0, 3d).

### 129. `GLTFLoader` sanitises node names, and Kenney models repeat them: engine, all (phase 3d)
- **What happened:** `GLTFLoader` drops `.`, `:`, `/`, `[`, `]`, turns spaces into `_` and de-duplicates with `_n`, so runtime names differed from sidecar names. Kenney models repeat node names (corn).
- **Workaround:** None needed.
- **Engine change:** The bake pre-sanitises part and socket names and de-duplicates with `-2`, `-3` (`lamp.001` becomes `lamp001`).
- **Status:** done (0.8.0, 3d).

### 130. A multi-material part loads as a `Group` of meshes: engine (phase 3d)
- **What happened:** A part node with several materials loads as a `Group` with child meshes `<name>_1`, `<name>_2`, not a single mesh.
- **Workaround:** View code must treat the part node as the `Group`.
- **Engine change:** None in the bake; 3f/3g handle the `Group`.
- **Status:** open (0.8.0, 3d): for 3f/3g.

### 131. Kenney decorations carry flat decal primitives: engine, Tractor Pickup (phase 3d)
- **What happened:** Kenney models (rocks) have flat decal primitives, so the default one-hull-per-(part, material) rule produced degenerate hulls.
- **Workaround:** Per-model `colliders: false`, or explicit `col-*` nodes.
- **Engine change:** Flat groups are skipped with a warning; only an all-flat model fails (C4).
- **Status:** done (0.8.0, 3d).

### 132. `bake --check` does not see config changes: engine (phase 3d)
- **What happened:** `bake --check` compares sources, the registry hash and the engine major.minor only. Renames, `static`, palette and other config edits do not make it stale, and a `.gltf` sha covers only the `.gltf` (not `.bin` or textures).
- **Workaround:** Re-bake by hand after a config change.
- **Engine change:** `manifest.json` records each model's bake-options hash (`models[id].options`), and `bake --check` reports `bake options changed` when a model's options or the global `rename`, `palette`, `paint.base` or `optimise` change.
- **Status:** done (0.12.0).

### 133. Pet anim tables moved from nlerp to slerp: Tractor Pickup (phase 3d)
- **What happened:** The bake samples anim tables with slerp; frames differ from the old `assets.json` tables (nlerp) by under 1e-3 at 30 fps.
- **Workaround:** None needed.
- **Engine change:** Slerp with a 12-float row layout (C2).
- **Status:** documented (0.8.0, 3d).

### 134. Rapier's f32 principal frame drifts on repeated principal inertia: engine (phase 3d)
- **What happened:** A unit tetrahedron has a repeated principal inertia; Rapier's f32 principal frame drifted about 1.6%, over the bake test's 1% tolerance.
- **Workaround:** Use a non-degenerate mesh fixture when comparing mass tensors.
- **Engine change:** None; the bake's mass test uses a non-degenerate tetrahedron (R7).
- **Status:** documented (0.8.0, 3d).

### 135. gltf-transform `prune` drops single-colour textures: engine (phase 3d)
- **What happened:** gltf-transform 4.5.1's `prune()` folds single-colour textures into the material factor, so a `keepTextures` model lost its texture.
- **Workaround:** None needed.
- **Engine change:** The bake passes `keepSolidTextures: true` (R8).
- **Status:** done (0.8.0, 3d).

### 136. `GLTFLoader` names every node and the scene in one namespace: engine (phase 3d)
- **What happened:** A part named like an empty or the scene got `_1` at runtime (`Group` vs `Group_1`), so it no longer matched its sidecar name.
- **Workaround:** None needed.
- **Engine change:** Part names de-duplicate against every non-part node and the scene name (3d Task 6 fix).
- **Status:** done (0.8.0, 3d).

### 137. A dedupe test needs an engine-side importer of three: engine (phase 3d)
- **What happened:** A build test whose entry sits in the game dir cannot fail without `dedupe`, because `three` resolves to the game's copy anyway.
- **Workaround:** None needed.
- **Engine change:** The build test links an engine-side probe package that imports `three` and asserts the bundle uses the game's copy (R9).
- **Status:** done (0.8.0, 3d).

### 138. Menus can't be driven with a controller: Rally, Tractor Pickup (menu-nav)
- **What happened:** A pad could start, pause and retry a Rally run, but not move between options or change a setting; Tractor Pickup's overlays never read the pad and nothing closed a menu with B. Pad A was both Rally's handbrake and `confirm`, so selecting an option with A would also have started the run. Tractor's paint, book, parent and multiplayer menus are mostly plain buttons outside the registry.
- **Workaround:** None: Tab and the mouse were the only ways round a menu.
- **Engine change:** Menu navigation (spec U-7–U-10, I-8; research `docs/research-menu-navigation.md`, plan `docs/plans/2026-10-18-menu-nav.md`). A scene declares `nav: { modal, initial, back, input, open }`; `bindMenuNav` (booted when any scene has `nav`) moves real DOM focus with the D-pad, the stick or the arrow keys, one step per push, picked by the pure `pickNeighbour` scorer (lined-up candidates first, a 45° cone, no wrap); A/Enter activate (a hold is pressed while A is held); B/Esc/Start send `lh.back`; LB/RB step a choice row; `nav.open` summons a menu from gameplay on a tap or a hold of a pad button or key (`lh.open`). While a menu with `input: 'menu'` is on top the game's devices are gated, and a button held across the menu stays off until released. Candidates are a scene's registered controls plus buttons inside `[data-lh-nav-scope~="<scene>"]`, so unregistered markup navigates too. `<html data-lh-input>`/`data-lh-pad` track the last device; `lion-hawk/kits/glyphs/view` shows role glyphs (Kenney Input Prompts, CC0) for Xbox, PlayStation, Steam Deck, generic pads, keys, mouse and touch.
- **Status:** done (menu-nav, 2026-10-18). Pad text entry (Rally's seed, Tractor's seed and room code) is still open (spec §10).

### 139. A view half's `frame` lost its `this`: Rally (menu-nav)
- **What happened:** The allocation-free render slot (c8bd809) called a half's `frame` as a bare function, so Rally's title half, which keeps its last-drawn state on `this.seen`, threw `Cannot read properties of undefined (reading 'seen')` every frame (into `window.engine.errors`).
- **Workaround:** None needed.
- **Engine change:** `boot` calls `half.frame(engine, alpha, view)` on the half again; a boot test pins it.
- **Status:** done (menu-nav, 2026-10-18).

### 140. The test machine's controllers reach browser tests: Rally, Tractor Pickup (menu-nav)
- **What happened:** Headless Chromium reports the host's gamepads. On the dev machine a controller lay with A held and the stick pushed, and Steam added a virtual pad, so Rally's e2e drove and (with menu navigation) clicked on its own.
- **Workaround:** None needed.
- **Engine change:** `openGame` (and `peers`) replace `navigator.getGamepads` with a fake by default (`pads: 'fake'`; `pads: 'host'` opts out); `game.pad(state)` plugs in a scripted standard pad and `game.frames(n)` waits for devices to read it (T-17).
- **Status:** done (menu-nav, 2026-10-18).

### 141. `lion-hawk dev` can't serve a game that has its own server: Flight Sim (port)
- **What happened:** Flight Sim's page loads its world manifest, terrain tiles, aircraft models and a tile worker from its own world server. `lion-hawk dev` serves only the page, baked models and PWA files, so everything else was a 404 and the game could not run under `dev`.
- **Workaround:** None: two origins would need CORS on the world server and absolute URLs in the game.
- **Engine change:** `game.config.js` `dev: { proxy: 'http://host:port' }`. Every request `dev` does not serve itself goes to that server with its method, headers and body; a proxy that is down gives 502. The proxy shares `dev`'s bind address, so a server meant for loopback only needs `dev --host 127.0.0.1` (Flight Sim's world server can start a bake from a request).
- **Status:** done (flight-sim port, 2026-12-13).

### 142. A touch throttle lever springs back to zero: Flight Sim (port)
- **What happened:** Flight Sim's left touch stick is rudder on x and the throttle lever on y. Every `bindStick` axis returns to 0 when the finger lifts, so the throttle went to idle each time the thumb left the stick.
- **Workaround:** The game's old input code kept its own lever state outside the engine.
- **Engine change:** `bindStick` `stay: 'x' | 'y'` (needs `origin: 'centre'`) keeps that axis's value and knob offset on release. A new touch grabs that axis where it is and moves it by the finger's travel, so touching the stick to steer does not jump the throttle to the finger's height.
- **Status:** done (flight-sim port, 2026-12-13).

### 143. Tiled terrain flickers between levels while panning: flight-sim (tiled terrain view)
- **What happened:** In flight-sim's world-gen UI the terrain's nodes, and the trees drawn per node, flickered while panning, and medium-distance tiles pulsed together. Three causes stacked:
  - **The atlas thrashed.** The 2 m set wanted ~900 resident tiles in a 512-layer atlas. Each arriving tile evicted a wanted one: 243 tile loads in 4 s with the camera still.
  - **The selection reacted frame by frame.** The motion term used the raw one-frame velocity and that frame's `dt`, so one long frame coarsened every depth. Nodes refined and coarsened at the same distance.
  - **The frame-time controller pumped.** It moved 5 % a frame toward the vsync-quantised frame time. Coarser renders faster, so it oscillated.

  A 10 s pan changed 12,469 drawn nodes, nearly all flipping back within 2 s.
- **Workaround:** flight-sim gives its 2 m set a 1,024-layer atlas and turns the controller off (`thermal: false`) in its editor.
- **Engine change:** Spec [V-2], [V-3]:
  - Hysteresis: a node refined last frame stays refined to 1.15 × its refine distance, and `selectNodes` returns `refined`.
  - The camera velocity is smoothed over 0.25 s, and a jump over 500 m resets it.
  - The motion term's frame length is smoothed and clamped to 1/240–1/30 s.
  - `thermalStep` follows a 1 s average with a × 1.4 deadband and drifts 0.3 % a frame.
  - `stats().thrash` counts an atlas too small for its working set.

  The same pan now changes 341 nodes (450 with the CPU throttled 4×), with no thrash. The investigation, measurements and how to diagnose it again are in flight-sim's `docs/specs/world/terrain-lod-flicker.md`. Open: the atlas size is still the caller's guess. A view could size it from the working set, or degrade by coarsening when `thrash` is non-zero.
- **Status:** done (`feat/tiled-terrain-view`, 2026-11-08).

### 144. One convex hull per part fills in a concave aircraft part: flight-sim (Forma aircraft)
- **What happened:** flight-sim's aircraft collide with one convex hull per breakable part, built from the GLB's raw vertices. Its physics lives outside the engine: one collider per part in `vehicles/plane/body.js` (Rapier) and `vehicles/aircraft/plugin.js` (compound). A concave part collides as its convex hull. A boat hull fills in under its tail boom and planing step. A wing with a winglet and a strut fills in the gap between them, and a U bracket fills in its slot. The bake has the same limit when a model has no `col-*` nodes: one hull per (part, material).
- **Workaround:** None in the game yet. The glb-author skill's `collide.mjs` splits each part into convex pieces with CoACD (about 40 s for a 13-part CL-415, 44 hulls of at most 64 points). With `--col-nodes` it writes them as `col-hull-<part>-<i>` nodes. The engine's own `classify` and `collidersOf` accept that file: 44 hull colliders, each tagged with its part.
- **Engine change:** Mostly none: multi-hull parts already work through `col-hull-*` nodes and sidecar entries tagged by `part`. Open questions:
  - **Parts are meshes, breakable parts are groups.** A glb-author model's breakable part is a group of meshes (`part_wingL` holding skin, strut and winglet). The bake counts every mesh as a part: 40 parts where the game has 13. Either the bake learns group parts (a node prefix or `extras.part` on a group), or the game names one mesh per group as the part.
  - **All or nothing.** Once a model has any `col-*` node, the bake uses only those, so every part needs one. Accept that, or warn about parts left without a collider.
  - **Mass.** `massOf` sums hull volumes. CoACD pieces barely overlap, but check the mass against the one-hull version.
  - **Run it in the bake?** `bake` could call a decomposition itself (`colliders: { decompose: { threshold } }`). It needs Python CoACD, and there's no WASM build, so keep it an offline tool unless that changes.

  On the game side, moving flight-sim's aircraft to the sidecar path (or to several colliders per part in its own two physics paths) also changes the breakup bookkeeping (`colliders: part → collider`) and needs `test/fixtures/plane-golden.json` captured again.
- **Status:** open.


### 145. A game's ground look needs more than a plain splat: Flight Sim (port)
- **What happened:** Flight Sim's ground was painted by its own shader: a warped splat read so natural edges are not grid lines, cliffs on steep soil, plants drifting dry and lush, woods drawn as a canopy past its trees and as a floor under them, rock beds and facets with a tilted shading normal, darker hollows and a stronger fill light. The kit's tiled terrain view drew only the plain splat, so moving the game onto the view would have lost its look, and the game's water also needed the tiles' coast, phase and slope, which the view held but did not expose.
- **Workaround:** None: the game kept its own terrain stack until the view could do both.
- **Engine change:** Spec [V-7], [V-8]:
  - `createTiledTerrainView({ painting })`: the painted ground, keyed by a per-layer kind table the game passes (`plants`, `rock`, `snow`, `loose`, `field`, `woods`), so nothing in the kit names a game's materials. Off by default; without it the view compiles the same program.
  - `view.atlas`: a read-only handle on the uploaded textures (now with coast, phase and slope), `layerOf`, the drawn nodes and `onTile`, for a game's own water and scatter; `sample` returns the shore channels.
- **Status:** done (flight-sim port 2a, 2026-12-19).
