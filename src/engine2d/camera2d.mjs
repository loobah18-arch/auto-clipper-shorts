const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

// Projects 3D story world coordinates (x, y, z) into 2D vertical stage pixels.
export function projectWorldPoint(x = 0, z = 0, y0 = 0, width = 540, height = 960) {
  const unit = width / 540;
  // Clamp z into the readable stage depth band (-8 .. +7)
  const depth = clamp((z + 8) / 15, 0, 1);
  const horizonY = height * 0.54;
  const frontY = height * 0.80;
  const screenX = width * 0.5 + x * (34 * unit) * (0.72 + depth * 0.34);
  const floorY = lerp(horizonY, frontY, depth) - y0 * (78 * unit);
  const scale = (0.74 + depth * 0.36) * unit;
  return { x: screenX, y: floorY, scale, depth };
}

export function compute2DCamera(cam = {}, actorsSnap = {}, k = 0, t = 0, width = 540, height = 960) {
  const c = cam || {};
  const list = Object.values(actorsSnap || {});
  const a = actorsSnap[c.a] || list[0] || { x: 0, z: 0, y0: 0, h: 2.9 };
  const b = actorsSnap[c.b];

  const ptA = projectWorldPoint(a.x, a.z, a.y0 || 0, width, height);
  const headOffset = (a.h || 2.9) * 34 * (width / 540);
  let focusX = ptA.x;
  let focusY = ptA.y - headOffset * 0.56;
  let zoom = 1.0;

  const driftX = Math.sin(t * 0.85) * 4 + Math.cos(t * 1.9) * 1.5;
  const driftY = Math.cos(t * 0.72) * 3;
  const e = smooth(clamp(k, 0, 1));

  switch (c.type) {
    case 'wide':
      focusX = lerp(width * 0.5, ptA.x, 0.42);
      focusY = height * 0.56;
      zoom = lerp(1.02, 1.10, e);
      break;
    case 'close':
      focusY = ptA.y - headOffset * 0.72;
      zoom = lerp(1.58, 1.72, e);
      break;
    case 'low':
      focusY = ptA.y - headOffset * 0.45;
      zoom = lerp(1.32, 1.44, e);
      break;
    case 'top':
      focusY = lerp(height * 0.46, ptA.y - headOffset * 0.45, 0.5);
      zoom = lerp(1.02, 1.14, e);
      break;
    case 'two':
      if (b) {
        const ptB = projectWorldPoint(b.x, b.z, b.y0 || 0, width, height);
        focusX = (ptA.x + ptB.x) * 0.5;
        focusY = (ptA.y + ptB.y) * 0.5 - headOffset * 0.55;
        const gap = Math.abs(ptA.x - ptB.x) / Math.max(1, width);
        zoom = clamp(1.30 - gap * 0.45, 1.04, 1.34);
      } else {
        zoom = lerp(1.18, 1.28, e);
      }
      break;
    case 'over':
      focusX = b ? lerp(ptA.x, projectWorldPoint(b.x, b.z, b.y0 || 0, width, height).x, 0.35) : ptA.x;
      focusY = ptA.y - headOffset * 0.66;
      zoom = lerp(1.42, 1.54, e);
      break;
    case 'pan': {
      const span = (c.span || 2.8) * 18 * (width / 540);
      const dir = (c.side || 0) < 0 ? -1 : 1;
      focusX = ptA.x + (e - 0.5) * span * dir;
      zoom = 1.18;
      break;
    }
    case 'whip': {
      const wE = 1 - Math.pow(1 - clamp(k / 0.42, 0, 1), 3);
      focusX = ptA.x + (1 - wE) * (width * 0.22) * ((c.side || 0) < 0 ? -1 : 1);
      zoom = lerp(1.02, 1.44, wE);
      break;
    }
    case 'dolly':
      zoom = lerp(1.06, 1.46, e);
      focusY = ptA.y - headOffset * 0.64;
      break;
    case 'crashzoom': {
      const u = clamp(k / 0.26, 0, 1);
      const ce = u * u * u;
      const bounce = k > 0.26 ? Math.sin(Math.min(1, (k - 0.26) / 0.3) * Math.PI) * 0.1 : 0;
      zoom = lerp(1.04, 1.72, ce) + bounce;
      focusY = ptA.y - headOffset * 0.72;
      break;
    }
    case 'pullback': {
      const pe = 1 - Math.pow(1 - clamp(k, 0, 1), 3);
      focusX = lerp(ptA.x, width * 0.5, pe * 0.65);
      focusY = lerp(ptA.y - headOffset * 0.68, height * 0.56, pe);
      zoom = lerp(1.56, 1.04, pe);
      break;
    }
    case 'orbit':
      focusX = ptA.x + Math.sin((e - 0.5) * 1.4) * (24 * (width / 540));
      zoom = lerp(1.22, 1.32, e);
      break;
    case 'follow':
    case 'medium':
    default:
      zoom = lerp(1.20, 1.30, e);
  }

  let shakeX = 0;
  let shakeY = 0;
  if (c.shake) {
    const jolt = Math.max(0, (k - 0.65) / 0.35);
    shakeX = (Math.sin(t * 67) * 9 + Math.cos(t * 43) * 5) * (width / 540) * jolt;
    shakeY = (Math.cos(t * 59) * 7) * (width / 540) * jolt;
  }

  // Clamp focus so zooming near stage edges never reveals black canvas borders
  const halfW = (width * 0.5) / Math.max(1, zoom);
  const halfH = (height * 0.5) / Math.max(1, zoom);
  if (zoom >= 1) {
    focusX = clamp(focusX + driftX, halfW, width - halfW);
    focusY = clamp(focusY + driftY, halfH, height - halfH);
  } else {
    focusX = width * 0.5;
    focusY = height * 0.5;
  }

  return {
    focusX,
    focusY,
    zoom,
    roll: ((Number(c.roll) || 0) * Math.PI) / 180,
    shakeX,
    shakeY,
    isCloseup: zoom >= 1.48,
  };
}
