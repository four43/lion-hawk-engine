// [W-4], [W-7] World pieces for tiled ground: one ground entity whose heightfield colliders come and go (so entity ids,
// and the checksum, never depend on streaming), and shift() for an origin rebase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { headless } from '../testing/index.js';
import { kitGame } from './kits/fixtures/kitGame.js';

const flat = (x0, z0, n = 9, cell = 2, h = 0) => ({ nx: n, nz: n, cell, x0, z0, heights: new Float32Array(n * n).fill(h) });
const down = (w, x, z) => w.rapier.castRay(new w.R.Ray({ x, y: 50, z }, { x: 0, y: -1, z: 0 }), 100, true);

test('ground() is one entity; heightfields add and remove under it without new entity ids', () => {
  const h = headless(kitGame()), w = h.world;
  const g = w.ground({ material: 'grass' });
  assert.deepEqual(g.colliders, []);
  const a = w.addHeightfield(g, flat(0, 0)), b = w.addHeightfield(g, flat(16, 0, 9, 2, 1));
  assert.equal(g.colliders.length, 2); assert.equal(w.stats.colliders, 2);
  assert.equal(w.entityOf(a.handle), g); assert.equal(w.materialOf(b.handle), 'grass');
  h.step(1);
  assert.ok(Math.abs(50 - down(w, 20, 4).timeOfImpact - 1) < 1e-4, 'the second tile is hit at its height');
  w.removeHeightfield(g, a);
  assert.equal(g.colliders.length, 1); assert.equal(w.stats.colliders, 1); assert.equal(w.entityOf(a.handle), undefined);
  h.step(1);
  assert.equal(down(w, 4, 4), null, 'the removed tile is gone');
  const next = w.spawn({ tags: ['probe'] });
  assert.equal(next.id, g.id + 1, 'no ids were spent on tiles');
  w.despawn(g); assert.equal(w.stats.colliders, 0);
});

test('ground() takes the ground group by default and fixInternalEdges per tile', () => {
  const h = headless(kitGame()), w = h.world, g = w.ground({ material: 'gravel' });
  const c = w.addHeightfield(g, { ...flat(0, 0), fixInternalEdges: true });
  assert.equal(c.collisionGroups() >>> 16, 1, 'member of ground (bit 0)');
  assert.throws(() => w.addHeightfield({}, flat(0, 0)), /world.addHeightfield: not a live entity of this World/);
  assert.throws(() => w.removeHeightfield(g, { handle: -5 }), /world.removeHeightfield: that collider is not one of entity/);
  assert.throws(() => w.ground({ material: 'nope' }), /unknown material 'nope'/);
});

test('shift() moves every body, its interpolation pose and every bodiless collider, keeping velocities', () => {
  const h = headless(kitGame()), w = h.world, g = w.ground({ material: 'grass' });
  w.addHeightfield(g, flat(-8, -8));
  const ball = w.spawn({ body: 'dynamic', colliders: [{ shape: 'sphere', r: 0.5, material: 'steel' }], at: [0, 3, 0] });
  const box = w.spawn({ colliders: [{ shape: 'box', half: [1, 1, 1], material: 'steel' }], at: [5, 1, 5] }); // a fixed body
  h.step(10);
  ball.body.setLinvel({ x: 2, y: 0, z: 0 }, true);
  const p = { ...ball.xf.p }, v = ball.body.linvel();
  w.shift(-2048, 0, 4096);
  assert.deepEqual([ball.body.translation().x, ball.body.translation().z], [p.x - 2048, p.z + 4096]);
  assert.deepEqual([ball.xf.p.x, ball.xf.p.z], [p.x - 2048, p.z + 4096]);
  const prev = w.xfPrev(ball, { p: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } });
  assert.ok(Math.abs(prev.p.x - ball.xf.p.x) < 1, 'prev shifted too, so interpolation does not sweep 2 km');
  assert.deepEqual([box.body.translation().x, box.body.translation().z], [5 - 2048, 5 + 4096]);
  assert.deepEqual(ball.body.linvel(), v);
  h.step(1);
  const hit = down(w, -2048 - 5, 4096 - 5); // clear of the ball
  assert.ok(hit && Math.abs(50 - hit.timeOfImpact) < 1e-4, 'the tile moved with them');
});
