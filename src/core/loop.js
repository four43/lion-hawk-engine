// R-1…R-3, R-7: fixed steps from an accumulator, a catch-up cap that drops (and counts) excess time, and an alpha for
// render interpolation. No rAF here: the view's driver calls frame(seconds); tests call stepN/advance.
// [R-9] ready() is the step gate, checked before every step: while it is false no step runs and the accumulator is held at
// zero (sim time does not advance, as in a hidden tab), the frame counts in stats.gated, and stepN throws naming the closed
// gates (gated()).
const EPS = 1e-9, OPEN = () => true;
export function createLoop({ hz = 60, maxCatchUp = 3, maxFrame = 0.25, step, render = () => {}, ready = OPEN, gated = () => '' }) {
  const dt = 1 / hz, stats = { frames: 0, steps: 0, clamped: 0, lastSteps: 0, gated: 0 };
  let acc = 0, held = false;
  const run = (cap, now) => {
    let n = 0;
    while (acc >= dt - EPS && n < cap) {
      if (!ready()) { acc = 0; held = true; break; }
      step(dt, now === undefined ? undefined : now - (acc - dt) * 1000); acc -= dt; n++;
    }
    if (acc < 0) acc = 0; stats.steps += n; return n;
  };
  return {
    dt, stats,
    get alpha() { return acc / dt; },
    // N-4, M-69: with `now` (ms) each step is stamped now - (acc - dt)*1000, steps exactly 1000/hz apart; without it the step gets no stamp
    frame(seconds, now) {
      acc += Math.min(Math.max(seconds, 0), maxFrame);
      held = false;
      let n = 0;
      if (!ready()) { acc = 0; held = true; } // [R-9] checked even when the frame is too short for a step
      else n = run(maxCatchUp, now);
      if (held) stats.gated++;
      else if (acc >= dt - EPS) { stats.clamped++; acc %= dt; } // R-2: drop what the cap could not run
      stats.frames++; stats.lastSteps = n; render(acc / dt);
      return n;
    },
    stepN(n) {
      for (let i = 0; i < n; i++) {
        if (!ready()) { stats.steps += i; throw new Error(`engine: step gated by ${gated()} (await engine.untilOpen())`); }
        step(dt);
      }
      stats.steps += n;
    },
    advance(seconds) { acc += Math.max(seconds, 0); held = false; return run(Infinity); },
    get held() { return held; }, // [R-9] the last frame or advance stopped at a closed gate
    reset() { acc = 0; },
  };
}
