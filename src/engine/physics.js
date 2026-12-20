// Deterministic physics helpers: every result is a pure function of time,
// so the frame-by-frame renderer stays reproducible in any call order.
// No three.js import on purpose — these are unit-tested directly in Node.

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;

// Quintic smootherstep (zero velocity + zero acceleration at both ends) and
// its derivative with respect to k. Used for walk-to-stop moves so actors
// ease in/out instead of sliding at constant speed.
export function smootherstep(k) {
  const t = clamp01(k);
  return t * t * t * (t * (t * 6 - 15) + 10);
}
export function smootherstepVel(k) {
  const t = clamp01(k);
  return 30 * t * t * (1 - t) * (1 - t);
}

export function easeOutCubic(k) {
  const t = clamp01(k);
  return 1 - (1 - t) ** 3;
}

// True projectile arc for a jump that leaves and lands at y=0:
// y = 4h·k(1-k), peak h at k=0.5. jumpVel is dy/dt in units/sec.
export function jumpArc(k, height) {
  const t = clamp01(k);
  return 4 * height * t * (1 - t);
}
export function jumpVel(k, duration, height) {
  if (!(duration > 0)) return 0;
  return (4 * height * (1 - 2 * clamp01(k))) / duration;
}

// Cartoon squash/stretch through one jump: stretch while rising/falling fast,
// a small anticipatory crouch as the landing approaches.
export function jumpSquash(k, duration, height) {
  const t = clamp01(k);
  let sq = clamp(jumpVel(t, duration, height) * 0.02, -0.05, 0.16);
  if (t > 0.82) sq -= 0.13 * smootherstep((t - 0.82) / 0.18);
  return sq;
}

// Timing for a falling prop: a short wind-up delay, then real gravity.
// The first impact is scheduled at the physical fall time for the drop, but
// capped so the impact (and a bounce or two) always lands inside the shot.
export function fallTiming(drop, duration, { gravity = 9.8, restitution = 0.35, tHit: tHitOverride = null, delay: delayOverride = null } = {}) {
  const D = Math.max(0.05, Number(duration) || 0.05);
  const delay = delayOverride !== null ? delayOverride : Math.min(0.3, D * 0.12);
  const avail = Math.max(0.15, D - delay);
  const tPhys = Math.sqrt((2 * Math.max(0, drop)) / gravity);
  let tHit;
  if (tHitOverride !== null) tHit = clamp(tHitOverride, 0.05, Math.max(0.05, avail * 0.92));
  else tHit = clamp(tPhys, Math.min(0.3, avail * 0.5), Math.max(0.3, avail * 0.75));
  const g = drop > 1e-6 ? (2 * drop) / (tHit * tHit) : gravity;
  return { delay, tHit, g, impactTau: delay + tHit, restitution };
}

// Vertical position of a falling prop at `tau` seconds into the shot:
// gravity until first impact, then a decaying geometric bounce series.
// `progress` is 0..1 through the first fall (drives horizontal travel, which
// for a projectile is linear in time until impact, then stops).
export function fallY(tau, fromY, toY, duration, opts = {}) {
  const drop = fromY - toY;
  const timing = fallTiming(drop, duration, opts);
  const { delay, tHit, g, restitution } = timing;
  if (drop <= 1e-4) return { y: toY, vy: 0, progress: 1, settled: true, ...timing };
  const s = tau - delay;
  if (s <= 0) return { y: fromY, vy: 0, progress: 0, settled: false, ...timing };
  if (s < tHit) {
    return { y: fromY - 0.5 * g * s * s, vy: -g * s, progress: s / tHit, settled: false, ...timing };
  }
  let tCursor = tHit;
  let v = g * tHit * restitution; // rebound velocity after first impact
  for (let i = 0; i < 8; i++) {
    const flight = (2 * v) / g;
    if (s < tCursor + flight) {
      const local = s - tCursor;
      return { y: toY + v * local - 0.5 * g * local * local, vy: v - g * local, progress: 1, settled: false, ...timing };
    }
    tCursor += flight;
    v *= restitution;
    if (v < 0.06) break;
  }
  return { y: toY, vy: 0, progress: 1, settled: true, ...timing };
}

// Actor vertical move between shots: rises ease out (buoyant float-up),
// descents accelerate under gravity and land with a small bounce at ~78% of
// the shot. Returns impactTau (seconds) so callers can add landing squash.
export function verticalMove(k, yFrom, yTo, duration) {
  const t = clamp01(k);
  const D = Math.max(0.05, Number(duration) || 0.05);
  if (Math.abs(yTo - yFrom) < 1e-4) return { y: yTo, impactTau: null, rising: false };
  if (yTo > yFrom) return { y: lerp(yFrom, yTo, easeOutCubic(t)), impactTau: null, rising: true };
  const r = fallY(t * D, yFrom, yTo, D, { delay: 0, tHit: D * 0.78, restitution: 0.16 });
  return { y: r.y, impactTau: r.impactTau, rising: false };
}

// Damped spring used for landing squash: starts at 1 (full squash), rings
// down through zero. Negative tau (before impact) is exactly 0.
export function springDecay(tau, freq = 16, decay = 5) {
  if (!(tau > 0)) return tau === 0 ? 1 : 0;
  return Math.exp(-decay * tau) * Math.cos(freq * tau);
}

// Walk-cycle phase from distance travelled (not from time): feet plant where
// the body actually is, so they never slide. One full cycle per strideLength.
export function stridePhase(travelled, strideLength = 1.5) {
  return (Math.max(0, travelled) / strideLength) * Math.PI * 2;
}

// Particle with linear drag + gravity, closed form:
//   v(t) = (v0 + g/d)·e^(−dt) − g/d   (vertical, g downward positive)
// integrated per axis. With drag→0 this is plain projectile motion.
// floorY clamps settling (dust comes to rest on the ground instead of sinking).
export function dragParticle(p0, v0, tau, { drag = 1.5, gravity = 9.8, floorY = null } = {}) {
  const t = Math.max(0, tau);
  let x, y, z;
  if (drag <= 1e-6) {
    x = p0[0] + v0[0] * t;
    y = p0[1] + v0[1] * t - 0.5 * gravity * t * t;
    z = p0[2] + v0[2] * t;
  } else {
    const f = (1 - Math.exp(-drag * t)) / drag;
    x = p0[0] + v0[0] * f;
    z = p0[2] + v0[2] * f;
    y = p0[1] + (v0[1] + gravity / drag) * f - (gravity / drag) * t;
  }
  if (floorY !== null && y < floorY) y = floorY;
  return [x, y, z];
}

// Vertical bounce series for light particles (confetti): launches at vy0,
// hits floorY, rebounds with restitution until the hops are negligible.
export function bounceY(tau, y0, vy0, gravity, floorY, restitution = 0.3) {
  if (!(tau > 0)) return y0;
  let t = tau;
  let y = y0;
  let v = vy0;
  for (let i = 0; i < 8; i++) {
    const disc = v * v + 2 * gravity * Math.max(0, y - floorY);
    const tHit = (v + Math.sqrt(disc)) / gravity;
    if (t < tHit) return y + v * t - 0.5 * gravity * t * t;
    const vHit = Math.abs(v - gravity * tHit);
    t -= tHit;
    y = floorY;
    v = vHit * restitution;
    if (v < 0.08) return floorY;
  }
  return floorY;
}
