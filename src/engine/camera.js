// Camera director: every shot type is a pure function of shot progress `k` (0..1).
// yaw 0 faces +z, which is the default camera side.
//
// Every character-framed shot supports `side` (orbit offset in degrees around the subject)
// and `roll` (Dutch angle in degrees), so no two close-ups or mediums look identical.

export function dirFromYaw(yaw) {
  return [Math.sin(yaw), Math.cos(yaw)];
}

const HEAD = 0.7; // head centre, as a fraction of total height
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerpN = (a, b, t) => a + (b - a) * t;
const rad = (d) => ((Number(d) || 0) * Math.PI) / 180;

const CAM_BOUNDS = {
  room:      { x: [-5.5, 5.5], y: [0.85, 5.8], z: [-5.0, 5.4] },
  alley:     { x: [-3.7, 3.7], y: [0.85, 6.2], z: [-8.6, 6.6] },
  school:    { x: [-3.6, 3.6], y: [0.85, 6.1], z: [-14.0, 7.6] },
  diner:     { x: [-5.5, 5.5], y: [0.85, 5.6], z: [-6.0, 5.4] },
  vault:     { x: [-5.5, 5.5], y: [0.85, 5.9], z: [-7.0, 5.6] },
  precinct:  { x: [-6.0, 6.0], y: [0.85, 5.9], z: [-8.4, 6.4] },
  prison:    { x: [-5.0, 5.0], y: [0.85, 5.8], z: [-6.4, 5.2] },
  museum:    { x: [-6.0, 6.0], y: [0.85, 6.2], z: [-7.4, 6.4] },
  courtroom: { x: [-6.0, 6.0], y: [0.85, 6.1], z: [-7.4, 6.4] },
  plane:     { x: [-0.90, 0.90], y: [1.05, 3.6], z: [-8.0, 7.5] },
  park:      { x: [-6.4, 6.4], y: [0.90, 8.0], z: [-4.5, 9.0] },
};
const clampRange = (v, r) => Math.min(r[1], Math.max(r[0], v));

export function computeCamera(cam, actors, k, t, place = '') {
  const c = Object.assign({}, cam || {});
  const a = actors[c.a] || Object.values(actors)[0] || { x: 0, z: 0, y0: 0, h: 2.9, yaw: 0 };
  const b = actors[c.b];
  const ax = a.x, az = a.z;
  const base = a.y0 || 0;
  const H = a.h || 2.9;
  const isHumanRig = (a.headFrac || HEAD) > 0.8;
  const head = base + H * (a.headFrac || HEAD);
  const facingYaw = (a.yaw || 0) + rad(c.side || 0);
  const [fx, fz] = dirFromYaw(facingYaw);
  const ek = k * k * (3 - 2 * k);
  const drift = (n) => Math.sin(t * 0.7 + n) * 0.025 + Math.sin(t * 1.9 + n * 2) * 0.008;
  const push = 1 - 0.06 * ek;

  let pos, target, fov = c.fov || 44, whipBlur = 0;

  switch (c.type) {
    case 'wide': {
      const at = c.at || [ax * 0.7 + 0.4, base + H * (isHumanRig ? 1.15 : 1.65), az + H * (isHumanRig ? 2.6 : 3.9)];
      pos = [at[0] + drift(1), at[1] + drift(2), at[2] - 1.1 * ek];
      target = c.target || [ax * 0.85, head - H * (isHumanRig ? 0.12 : 0), az - 1.6];
      fov = c.fov || 46;
      break;
    }
    case 'close': {
      const d = (c.dist || H * (isHumanRig ? 0.98 : 1.8)) * push;
      pos = [ax + fx * d, head + H * 0.01 + drift(3) * 0.02, az + fz * d];
      target = [ax, head - H * 0.02, az];
      fov = c.fov || 38;
      break;
    }
    case 'insert': {
      const d = (c.dist || H * (isHumanRig ? 1.18 : 1.45)) * push;
      const py = base + H * (isHumanRig ? 0.72 : 0.56);
      pos = [ax + fx * d + 0.14, py + 0.08, az + fz * d];
      target = [ax + 0.06, py, az + 0.18];
      fov = c.fov || 40;
      break;
    }
    case 'low': {
      const d = (c.dist || H * 1.95) * push;
      pos = [ax + fx * d, base + (c.height ?? H * 0.34), az + fz * d];
      target = [ax, head + H * 0.06, az];
      fov = c.fov || 45;
      break;
    }
    case 'top': {
      const d = (c.dist || H * (isHumanRig ? 1.75 : 2.2)) * (1 - 0.05 * k);
      pos = [ax + fx * d * 0.85, base + H * (isHumanRig ? 1.55 : 2.3) + drift(4) * 0.03, az + fz * d * 0.9];
      target = [ax, base + H * (isHumanRig ? 0.65 : 0.48), az];
      fov = c.fov || 46;
      break;
    }
    case 'follow': {
      const [bfx, bfz] = dirFromYaw(a.yaw || 0);
      const d = (c.dist || H * 1.55) * push;
      pos = [ax - bfx * d + fx * 0.5, base + (c.height ?? H * 0.65) + drift(5) * 0.03, az - bfz * d];
      target = [ax + bfx * 1.4, head, az + bfz * 1.4];
      fov = c.fov || 46;
      break;
    }
    case 'two': {
      if (!b) return computeCamera({ ...c, type: 'medium' }, actors, k, t, place);
      const mx = (ax + b.x) / 2, mz = (az + b.z) / 2;
      const dx = b.x - ax, dz = b.z - az;
      const sep = Math.hypot(dx, dz) || 1;
      let nx = -dz / sep, nz = dx / sep;
      let side = c.side < 0 ? -1 : 1;
      // Always stay on the front (+Z) side of a two-shot so the camera never stares at a back wall.
      if (nz * side < 0.15) {
        if (Math.abs(nz) >= 0.15) side = -side;
        else { nx = 0; nz = 1; side = 1; }
      }
      const chosenFov = c.fov || 50;
      const hHalfTan = Math.tan(rad(chosenFov / 2)) * (9 / 16);
      const minFitDist = (sep * 0.5 + 0.68) / Math.max(0.22, hHalfTan);
      const rawDist = Math.max(c.dist || H * 2.1, Math.min(minFitDist, 6.2)) * push;
      const bounds = CAM_BOUNDS[place];
      const maxSafeZ = bounds ? Math.max(2.0, bounds.z[1] - mz) : 9.0;
      // If actors are spread wider than a narrow indoor room lets us fit both, favor the focal speaker cleanly.
      const tooWideForRoom = minFitDist > maxSafeZ + 0.8;
      if (tooWideForRoom) {
        return computeCamera({ ...c, type: 'medium', fov: 44 }, actors, k, t, place);
      }
      const d = Math.min(rawDist, maxSafeZ);
      pos = [mx + nx * d * side, base + (c.height ?? H * 0.66) + drift(6) * 0.02, mz + nz * d * side];
      target = [mx, (head + (b.y0 || 0) + (b.h || 2.9) * (b.headFrac || HEAD)) / 2 - H * 0.05, mz];
      fov = chosenFov;
      break;
    }
    case 'over': {
      if (!b || b === a || place === 'plane' || place === 'cabin' || place === 'vault') {
        return computeCamera({ ...c, type: 'medium' }, actors, k, t, place);
      }
      const who = b;
      const wh = who.h || 2.9;
      const whoHead = (who.y0 || 0) + wh * (who.headFrac || HEAD);
      const [bx, bz] = dirFromYaw(who.yaw || 0);
      const h = Math.hypot(who.x - ax, who.z - az) || 1;
      const ux = (ax - who.x) / h, uz = (az - who.z) / h;
      const sx = -uz, sz = ux;
      pos = [
        who.x + sx * 0.62 - ux * 1.15 + bx * 0.15,
        whoHead - wh * 0.04 + drift(7) * 0.02,
        who.z + sz * 0.62 - uz * 1.15 + bz * 0.15,
      ];
      target = [ax, head - H * 0.03, az];
      fov = c.fov || 40;
      break;
    }
    case 'orbit': {
      const indoorNarrow = ['plane', 'vault', 'museum', 'precinct', 'cabin', 'courtroom', 'room', 'prison'].includes(place);
      const d = (c.dist || H * (indoorNarrow ? 1.65 : 2.0)) * push;
      const from = rad(c.from ?? (indoorNarrow ? -24 : -38));
      const to = rad(c.to ?? (indoorNarrow ? 22 : 28));
      const ang = (a.yaw || 0) + from + (to - from) * ek;
      pos = [ax + Math.sin(ang) * d, base + (c.height ?? H * (isHumanRig ? 0.70 : 0.58)) + drift(9) * 0.02, az + Math.cos(ang) * d];
      target = [ax, head - H * (isHumanRig ? 0.06 : 0), az];
      fov = c.fov || (indoorNarrow ? 42 : 44);
      break;
    }
    case 'pan': {
      const d = c.dist || H * 2.5;
      const span = c.span || 2.8;
      const s = (ek - 0.5) * span * (c.side < 0 ? -1 : 1);
      pos = [ax + s, base + (c.height ?? H * 0.65), az + d];
      target = [ax + s * 0.55, head, az];
      fov = c.fov || 45;
      break;
    }
    case 'whip': {
      const u = clamp01(k / 0.24);
      const e = 1 - Math.pow(1 - u, 3);
      whipBlur = u < 1 ? Math.sin(u * Math.PI) : 0;
      const d = c.dist || H * (isHumanRig ? 1.28 : 2.0);
      const angFrom = (a.yaw || 0) + rad(c.from ?? -72);
      const angTo = (a.yaw || 0) + rad(c.to ?? 12);
      const ang = lerpN(angFrom, angTo, e);
      pos = [ax + Math.sin(ang) * d, head - H * (isHumanRig ? 0.08 : -0.04), az + Math.cos(ang) * d];
      target = [ax, head - H * 0.04, az];
      fov = lerpN(54, c.fov || 38, e);
      break;
    }
    case 'dolly': {
      const e = k * k * (3 - 2 * k);
      const d0 = c.dist || H * 2.6;
      const d1 = c.distIn || H * 1.65;
      const d = lerpN(d0, d1, e);
      pos = [ax + fx * d, head + H * 0.03, az + fz * d];
      target = [ax, head, az];
      fov = lerpN(36, c.fov || 56, e);
      break;
    }
    case 'crashzoom': {
      const u = clamp01(k / 0.28);
      const e = u * u * u;
      const d0 = c.dist || H * 3.1;
      const d1 = c.distIn || H * 1.55;
      let d = lerpN(d0, d1, e);
      if (k > 0.28) d -= Math.sin(Math.min(1, (k - 0.28) / 0.3) * Math.PI) * d1 * 0.06;
      pos = [ax + fx * d, head + H * 0.02 + drift(3) * 0.03, az + fz * d];
      target = [ax, head, az];
      fov = lerpN(52, c.fov || 38, e);
      break;
    }
    case 'pullback': {
      const e = 1 - Math.pow(1 - k, 3);
      const dIn = c.distIn || H * 1.7;
      const closePos = [ax + fx * dIn, head + H * 0.05, az + fz * dIn];
      const widePos = c.at || [ax * 0.7 + 0.4, base + H * 1.65, az + H * 3.9];
      const wideTar = c.target || [ax * 0.85, head, az - 2.2];
      pos = [lerpN(closePos[0], widePos[0], e), lerpN(closePos[1], widePos[1], e), lerpN(closePos[2], widePos[2], e)];
      target = [lerpN(ax, wideTar[0], e), lerpN(head, wideTar[1], e), lerpN(az, wideTar[2], e)];
      fov = lerpN(c.fovIn || 38, c.fov || 54, e);
      break;
    }
    case 'medium':
    default: {
      const d = (c.dist || H * (isHumanRig ? 1.42 : 1.9)) * push;
      pos = [ax + fx * d, base + (c.height ?? H * (isHumanRig ? 0.72 : 0.62)) + drift(8) * 0.02, az + fz * d];
      target = [ax, head - H * (isHumanRig ? 0.08 : 0), az];
      fov = c.fov || 40;
    }
  }

  if (c.shake) {
    const jolt = Math.max(0, (k - 0.72) / 0.28);
    const j = (Math.sin(t * 63) * 0.055 + Math.sin(t * 41) * 0.035) * jolt;
    pos = [pos[0] + j, pos[1] + j * 0.6, pos[2] + j * 0.4];
  }
  const bounds = CAM_BOUNDS[place];
  if (bounds) {
    pos = [
      clampRange(pos[0], bounds.x),
      clampRange(pos[1], bounds.y),
      clampRange(pos[2], bounds.z),
    ];
  }
  const focus = Math.hypot(pos[0] - target[0], pos[1] - target[1], pos[2] - target[2]);
  return { pos, target, fov, focus, roll: rad(c.roll || 0), whipBlur };
}
