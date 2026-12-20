import test from 'node:test';
import assert from 'node:assert/strict';
import {
  smootherstep, smootherstepVel, jumpArc, jumpVel, jumpSquash,
  fallTiming, fallY, verticalMove, springDecay, stridePhase,
  dragParticle, bounceY,
} from '../src/engine/physics.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

test('smootherstep eases at both ends with zero end velocity', () => {
  assert.equal(smootherstep(0), 0);
  assert.equal(smootherstep(1), 1);
  assert.equal(smootherstep(0.5), 0.5);
  assert.equal(smootherstepVel(0), 0);
  assert.equal(smootherstepVel(1), 0);
  assert.ok(near(smootherstepVel(0.5), 1.875, 1e-9));
  // symmetric: velocity peaks mid-move
  assert.ok(smootherstepVel(0.5) > smootherstepVel(0.2));
});

test('jump arc is a true projectile parabola with landing squash', () => {
  assert.equal(jumpArc(0, 0.85), 0);
  assert.ok(near(jumpArc(0.5, 0.85), 0.85));
  assert.equal(jumpArc(1, 0.85), 0);
  assert.ok(jumpVel(0.1, 2, 0.85) > 0, 'rising at takeoff');
  assert.ok(jumpVel(0.9, 2, 0.85) < 0, 'falling before landing');
  assert.ok(jumpSquash(0.3, 2, 0.85) > 0, 'stretches mid-air');
  assert.ok(jumpSquash(0.98, 2, 0.85) < 0, 'crouches into the landing');
});

test('falling prop: wind-up, gravity drop, impact, decaying bounces, settle', () => {
  // drop 4.9 units over a 3s shot: physical fall time is sqrt(2*4.9/9.8)=1s
  const t = fallTiming(4.9, 3);
  assert.ok(near(t.delay, 0.3, 1e-9));
  assert.ok(near(t.tHit, 1.0, 1e-9), `tHit=${t.tHit}`);
  assert.ok(near(t.g, 9.8, 1e-9));

  const before = fallY(0.1, 4.9, 0, 3);
  assert.equal(before.y, 4.9, 'still in wind-up delay');
  assert.equal(before.progress, 0);

  const mid = fallY(t.delay + 0.5, 4.9, 0, 3);
  assert.ok(near(mid.y, 4.9 - 0.5 * 9.8 * 0.25, 1e-9), `mid y=${mid.y}`);
  assert.ok(mid.progress > 0.4 && mid.progress < 0.6);

  const atImpact = fallY(t.impactTau, 4.9, 0, 3);
  assert.ok(near(atImpact.y, 0, 1e-6));

  // bounce peaks shrink geometrically (restitution 0.35 -> height x0.1225)
  const peakIn = (a, b) => {
    let m = -Infinity;
    for (let tau = a; tau <= b; tau += 0.01) m = Math.max(m, fallY(tau, 4.9, 0, 3).y);
    return m;
  };
  const p1 = peakIn(t.impactTau, t.impactTau + 0.7);
  const p2 = peakIn(t.impactTau + 0.7, t.impactTau + 1.4);
  assert.ok(p1 > 0.3 && p1 < 0.9, `first bounce peak ${p1}`);
  assert.ok(p2 < p1 * 0.3, `second bounce ${p2} << first ${p1}`);

  const end = fallY(3, 4.9, 0, 3);
  assert.ok(Math.abs(end.y) < 0.08, `settled near ground, y=${end.y}`);
  assert.ok(end.y >= 0, 'never sinks through the floor');
});

test('fall timing stays inside short shots even for huge drops', () => {
  const t = fallTiming(9.5, 1.2);
  assert.ok(t.impactTau < 1.2, `impact at ${t.impactTau} within shot`);
  assert.ok(Number.isFinite(t.g) && t.g > 0);
  const y = fallY(0.6, 9.5, 0, 1.2);
  assert.ok(y.y > 0 && y.y < 9.5);
});

test('verticalMove: rises ease out, descents land with a small bounce', () => {
  const up = verticalMove(0.5, 0, 4, 3);
  assert.ok(near(up.y, 3.5, 1e-9), `easeOutCubic(0.5)=0.875 -> ${up.y}`);
  assert.equal(up.impactTau, null);

  const down = verticalMove(0.78, 3, 0, 3);
  assert.ok(Math.abs(down.y) < 0.05, `lands on target at 78%: ${down.y}`);
  assert.ok(near(down.impactTau, 3 * 0.78, 1e-9));

  const bounce = verticalMove(0.86, 3, 0, 3);
  assert.ok(bounce.y > 0.02 && bounce.y < 0.6, `small bounce after landing: ${bounce.y}`);

  assert.ok(near(verticalMove(0.5, 2, 2, 3).y, 2));
});

test('spring decay starts at full squash and rings down', () => {
  assert.equal(springDecay(0), 1);
  assert.equal(springDecay(-0.5), 0);
  assert.ok(Math.abs(springDecay(2)) < 0.01, 'settled after 2s');
  assert.ok(springDecay(0.2) < 0, 'rings through zero');
});

test('stride phase comes from distance, not time', () => {
  assert.equal(stridePhase(0), 0);
  assert.ok(near(stridePhase(1.5), Math.PI * 2, 1e-9), 'one full cycle per stride length');
  assert.ok(stridePhase(3) > stridePhase(1.5));
  // same distance at different times -> same phase (no foot sliding)
  assert.equal(stridePhase(2.25), stridePhase(2.25));
});

test('drag particle: exact at t=0, projectile without drag, terminal fall with drag', () => {
  assert.deepEqual(dragParticle([1, 2, 3], [4, 5, 6], 0), [1, 2, 3]);
  const free = dragParticle([0, 10, 0], [1, 0, 2], 1, { drag: 0 });
  assert.ok(near(free[0], 1) && near(free[1], 10 - 4.9) && near(free[2], 2));

  // strong drag: falls slower than free fall and approaches terminal velocity
  const dragged = dragParticle([0, 10, 0], [0, 0, 0], 1, { drag: 2, gravity: 9.8 });
  const freeY = dragParticle([0, 10, 0], [0, 0, 0], 1, { drag: 0 });
  assert.ok(dragged[1] > freeY[1], `drag slows the fall: ${dragged[1]} vs ${freeY[1]}`);
  const floored = dragParticle([0, 0.2, 0], [0, -5, 0], 1, { drag: 1, floorY: 0.04 });
  assert.equal(floored[1], 0.04, 'settles on the floor instead of sinking');
});

test('bounceY hops decay and never go below the floor', () => {
  assert.equal(bounceY(0, 2, 3, 9.8, 0.05), 2);
  const samples = [];
  for (let t = 0; t <= 2.5; t += 0.02) samples.push(bounceY(t, 2, 2.5, 9.8, 0.05, 0.3));
  assert.ok(Math.min(...samples) >= 0.05 - 1e-9);
  const peakIn = (a, b) => Math.max(...samples.filter((_, i) => i * 0.02 >= a && i * 0.02 <= b));
  const p1 = peakIn(0.9, 1.5);
  const p2 = peakIn(1.5, 2.5);
  assert.ok(p1 > 0.1 && p2 < p1, `later hops smaller: ${p1} -> ${p2}`);
  assert.ok(samples[samples.length - 1] >= 0.05);
});

test('physics is deterministic: identical inputs, identical outputs', () => {
  const a = fallY(1.234, 5, 0.2, 2.7);
  const b = fallY(1.234, 5, 0.2, 2.7);
  assert.deepEqual(a, b);
  assert.deepEqual(dragParticle([0, 1, 0], [2, 3, 4], 0.77), dragParticle([0, 1, 0], [2, 3, 4], 0.77));
});
