// [R-9] engine.gate(label, ready, opts) and the engine's view of it: gated labels, untilOpen, waiting/ready events.
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineGame } from '../src/index.sim.js';
import { headless } from '../testing/index.js';

const game = () => defineGame({ id: 'gate', start: 's', scenes: { s: {} } });

test('a closed gate lists its label, makes headless step throw naming it, and steps resume once it opens', () => {
  const h = headless(game()), e = h.engine;
  let open = false;
  const release = e.gate('terrain', () => open);
  assert.deepEqual(e.gated, ['terrain']);
  assert.throws(() => h.step(1), /step gated by terrain/);
  const at = e.time.step;
  open = true;
  assert.deepEqual(e.gated, []);
  h.step(3); assert.equal(e.time.step, at + 3);
  open = false; release();
  assert.deepEqual(e.gated, []); h.step(1);
});

test('untilOpen waits on the closed gates’ wait() promises and resolves once every gate is open', async () => {
  const h = headless(game()), e = h.engine;
  let open = false, resolveIt;
  const p = new Promise(r => { resolveIt = r; });
  e.gate('tiles', () => open, { wait: () => p });
  let done = false;
  const w = e.untilOpen().then(() => { done = true; });
  await Promise.resolve(); assert.equal(done, false);
  open = true; resolveIt();
  await w; assert.equal(done, true);
  await e.untilOpen(); // open: resolves at once
});

test('a gate closed for half a second of frames emits <label>.waiting once, then <label>.ready when it opens', () => {
  const h = headless(game()), e = h.engine, seen = [];
  e.events.on(ev => { if (ev.type.startsWith('tiles.')) seen.push(ev.type + ':' + JSON.stringify(ev.tiles ?? null)); });
  let open = false;
  e.gate('tiles', () => open, { detail: () => ({ tiles: ['6/1/2'] }) });
  for (let k = 0; k < 20; k++) e.frame(1 / 60); // a third of a second: not yet
  assert.deepEqual(seen, []);
  for (let k = 0; k < 20; k++) e.frame(1 / 60);
  assert.deepEqual(seen, ['tiles.waiting:["6/1/2"]']);
  open = true; e.frame(1 / 60);
  assert.deepEqual(seen, ['tiles.waiting:["6/1/2"]', 'tiles.ready:null']);
});

test('the step count, and so the checksum, do not depend on how long a gate held', () => {
  const run = holdFrames => {
    const h = headless(game()), e = h.engine; let open = false;
    e.gate('g', () => open);
    for (let k = 0; k < holdFrames; k++) e.frame(1 / 60);
    open = true; h.step(30);
    return [e.time.step, h.checksum()];
  };
  assert.deepEqual(run(0), run(45));
});
