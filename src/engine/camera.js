// Camera director: every shot type is a pure function of shot progress `k` (0..1).
// yaw 0 faces +z, which is the default camera side.
//
// Distances are metres, but every default is worked out from the actor's real
// height, so a tall character with a hat and a short one both fill the frame the
// same way. Leave `dist` out of a shot and it frames itself.

export function dirFromYaw(yaw) {
  return [Math.sin(yaw), Math.cos(yaw)];
}

const HEAD = 0.7; // head centre, as a fraction of total height
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerpN = (a, b, t) => a + (b - a) * t;

export function computeCamera(cam, actors, k, t) {
  const c = Object.assign({ fov: 44 }, cam || {});
  const a = actors[c.a] || Object.values(actors)[0] || { x: 0, z: 0, y0: 0, h: 2.9, yaw: 0 };
  const b = actors[c.b];
  const ax = a.x, az = a.z;
  const base = a.y0 || 0;
  const H = a.h || 2.9;
  const head = base + H * HEAD;
  const [fx, fz] = dirFromYaw(a.yaw || 0);
  const drift = (n) => Math.sin(t * 0.7 + n) * 0.03 + Math.sin(t * 1.9 + n * 2) * 0.01;
  const push = 1 - 0.05 * k;

  let pos, target, fov = c.fov;

  switch (c.type) {
    case 'wide': {
      const at = c.at || [ax * 0.25, base + H * 1.7, az + H * 4.4];
      pos = [at[0] + drift(1), at[1] + drift(2), at[2] - 1.6 * k];
      target = c.target || [ax * 0.5, head, az - 4];
      fov = c.fov || 50;
      break;
    }
    case 'close': {
      // 1.35 x height keeps a hat and the shoulders in frame; 1.1 used to
      // shave the top of the head off on tall characters.
      const d = (c.dist || H * 1.35) * push;
      pos = [ax + fx * d, head + H * 0.02 + drift(3) * 0.03, az + fz * d];
      target = [ax, head, az];
      fov = c.fov || 38;
      break;
    }
    case 'low': {
      const d = (c.dist || H * 1.7) * push;
      pos = [ax + fx * d, c.height ?? 1.2, az + fz * d];
      target = [ax, head, az];
      fov = c.fov || 42;
      break;
    }
    case 'follow': {
      const d = (c.dist || H * 1.5) * push;
      pos = [ax - fx * d, base + (c.height ?? H * 0.6) + drift(5) * 0.03, az - fz * d];
      target = [ax + fx * 1.4, head, az + fz * 1.4];
      fov = c.fov || 46;
      break;
    }
    case 'two': {
      if (!b) return computeCamera({ ...c, type: 'medium' }, actors, k, t);
      const mx = (ax + b.x) / 2, mz = (az + b.z) / 2;
      const dx = b.x - ax, dz = b.z - az;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;
      const d = (c.dist || H * 2.0) * push;
      const side = c.side === -1 ? -1 : 1;
      pos = [mx + nx * d * side, base + (c.height ?? H * 0.6) + drift(6) * 0.03, mz + nz * d * side];
      target = [mx, (head + (b.y0 || 0) + (b.h || 2.9) * HEAD) / 2, mz];
      fov = c.fov || 42;
      break;
    }
    case 'over': {
      const who = b || a;
      const [bx, bz] = dirFromYaw(who.yaw || 0);
      const h = Math.hypot(who.x - ax, who.z - az) || 1;
      const ux = (ax - who.x) / h, uz = (az - who.z) / h;
      pos = [
        who.x + bx * 0.55 - ux * 0.55 + ux * 0.85,
        (who.y0 || 0) + (who.h || 2.9) * 0.9 + drift(7) * 0.02,
        who.z + bz * 0.55 - uz * 0.55 + uz * 0.85,
      ];
      target = [ax, head, az];
      fov = c.fov || 40;
      break;
    }
    case 'orbit': {
      const d = (c.dist || H * 1.6) * push;
      const from = (c.from ?? -35) * (Math.PI / 180);
      const to = (c.to ?? 25) * (Math.PI / 180);
      const ang = from + (to - from) * k;
      pos = [ax + Math.sin(ang) * d, base + (c.height ?? H * 0.55) + drift(9) * 0.02, az + Math.cos(ang) * d];
      target = [ax, head, az];
      fov = c.fov || 44;
      break;
    }
    case 'crashzoom': {
      // Shotcraft's crash-zoom-punch: rush from wide to close in the first
      // quarter of the shot (ease-in), overshoot a touch, then settle.
      const u = clamp01(k / 0.28);
      const e = u * u * u;
      const d0 = c.dist || H * 3.0;
      const d1 = c.distIn || H * 1.22;
      let d = lerpN(d0, d1, e);
      if (k > 0.28) d -= Math.sin(Math.min(1, (k - 0.28) / 0.3) * Math.PI) * d1 * 0.06;
      pos = [ax + fx * d, head + H * 0.02 + drift(3) * 0.03, az + fz * d];
      target = [ax, head, az];
      fov = lerpN(52, c.fov || 36, e);
      break;
    }
    case 'pullback': {
      // Shotcraft's pull-back-isolation: start close on the subject, ease out
      // to the wide framing over the whole shot (an ending that exhales).
      const e = 1 - Math.pow(1 - k, 3);
      const dIn = c.distIn || H * 1.3;
      const closePos = [ax + fx * dIn, head + H * 0.05, az + fz * dIn];
      const widePos = c.at || [ax * 0.25, base + H * 1.7, az + H * 4.4];
      const wideTar = c.target || [ax * 0.5, head, az - 4];
      pos = [lerpN(closePos[0], widePos[0], e), lerpN(closePos[1], widePos[1], e), lerpN(closePos[2], widePos[2], e)];
      target = [lerpN(ax, wideTar[0], e), lerpN(head, wideTar[1], e), lerpN(az, wideTar[2], e)];
      fov = lerpN(c.fovIn || 38, c.fov || 54, e);
      break;
    }
    case 'medium':
    default: {
      const d = (c.dist || H * 1.9) * push;
      pos = [ax + fx * d, base + (c.height ?? H * 0.62) + drift(8) * 0.02, az + fz * d];
      target = [ax, head, az];
      fov = c.fov || 42;
    }
  }

  const focus = Math.hypot(pos[0] - target[0], pos[1] - target[1], pos[2] - target[2]);
  if (c.shake) {
    // a short jolt when something heavy lands, not a wobbly camera all shot
    const jolt = Math.max(0, (k - 0.8) / 0.2);
    const j = (Math.sin(t * 63) * 0.05 + Math.sin(t * 41) * 0.03) * jolt;
    pos = [pos[0] + j, pos[1] + j * 0.6, pos[2] + j * 0.4];
  }
  return { pos, target, fov, focus };
}
