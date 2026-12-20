// Painted cartoon characters on canvas cards — the midwest "locked look"
// body plan (ink outlines, egg/squircle heads, bean bodies, mood faces)
// adapted to autoclipper's character defs (skin/shirt/pants/hairStyle/...).
// One body plan for everybody; costume and face change per character.
// Textures are cached on a quantized pose spec, midwest-style, so a walking
// cycle only repaints when the quantized angles actually change.
import * as THREE from 'three';

export const CW = 512, CH = 640, FEET_Y = 598;
const CX = CW / 2;
const LINE = '#241a12'; // warm near-black ink, same family as the old face paint

export const MOODS = {
  smile:   { eyes: 'dot',  mouth: 'smile',    brow: 0.08 },
  grin:    { eyes: 'arc',  mouth: 'grin',     brow: -0.15, headRot: -0.06 },
  angry:   { eyes: 'half', mouth: 'line',     brow: 0.65,  headRot: 0.03, headDY: 2 },
  shock:   { eyes: 'ring', mouth: 'o',        brow: -0.5,  headDY: -2 },
  scared:  { eyes: 'ring', mouth: 'o',        brow: -0.45 },
  sweat:   { eyes: 'dot',  mouth: 'squiggle', brow: -0.25, sweat: true },
  cry:     { eyes: 'shut', mouth: 'squiggle', brow: -0.5,  headRot: 0.1, headDY: 4, tears: true },
  flat:    { eyes: 'half', mouth: 'line',     brow: 0.02 },
  deadpan: { eyes: 'half', mouth: 'line',     brow: 0.05,  headRot: 0.14, headDY: 2 },
  intent:  { eyes: 'half', mouth: 'line',     brow: 0.5,   look: 0.5 },
  puzzled: { eyes: 'dot',  mouth: 'squiggle', brow: -0.45, headRot: 0.2,  headDY: 3 },
  bored:   { eyes: 'line', mouth: 'line',     brow: -0.1,  headRot: 0.16, headDY: 3 },
  smug:    { eyes: 'half', mouth: 'smirk',    brow: 0.3,   headRot: -0.15, headDY: -2 },
  smirk:   { eyes: 'half', mouth: 'smirk',    brow: 0.3,   headRot: -0.15, headDY: -2 },
  laugh:   { eyes: 'arc',  mouth: 'laugh',    brow: -0.2,  headRot: -0.1 },
  worried: { eyes: 'dot',  mouth: 'squiggle', brow: -0.4 },
};
export const resolveMood = (name) => MOODS[name] || MOODS.smile;

function shadeCol(hex, amt) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

const q = (v, step) => Math.round((Number(v) || 0) / step) * step;

// Ordered, quantized spec: stable key order makes the cache key reliable.
export function normalizeSpec(s = {}) {
  return {
    skin: s.skin || '#f3c9a4',
    shirt: s.shirt || '#3a6ea5',
    pants: s.pants || '#2b2f3a',
    jacket: s.jacket || '',
    accent: s.accent || '',
    tie: s.tie || '',
    topKind: s.topKind || 'tee',
    undershirt: s.undershirt || '',
    hairStyle: s.hairStyle || 'bob',
    hair: s.hair || '#3b2a1e',
    accessory: s.accessory || '',
    capeColor: s.capeColor || '#c0392b',
    shoe: s.shoe || '#2563eb',
    face: MOODS[s.face] ? s.face : 'smile',
    blink: !!s.blink,
    talk: s.talk > 0.66 ? 1 : s.talk > 0.33 ? 0.5 : 0,
    back: !!s.back,
    armLU: q(s.armLU, 0.06), armLF: q(s.armLF, 0.06),
    armRU: q(s.armRU, 0.06), armRF: q(s.armRF, 0.06),
    legL: q(s.legL, 0.05), legR: q(s.legR, 0.05),
    kneeL: q(s.kneeL, 0.08), kneeR: q(s.kneeR, 0.08),
    lean: q(s.lean, 0.04), bodyX: q(s.bodyX, 2), bodyY: q(s.bodyY, 3),
    sq: q(s.sq, 0.04),
    headRot: q(s.headRot, 0.04), headDX: q(s.headDX, 2), headDY: q(s.headDY, 2),
    look: q(s.look, 0.5), sit: q(s.sit, 0.1), hs: q(s.hs || 1, 0.05),
  };
}

// Skeleton points for a normalized spec — shared by the painter and by the
// avatar's hand anchor, so held props land on the painted hand.
export function posePoints(s) {
  const cx = CX + s.bodyX;
  const hipY = 388 + s.bodyY;
  const shoulderY = hipY - 168 * (1 + s.sq * 0.7);
  const shY = shoulderY + 14;
  const arm = (sh, u, f) => {
    const el = { x: sh.x + Math.sin(u) * 84, y: sh.y + Math.cos(u) * 84 };
    const ha = { x: el.x + Math.sin(f) * 78, y: el.y + Math.cos(f) * 78 };
    return { sh, el, ha };
  };
  const shL = { x: cx - 84 * (1 - s.sq * 0.4), y: shY };
  const shR = { x: cx + 84 * (1 - s.sq * 0.4), y: shY };
  const leg = (hip, ang, knee, side) => {
    const kn = { x: hip.x + Math.sin(ang) * 104, y: hip.y + Math.cos(ang) * 104 };
    const ft = { x: kn.x + Math.sin(ang - side * knee) * 104, y: kn.y + Math.cos(ang - side * knee) * 104 };
    if (s.sit > 0) { // seated: knees out, feet planted in front
      const k2 = { x: hip.x + side * 60, y: hip.y + 30 };
      const f2 = { x: hip.x - side * 6, y: FEET_Y - 12 };
      kn.x += (k2.x - kn.x) * s.sit; kn.y += (k2.y - kn.y) * s.sit;
      ft.x += (f2.x - ft.x) * s.sit; ft.y += (f2.y - ft.y) * s.sit;
    }
    return { hip, kn, ft };
  };
  const head = { x: cx + s.headDX, y: shoulderY - 80 + s.headDY };
  return {
    cx, hipY, shoulderY, head,
    armL: arm(shL, s.armLU, s.armLF),
    armR: arm(shR, s.armRU, s.armRF),
    legL: leg({ x: cx - 27, y: hipY }, s.legL, s.kneeL, -1),
    legR: leg({ x: cx + 27, y: hipY }, s.legR, s.kneeR, 1),
  };
}

function strokePath(ctx, pts, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

function drawLeg(ctx, leg, pants, shoe) {
  strokePath(ctx, [leg.hip, leg.kn, leg.ft], 42, LINE);
  strokePath(ctx, [leg.hip, leg.kn, leg.ft], 32, pants);
  ctx.save();
  ctx.translate(leg.ft.x, leg.ft.y + 8);
  ctx.fillStyle = shoe;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-25, -8, 50, 22, 9);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-25, 9, 50, 6);
  ctx.restore();
}

function drawArm(ctx, arm, sleeve, skin, longSleeve) {
  strokePath(ctx, [arm.sh, arm.el, arm.ha], 36, LINE);
  strokePath(ctx, [arm.sh, arm.el], 26, sleeve);
  if (longSleeve) {
    strokePath(ctx, [arm.el, arm.ha], 23, sleeve);
    const cuffA = { x: arm.el.x + (arm.ha.x - arm.el.x) * 0.7, y: arm.el.y + (arm.ha.y - arm.el.y) * 0.7 };
    const cuffB = { x: arm.el.x + (arm.ha.x - arm.el.x) * 0.9, y: arm.el.y + (arm.ha.y - arm.el.y) * 0.9 };
    strokePath(ctx, [cuffA, cuffB], 24, '#f3f4f6');
  } else {
    strokePath(ctx, [arm.el, arm.ha], 21, skin);
  }
  ctx.fillStyle = skin;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(arm.ha.x, arm.ha.y, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

function torsoPath(ctx, s, pts) {
  const midY = (pts.hipY + pts.shoulderY) / 2 + 6;
  const rx = 80 * (1 - s.sq * 0.45);
  const ry = (pts.hipY - pts.shoulderY) * 0.6 * (1 + s.sq * 0.3);
  ctx.beginPath();
  ctx.ellipse(pts.cx, midY, rx, ry, s.lean * 0.6, 0, Math.PI * 2);
  return { midY, rx, ry };
}

function drawTorso(ctx, s, pts) {
  const coat = s.jacket || s.shirt;
  const { rx } = torsoPath(ctx, s, pts);
  ctx.save();
  torsoPath(ctx, s, pts);
  ctx.clip();
  ctx.fillStyle = coat;
  ctx.fillRect(pts.cx - rx - 4, pts.shoulderY - 30, rx * 2 + 8, pts.hipY - pts.shoulderY + 60);
  // trousers waistband across the bottom of the torso
  ctx.fillStyle = s.pants;
  ctx.fillRect(pts.cx - rx - 4, pts.hipY - 18, rx * 2 + 8, 44);
  if (!s.back) {
    if (s.undershirt) {
      ctx.fillStyle = s.undershirt;
      ctx.fillRect(pts.cx - 20, pts.shoulderY - 26, 40, pts.hipY - pts.shoulderY + 20);
    }
    if (s.jacket || s.topKind === 'suit') {
      ctx.fillStyle = shadeCol(coat, -0.22);
      ctx.fillRect(pts.cx - rx - 4, pts.shoulderY - 30, rx * 0.52, pts.hipY - pts.shoulderY + 60);
      ctx.fillRect(pts.cx + rx * 0.48, pts.shoulderY - 30, rx * 0.52, pts.hipY - pts.shoulderY + 60);
      ctx.fillStyle = s.undershirt || '#f3f4f6';
      ctx.beginPath();
      ctx.moveTo(pts.cx - 24, pts.shoulderY - 28);
      ctx.lineTo(pts.cx + 24, pts.shoulderY - 28);
      ctx.lineTo(pts.cx, pts.shoulderY + 78);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = s.tie || s.accent || '#c0392b';
      ctx.beginPath();
      ctx.moveTo(pts.cx - 7, pts.shoulderY - 22);
      ctx.lineTo(pts.cx + 7, pts.shoulderY - 22);
      ctx.lineTo(pts.cx + 5, pts.shoulderY + 52);
      ctx.lineTo(pts.cx, pts.shoulderY + 66);
      ctx.lineTo(pts.cx - 5, pts.shoulderY + 52);
      ctx.closePath(); ctx.fill();
    } else if (s.topKind === 'hoodie') {
      ctx.fillStyle = shadeCol(coat, -0.14);
      ctx.beginPath();
      ctx.moveTo(pts.cx - 38, pts.hipY - 8);
      ctx.lineTo(pts.cx + 38, pts.hipY - 8);
      ctx.lineTo(pts.cx + 48, pts.hipY - 52);
      ctx.lineTo(pts.cx - 48, pts.hipY - 52);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = LINE; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = '#f3f4f6'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (const dx of [-11, 11]) {
        ctx.beginPath(); ctx.moveTo(pts.cx + dx, pts.shoulderY + 16); ctx.lineTo(pts.cx + dx, pts.shoulderY + 52); ctx.stroke();
      }
    } else if (s.topKind === 'stripes') {
      ctx.fillStyle = s.accent || '#ffffff';
      for (const fy of [0.3, 0.52, 0.74]) {
        const y = pts.shoulderY + (pts.hipY - pts.shoulderY) * fy;
        ctx.fillRect(pts.cx - rx - 4, y, rx * 2 + 8, 15);
      }
    } else if (s.topKind === 'vest') {
      ctx.fillStyle = s.accent || '#f59e0b';
      ctx.fillRect(pts.cx - rx - 4, pts.shoulderY - 30, rx * 0.34, pts.hipY - pts.shoulderY + 60);
      ctx.fillRect(pts.cx + rx * 0.66, pts.shoulderY - 30, rx * 0.34, pts.hipY - pts.shoulderY + 60);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(pts.cx - rx - 4, pts.shoulderY + 62, rx * 2 + 8, 13);
    } else if (s.topKind === 'tee') {
      ctx.fillStyle = s.accent || '#f3f4f6';
      ctx.fillRect(pts.cx - 19, pts.shoulderY + 30, 38, 11);
    }
  }
  ctx.restore();
  torsoPath(ctx, s, pts);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 7;
  ctx.stroke();
}

function headPath(ctx, c, hs, squircle) {
  ctx.beginPath();
  if (squircle) ctx.roundRect(c.x - 76 * hs, c.y - 80 * hs, 152 * hs, 160 * hs, 46 * hs);
  else ctx.ellipse(c.x, c.y, 74 * hs, 92 * hs, 0, 0, Math.PI * 2);
}

function drawHair(ctx, s, c, hs, squircle) {
  const col = s.hair;
  const rx = (squircle ? 76 : 74) * hs;
  const ry = (squircle ? 80 : 92) * hs;
  const cap = (dropNet) => { // hair cap over the top of the head
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx * 1.04, ry * 1.04, 0, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(c.x, c.y - ry * dropNet, c.x - rx * 1.04, c.y);
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = col;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 5;
  switch (s.hairStyle) {
    case 'spiky': {
      cap(0.55);
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const x = c.x - rx * 0.62 + i * rx * 0.31;
        ctx.moveTo(x, c.y - ry * 0.78);
        ctx.lineTo(x + rx * 0.13, c.y - ry * 1.22);
        ctx.lineTo(x + rx * 0.27, c.y - ry * 0.82);
      }
      ctx.fill();
      break;
    }
    case 'curly': {
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + (i / 6) * Math.PI;
        const px = c.x + Math.cos(a) * rx * 0.82;
        const py = c.y + Math.sin(a) * ry * 0.82 - ry * 0.08;
        ctx.beginPath(); ctx.arc(px, py, 21 * hs, 0, Math.PI * 2); ctx.fill();
      }
      cap(0.6);
      break;
    }
    case 'bob': {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx * 1.1, ry * 1.06, 0, Math.PI * 0.95, Math.PI * 2.05);
      ctx.lineTo(c.x + rx * 1.08, c.y + ry * 0.55);
      ctx.lineTo(c.x + rx * 0.72, c.y + ry * 0.55);
      ctx.lineTo(c.x + rx * 0.66, c.y - ry * 0.3);
      ctx.quadraticCurveTo(c.x, c.y - ry * 0.52, c.x - rx * 0.66, c.y - ry * 0.3);
      ctx.lineTo(c.x - rx * 0.72, c.y + ry * 0.55);
      ctx.lineTo(c.x - rx * 1.08, c.y + ry * 0.55);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    }
    case 'bun': {
      cap(0.68);
      ctx.beginPath(); ctx.arc(c.x, c.y - ry * 1.02, 21 * hs, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      break;
    }
    case 'mohawk': {
      ctx.beginPath();
      ctx.moveTo(c.x - 14 * hs, c.y - ry * 0.55);
      ctx.quadraticCurveTo(c.x - 20 * hs, c.y - ry * 1.3, c.x, c.y - ry * 1.34);
      ctx.quadraticCurveTo(c.x + 20 * hs, c.y - ry * 1.3, c.x + 14 * hs, c.y - ry * 0.55);
      ctx.quadraticCurveTo(c.x, c.y - ry * 0.78, c.x - 14 * hs, c.y - ry * 0.55);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    }
    case 'cap': {
      // dome with a high hairline, then a shallow crescent brim under its front edge
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx * 1.05, ry * 1.02, 0, Math.PI, Math.PI * 2);
      ctx.quadraticCurveTo(c.x, c.y - ry * 0.78, c.x - rx * 1.05, c.y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      const by = c.y - ry * 0.52;
      ctx.fillStyle = shadeCol(col, -0.3);
      ctx.beginPath();
      ctx.moveTo(c.x - rx * 0.98, by);
      ctx.quadraticCurveTo(c.x, by + 20 * hs, c.x + rx * 0.98, by);
      ctx.quadraticCurveTo(c.x, by - 7 * hs, c.x - rx * 0.98, by);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = col;
      break;
    }
    case 'beanie': {
      cap(0.45);
      ctx.fillStyle = shadeCol(col, -0.28);
      ctx.fillRect(c.x - rx * 1.04, c.y - ry * 0.62, rx * 2.08, 20 * hs);
      ctx.strokeRect(c.x - rx * 1.04, c.y - ry * 0.62, rx * 2.08, 20 * hs);
      ctx.fillStyle = col;
      break;
    }
    case 'headphones': {
      cap(0.55);
      ctx.strokeStyle = LINE; ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx * 1.12, ry * 1.12, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = s.accent || s.shirt;
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.roundRect(c.x + sd * rx * 1.02 - 14 * hs, c.y - 6, 30 * hs, 48 * hs, 10 * hs);
        ctx.fill(); ctx.strokeStyle = LINE; ctx.lineWidth = 5; ctx.stroke();
      }
      break;
    }
    case 'tophat': {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(c.x - rx * 0.68, c.y - ry * 1.28, rx * 1.36, ry * 0.78, 10 * hs);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c9a227';
      ctx.fillRect(c.x - rx * 0.68, c.y - ry * 0.66, rx * 1.36, 15 * hs);
      ctx.fillStyle = shadeCol(col, -0.3);
      ctx.beginPath();
      ctx.ellipse(c.x, c.y - ry * 0.56, rx * 1.28, 16 * hs, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      break;
    }
    case 'crown': {
      ctx.fillStyle = '#f2b632';
      ctx.strokeStyle = LINE; ctx.lineWidth = 5;
      ctx.beginPath();
      const bw = rx * 1.7, by = c.y - ry * 0.72;
      ctx.moveTo(c.x - bw / 2, by);
      for (let i = 0; i <= 4; i++) {
        const px = c.x - bw / 2 + (i * bw) / 4;
        ctx.lineTo(px, by - ry * (i % 2 ? 0.3 : 0.46));
        if (i < 4) ctx.lineTo(px + bw / 8, by - ry * 0.16);
      }
      ctx.lineTo(c.x + bw / 2, by + 22 * hs);
      ctx.lineTo(c.x - bw / 2, by + 22 * hs);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    }
    case 'baby_curl': {
      cap(0.5);
      ctx.strokeStyle = col; ctx.lineWidth = 9 * hs; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(c.x + 8 * hs, c.y - ry * 1.02, 13 * hs, Math.PI * 0.2, Math.PI * 1.5);
      ctx.stroke();
      break;
    }
    case 'headband': {
      cap(0.82);
      ctx.fillStyle = s.accent || col;
      ctx.fillRect(c.x - rx * 1.02, c.y - ry * 0.58, rx * 2.04, 19 * hs);
      ctx.strokeRect(c.x - rx * 1.02, c.y - ry * 0.58, rx * 2.04, 19 * hs);
      break;
    }
    case 'hood': {
      // hood rim around the face opening (the hood body sits behind the head)
      ctx.strokeStyle = shadeCol(s.shirt, -0.15);
      ctx.lineWidth = 20 * hs;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx * 1.16, ry * 1.14, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = LINE; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx * 1.3, ry * 1.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'short':
    default: {
      cap(0.78);
      break;
    }
  }
}

function drawFace(ctx, s, c, hs, mood) {
  const ink = LINE;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lookX = (mood.look ?? s.look) * 7 * hs;
  // soft cheek warmth so faces feel illustrated, not flat
  ctx.fillStyle = 'rgba(244,114,114,0.3)';
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(c.x + sd * 44 * hs + lookX * 0.4, c.y + 26 * hs, 13 * hs, 8 * hs, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = ink;
  const eyeY = c.y - 4 * hs;
  const eye = (x, kind) => {
    ctx.save();
    ctx.translate(x, eyeY);
    if (kind === 'dot') {
      ctx.beginPath(); ctx.ellipse(lookX * 0.4, 0, 8 * hs, 11 * hs, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(lookX * 0.4 - 3 * hs, -4 * hs, 3 * hs, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ink;
    } else if (kind === 'ring') {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(0, 0, 12 * hs, 14 * hs, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 5 * hs; ctx.stroke();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.arc(lookX * 0.5, 0, 5 * hs, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'half') {
      ctx.beginPath();
      ctx.ellipse(lookX * 0.4, 2 * hs, 10 * hs, 8 * hs, 0, 0, Math.PI);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 5 * hs;
      ctx.beginPath(); ctx.moveTo(-11 * hs, 1 * hs); ctx.lineTo(11 * hs, 1 * hs); ctx.stroke();
    } else if (kind === 'arc') {
      ctx.strokeStyle = ink; ctx.lineWidth = 7 * hs;
      ctx.beginPath(); ctx.arc(0, 3 * hs, 11 * hs, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
    } else if (kind === 'shut' || kind === 'line') {
      ctx.strokeStyle = ink; ctx.lineWidth = 6 * hs;
      ctx.beginPath();
      ctx.moveTo(-11 * hs, 0); ctx.quadraticCurveTo(0, (kind === 'shut' ? 7 : 2) * hs, 11 * hs, 0);
      ctx.stroke();
    }
    ctx.restore();
  };
  const brow = (x, sd) => {
    const b = mood.brow || 0;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 7 * hs;
    ctx.beginPath();
    ctx.moveTo(x - sd * 17 * hs, eyeY - 26 * hs - b * 4 * hs);
    ctx.quadraticCurveTo(x, eyeY - 30 * hs - b * 9 * hs, x + sd * 17 * hs, eyeY - 24 * hs + b * 7 * hs);
    ctx.stroke();
  };
  if (s.blink) {
    eye(c.x - 30 * hs, 'shut'); eye(c.x + 30 * hs, 'shut');
  } else {
    eye(c.x - 30 * hs, mood.eyes); eye(c.x + 30 * hs, mood.eyes);
  }
  brow(c.x - 30 * hs, -1); brow(c.x + 30 * hs, 1);

  // nose: one small curve, kept subtle
  ctx.strokeStyle = ink; ctx.lineWidth = 5 * hs;
  ctx.beginPath();
  ctx.moveTo(c.x + lookX * 0.3 + 3 * hs, c.y + 10 * hs);
  ctx.quadraticCurveTo(c.x + lookX * 0.3 + 8 * hs, c.y + 20 * hs, c.x + lookX * 0.3 + 2 * hs, c.y + 24 * hs);
  ctx.stroke();

  const my = c.y + 42 * hs;
  ctx.strokeStyle = ink;
  if (s.talk > 0) {
    const h = (5 + s.talk * 11) * hs;
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.ellipse(c.x, my, 19 * hs, h, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f7f3e8';
    ctx.beginPath(); ctx.ellipse(c.x, my - h * 0.55, 13 * hs, 4 * hs, 0, 0, Math.PI * 2); ctx.fill();
  } else if (mood.mouth === 'line') {
    ctx.lineWidth = 6 * hs;
    ctx.beginPath(); ctx.moveTo(c.x - 17 * hs, my); ctx.lineTo(c.x + 17 * hs, my); ctx.stroke();
  } else if (mood.mouth === 'smile') {
    ctx.lineWidth = 6 * hs;
    ctx.beginPath(); ctx.arc(c.x, my - 12 * hs, 21 * hs, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke();
  } else if (mood.mouth === 'grin' || mood.mouth === 'laugh') {
    ctx.fillStyle = '#fff7ea';
    ctx.lineWidth = 5 * hs;
    ctx.beginPath();
    ctx.moveTo(c.x - 22 * hs, my - 8 * hs);
    ctx.quadraticCurveTo(c.x, my + (mood.mouth === 'laugh' ? 30 : 20) * hs, c.x + 22 * hs, my - 8 * hs);
    ctx.quadraticCurveTo(c.x, my - 1 * hs, c.x - 22 * hs, my - 8 * hs);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (mood.mouth === 'laugh') {
      ctx.fillStyle = '#e88a8a';
      ctx.beginPath(); ctx.ellipse(c.x, my + 13 * hs, 11 * hs, 6 * hs, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (mood.mouth === 'smirk') {
    ctx.lineWidth = 6 * hs;
    ctx.beginPath();
    ctx.moveTo(c.x - 14 * hs, my + 2 * hs);
    ctx.quadraticCurveTo(c.x + 6 * hs, my + 7 * hs, c.x + 20 * hs, my - 5 * hs);
    ctx.stroke();
  } else if (mood.mouth === 'squiggle') {
    ctx.lineWidth = 5 * hs;
    ctx.beginPath();
    ctx.moveTo(c.x - 18 * hs, my);
    ctx.quadraticCurveTo(c.x - 9 * hs, my - 6 * hs, c.x, my);
    ctx.quadraticCurveTo(c.x + 9 * hs, my + 6 * hs, c.x + 18 * hs, my);
    ctx.stroke();
  } else { // 'o'
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.ellipse(c.x, my + 2 * hs, 10 * hs, 13 * hs, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (mood.sweat) {
    ctx.fillStyle = '#60c7ff';
    ctx.beginPath(); ctx.ellipse(c.x + 52 * hs, c.y - 34 * hs, 8 * hs, 12 * hs, -0.3, 0, Math.PI * 2); ctx.fill();
  }
  if (mood.tears) {
    ctx.fillStyle = '#6fc3ff';
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(c.x + sd * 34 * hs, c.y + 22 * hs, 5 * hs, 9 * hs, sd * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawChar(ctx, s, pts) {
  const mood = resolveMood(s.face);
  const longSleeve = !(s.topKind === 'tee' || s.topKind === 'stripes');
  const coat = s.jacket || s.shirt;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // cape behind the body (front view) / over the back (back view, after torso)
  const drawCape = () => {
    ctx.fillStyle = s.capeColor;
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(pts.cx - 62, pts.shoulderY - 6);
    ctx.lineTo(pts.cx + 62, pts.shoulderY - 6);
    ctx.lineTo(pts.cx + 92, pts.hipY + 96);
    ctx.lineTo(pts.cx - 92, pts.hipY + 96);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  if (s.accessory === 'cape' && !s.back) drawCape();
  if (s.accessory === 'backpack' && !s.back) {
    ctx.fillStyle = '#5c4033';
    ctx.strokeStyle = LINE; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.roundRect(pts.cx - 92, pts.shoulderY - 14, 184, 190, 26); ctx.fill(); ctx.stroke();
  }
  if (s.hairStyle === 'hood') { // hood body behind head + shoulders
    ctx.fillStyle = shadeCol(s.shirt, -0.12);
    ctx.strokeStyle = LINE; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.roundRect(pts.cx - 86, pts.head.y - 104 * s.hs, 172, 190, 50); ctx.fill(); ctx.stroke();
  }

  drawLeg(ctx, pts.legL, s.pants, s.shoe);
  drawLeg(ctx, pts.legR, s.pants, s.shoe);
  drawTorso(ctx, s, pts);
  drawArm(ctx, pts.armL, s.jacket || s.shirt, s.skin, longSleeve);
  if (s.accessory === 'backpack' && s.back) {
    ctx.fillStyle = '#5c4033';
    ctx.strokeStyle = LINE; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.roundRect(pts.cx - 80, pts.shoulderY - 10, 160, 184, 26); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a5846';
    ctx.beginPath(); ctx.roundRect(pts.cx - 58, pts.shoulderY + 26, 116, 64, 14); ctx.fill(); ctx.stroke();
  }
  if (s.accessory === 'cape' && s.back) drawCape();
  drawArm(ctx, pts.armR, s.jacket || s.shirt, s.skin, longSleeve);

  // head group: ears, shape, hair, face — rolled about the neck
  const squircle = s.hairStyle === 'bob' || s.hairStyle === 'bun';
  const hs = s.hs;
  ctx.save();
  ctx.translate(pts.head.x, pts.head.y + 74 * hs);
  ctx.rotate((mood.headRot || 0) + s.headRot);
  ctx.translate(-pts.cx, -(pts.head.y + 74 * hs));
  const c = { x: pts.cx + s.headDX, y: pts.head.y };
  if (!s.back && s.hairStyle !== 'bob' && s.hairStyle !== 'hood' && s.hairStyle !== 'headphones') {
    ctx.fillStyle = s.skin;
    ctx.strokeStyle = LINE; ctx.lineWidth = 5;
    for (const sd of [-1, 1]) {
      ctx.beginPath(); ctx.arc(c.x + sd * (squircle ? 76 : 74) * hs, c.y + 6 * hs, 14 * hs, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  headPath(ctx, c, hs, squircle);
  ctx.fillStyle = s.skin;
  ctx.fill();
  ctx.strokeStyle = LINE; ctx.lineWidth = 7; ctx.stroke();
  if (s.back) {
    // back of the head: hair covers the whole shape
    headPath(ctx, c, hs * 1.03, squircle);
    ctx.fillStyle = s.hair;
    ctx.fill();
    if (s.hairStyle === 'bun') {
      ctx.beginPath(); ctx.arc(c.x, c.y - 92 * hs * 1.03, 20 * hs, 0, Math.PI * 2); ctx.fill();
    }
    if (s.hairStyle === 'cap' || s.hairStyle === 'beanie' || s.hairStyle === 'tophat' || s.hairStyle === 'crown') {
      drawHair(ctx, s, c, hs, squircle);
    }
  } else {
    drawHair(ctx, s, c, hs, squircle);
    drawFace(ctx, s, c, hs, mood);
    if (s.accessory === 'glasses' || s.accessory === 'monocle') {
      ctx.strokeStyle = LINE; ctx.lineWidth = 5 * hs;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      const ey = c.y - 4 * hs;
      if (s.accessory === 'glasses') {
        for (const sd of [-1, 1]) {
          ctx.beginPath(); ctx.roundRect(c.x + sd * 30 * hs - 19 * hs, ey - 16 * hs, 38 * hs, 32 * hs, 9 * hs);
          ctx.fill(); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(c.x - 11 * hs, ey - 4 * hs); ctx.lineTo(c.x + 11 * hs, ey - 4 * hs); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(c.x + 30 * hs, ey, 20 * hs, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 3 * hs;
        ctx.beginPath();
        ctx.moveTo(c.x + 46 * hs, ey + 12 * hs);
        ctx.quadraticCurveTo(c.x + 62 * hs, c.y + 54 * hs, c.x + 44 * hs, c.y + 84 * hs);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

const TEX_CACHE = new Map();
const TEX_MAX = 40;

export function charTexture(rawSpec) {
  const s = normalizeSpec(rawSpec);
  const key = JSON.stringify(s);
  const hit = TEX_CACHE.get(key);
  if (hit) {
    TEX_CACHE.delete(key);
    TEX_CACHE.set(key, hit); // refresh LRU order
    return hit;
  }
  if (TEX_CACHE.size >= TEX_MAX) {
    const oldest = TEX_CACHE.keys().next().value;
    TEX_CACHE.get(oldest).dispose();
    TEX_CACHE.delete(oldest);
  }
  const canvas = document.createElement('canvas');
  canvas.width = CW;
  canvas.height = CH;
  const ctx = canvas.getContext('2d');
  drawChar(ctx, s, posePoints(s));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  TEX_CACHE.set(key, tex);
  return tex;
}
