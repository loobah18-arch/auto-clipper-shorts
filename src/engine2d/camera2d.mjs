const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

// Maps 3D story coordinates into vertical 2D stage pixels with wide horizontal spacing.
export function projectWorldPoint(x = 0, z = 0, y0 = 0, width = 540, height = 960) {
  const unit = width / 540;
  const depth = clamp((z + 8) / 15, 0, 1);
  const horizonY = height * 0.50;
  const frontY = height * 0.74;
  const screenX = width * 0.5 + x * (64 * unit) * (0.76 + depth * 0.30);
  const floorY = lerp(horizonY, frontY, depth) - y0 * (78 * unit);
  const scale = (0.94 + depth * 0.42) * unit;
  return { x: screenX, y: floorY, scale, depth };
}

// Guarantees multiple actors never overlap into a single pile on stage.
export function separateActors2D(positioned = [], minGapPx = 78) {
  if (!Array.isArray(positioned) || positioned.length < 2) return positioned;
  const sorted = positioned.slice().sort((a, b) => a.screenX - b.screenX);
  const origMean = sorted.reduce((acc, a) => acc + a.screenX, 0) / sorted.length;
  for (let i = 1; i < sorted.length; i++) {
    const need = sorted[i - 1].screenX + minGapPx;
    if (sorted[i].screenX < need) sorted[i].screenX = need;
  }
  const shift = origMean - sorted.reduce((acc, a) => acc + a.screenX, 0) / sorted.length;
  for (const a of sorted) a.screenX += shift;
  return positioned;
}

export function compute2DCamera(cam = {}, actorsSnap = {}, k = 0, t = 0, width = 540, height = 960) {
  const c = cam || {};
  const list = Object.values(actorsSnap || {});
  const a = actorsSnap[c.a] || list[0] || { x: 0, z: 0, y0: 0, h: 2.9 };
  const b = actorsSnap[c.b];
  const unit = width / 540;

  const ptA = projectWorldPoint(a.x, a.z, a.y0 || 0, width, height);
  const charPx = 185 * ptA.scale;
  const headY = ptA.y - charPx * 0.78;
  let focusX = ptA.x;
  let focusY = ptA.y - charPx * 0.52;
  let zoom = 1.05;

  const driftX = Math.sin(t * 0.85) * 4 * unit + Math.cos(t * 1.9) * 1.5 * unit;
  const driftY = Math.cos(t * 0.72) * 3 * unit;
  const e = smooth(clamp(k, 0, 1));

  switch (c.type) {
    case 'wide':
      focusX = lerp(width * 0.5, ptA.x, 0.35);
      focusY = height * 0.54;
      zoom = lerp(1.02, 1.09, e);
      break;
    case 'close':
      focusX = ptA.x;
      focusY = headY + 26 * ptA.scale;
      zoom = lerp(1.88, 2.08, e);
      break;
    case 'low':
      focusY = headY + 42 * ptA.scale;
      zoom = lerp(1.42, 1.56, e);
      break;
    case 'top':
      focusY = lerp(height * 0.45, ptA.y - charPx * 0.4, 0.5);
      zoom = lerp(1.04, 1.15, e);
      break;
    case 'two':
      if (b) {
        const ptB = projectWorldPoint(b.x, b.z, b.y0 || 0, width, height);
        focusX = (ptA.x + ptB.x) * 0.5;
        focusY = (ptA.y + ptB.y) * 0.5 - charPx * 0.5;
        const gap = Math.abs(ptA.x - ptB.x) / Math.max(1, width);
        zoom = clamp(1.36 - gap * 0.42, 1.04, 1.38);
      } else {
        zoom = lerp(1.22, 1.34, e);
      }
      break;
    case 'over':
      focusX = b ? lerp(ptA.x, projectWorldPoint(b.x, b.z, b.y0 || 0, width, height).x, 0.35) : ptA.x;
      focusY = headY + 32 * ptA.scale;
      zoom = lerp(1.56, 1.72, e);
      break;
    case 'pan': {
      const span = (c.span || 2.8) * 20 * unit;
      const dir = (c.side || 0) < 0 ? -1 : 1;
      focusX = ptA.x + (e - 0.5) * span * dir;
      focusY = ptA.y - charPx * 0.54;
      zoom = 1.24;
      break;
    }
    case 'whip': {
      const wE = 1 - Math.pow(1 - clamp(k / 0.42, 0, 1), 3);
      focusX = ptA.x + (1 - wE) * (width * 0.22) * ((c.side || 0) < 0 ? -1 : 1);
      focusY = headY + 32 * ptA.scale;
      zoom = lerp(1.06, 1.56, wE);
      break;
    }
    case 'dolly':
      zoom = lerp(1.12, 1.62, e);
      focusY = headY + 32 * ptA.scale;
      break;
    case 'crashzoom': {
      const u = clamp(k / 0.26, 0, 1);
      const ce = u * u * u;
      const bounce = k > 0.26 ? Math.sin(Math.min(1, (k - 0.26) / 0.3) * Math.PI) * 0.1 : 0;
      zoom = lerp(1.08, 2.08, ce) + bounce;
      focusY = headY + 24 * ptA.scale;
      break;
    }
    case 'pullback': {
      const pe = 1 - Math.pow(1 - clamp(k, 0, 1), 3);
      focusX = lerp(ptA.x, width * 0.5, pe * 0.65);
      focusY = lerp(headY + 28 * ptA.scale, height * 0.54, pe);
      zoom = lerp(1.82, 1.05, pe);
      break;
    }
    case 'orbit':
      focusX = ptA.x + Math.sin((e - 0.5) * 1.4) * (24 * unit);
      focusY = headY + 34 * ptA.scale;
      zoom = lerp(1.28, 1.40, e);
      break;
    case 'follow':
    case 'medium':
    default:
      focusY = headY + 42 * ptA.scale;
      zoom = lerp(1.30, 1.42, e);
  }

  let shakeX = 0;
  let shakeY = 0;
  if (c.shake) {
    const jolt = Math.max(0, (k - 0.65) / 0.35);
    shakeX = (Math.sin(t * 67) * 8 + Math.cos(t * 43) * 4) * unit * jolt;
    shakeY = (Math.cos(t * 59) * 6) * unit * jolt;
  }

  const halfW = (width * 0.5) / Math.max(1, zoom);
  const halfH = (height * 0.5) / Math.max(1, zoom);
  focusX = clamp(focusX + driftX, halfW, width - halfW);
  focusY = clamp(focusY + driftY, halfH, height - halfH);

  return {
    focusX,
    focusY,
    zoom,
    roll: ((Number(c.roll) || 0) * Math.PI) / 180,
    shakeX,
    shakeY,
    isCloseup: zoom >= 1.65,
  };
}
