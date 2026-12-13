const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const INK = '#120f18';

function strokeFill(ctx, fill, lw) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawLimb(ctx, x1, y1, x2, y2, thickness, fill, lw) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.hypot(x2 - x1, y2 - y1);
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.roundRect(-thickness * 0.45, -thickness * 0.5, len + thickness * 0.9, thickness, thickness * 0.5);
  strokeFill(ctx, fill, lw);
  ctx.restore();
}

function drawHairBack(ctx, style, col, r, lw) {
  ctx.fillStyle = col;
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  if (style === 'bob') {
    ctx.beginPath();
    ctx.roundRect(-r * 1.15, -r * 0.9, r * 2.3, r * 1.85, r * 0.45);
    strokeFill(ctx, col, lw);
  } else if (style === 'hood') {
    ctx.beginPath();
    ctx.arc(0, -r * 0.05, r * 1.24, 0, Math.PI * 2);
    strokeFill(ctx, col, lw);
  } else if (style === 'bun') {
    ctx.beginPath();
    ctx.arc(0, -r * 1.22, r * 0.42, 0, Math.PI * 2);
    strokeFill(ctx, col, lw);
  }
}

function drawHairFront(ctx, style, col, r, lw, facing = 1) {
  if (style === 'cap') {
    ctx.beginPath();
    ctx.arc(0, -r * 0.16, r * 1.08, Math.PI, 0);
    strokeFill(ctx, col, lw);
    // Cap brim
    ctx.beginPath();
    ctx.roundRect(facing > 0 ? -r * 0.2 : -r * 1.48, -r * 0.24, r * 1.65, r * 0.24, r * 0.12);
    strokeFill(ctx, col, lw);
  } else if (style === 'tophat') {
    ctx.beginPath();
    ctx.roundRect(-r * 1.35, -r * 1.05, r * 2.7, r * 0.22, r * 0.08);
    strokeFill(ctx, col, lw);
    ctx.beginPath();
    ctx.roundRect(-r * 0.85, -r * 2.05, r * 1.7, r * 1.05, r * 0.12);
    strokeFill(ctx, col, lw);
    ctx.fillStyle = '#d4a72c';
    ctx.fillRect(-r * 0.84, -r * 1.22, r * 1.68, r * 0.2);
  } else if (style === 'crown') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.9);
    ctx.lineTo(-r * 0.95, -r * 1.55);
    ctx.lineTo(-r * 0.35, -r * 1.18);
    ctx.lineTo(0, -r * 1.68);
    ctx.lineTo(r * 0.35, -r * 1.18);
    ctx.lineTo(r * 0.95, -r * 1.55);
    ctx.lineTo(r * 0.85, -r * 0.9);
    ctx.closePath();
    strokeFill(ctx, '#facc15', lw);
  } else if (style === 'beanie') {
    ctx.beginPath();
    ctx.arc(0, -r * 0.24, r * 1.05, Math.PI, 0);
    strokeFill(ctx, col || '#ef4444', lw);
    ctx.beginPath();
    ctx.roundRect(-r * 1.1, -r * 0.36, r * 2.2, r * 0.28, r * 0.12);
    strokeFill(ctx, col || '#ef4444', lw);
  } else if (style === 'headphones') {
    ctx.beginPath();
    ctx.arc(0, -r * 0.05, r * 1.14, Math.PI, 0);
    ctx.strokeStyle = '#334155'; ctx.lineWidth = lw * 2.4; ctx.stroke();
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(sx * r * 1.05 - r * 0.18, -r * 0.28, r * 0.36, r * 0.62, r * 0.14);
      strokeFill(ctx, col || '#3b82f6', lw);
    }
  } else if (style === 'spiky' || style === 'mohawk') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, -r * 0.52);
    for (let i = -2; i <= 2; i++) {
      ctx.lineTo(i * r * 0.36, -r * (style === 'mohawk' && Math.abs(i) > 0 ? 1.05 : 1.48));
      ctx.lineTo((i + 0.5) * r * 0.36, -r * 0.88);
    }
    ctx.lineTo(r * 0.95, -r * 0.52);
    ctx.closePath();
    strokeFill(ctx, col, lw);
  } else if (style === 'headband') {
    ctx.beginPath();
    ctx.roundRect(-r * 1.03, -r * 0.55, r * 2.06, r * 0.26, r * 0.08);
    strokeFill(ctx, col || '#ef4444', lw);
  } else {
    // Classic clean top bangs for short / curly / bob / bun / default
    ctx.beginPath();
    ctx.arc(0, -r * 0.26, r * 1.06, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(0, -r * 0.35, -r * 1.02, -r * 0.26);
    strokeFill(ctx, col, lw);
  }
}

function drawFace2D(ctx, expr, blink, talkProg, r, lw, facing = 1) {
  const eyeOff = facing * r * 0.12;
  const exL = -r * 0.34 + eyeOff;
  const exR = r * 0.34 + eyeOff;
  const ey = -r * 0.04;

  // Cheek warmth
  ctx.fillStyle = 'rgba(244, 114, 114, 0.28)';
  ctx.beginPath(); ctx.ellipse(exL - r * 0.16, ey + r * 0.26, r * 0.17, r * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(exR + r * 0.16, ey + r * 0.26, r * 0.17, r * 0.09, 0, 0, Math.PI * 2); ctx.fill();

  if (blink) {
    ctx.strokeStyle = INK; ctx.lineWidth = lw * 1.1; ctx.lineCap = 'round';
    for (const ex of [exL, exR]) {
      ctx.beginPath();
      ctx.moveTo(ex - r * 0.14, ey);
      ctx.quadraticCurveTo(ex, ey + r * 0.1, ex + r * 0.14, ey);
      ctx.stroke();
    }
  } else {
    for (const ex of [exL, exR]) {
      ctx.fillStyle = '#18141e';
      ctx.beginPath(); ctx.ellipse(ex, ey, r * 0.14, r * 0.19, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex - r * 0.04, ey - r * 0.07, r * 0.055, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ex + r * 0.05, ey + r * 0.07, r * 0.025, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Expressive eyebrows
  ctx.strokeStyle = INK; ctx.lineWidth = lw * 1.15; ctx.lineCap = 'round';
  const tilt = expr === 'angry' ? 0.14 : (expr === 'scared' || expr === 'shock' || expr === 'sweat' ? -0.16 : -0.04);
  ctx.beginPath();
  ctx.moveTo(exL - r * 0.18, ey - r * 0.30 - r * tilt);
  ctx.lineTo(exL + r * 0.15, ey - r * 0.30 + r * tilt);
  ctx.moveTo(exR - r * 0.15, ey - r * 0.30 + r * tilt);
  ctx.lineTo(exR + r * 0.18, ey - r * 0.30 - r * tilt);
  ctx.stroke();

  if (expr === 'sweat') {
    ctx.fillStyle = '#60c7ff';
    ctx.beginPath();
    ctx.arc(exR + r * 0.28, ey - r * 0.35, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth (animated lip sync when talking)
  const mx = eyeOff * 0.7;
  const my = r * 0.44;
  if (typeof talkProg === 'number' && talkProg > 0) {
    const open = 0.08 + Math.sin(talkProg * Math.PI) * 0.15;
    ctx.fillStyle = '#1e1418';
    ctx.beginPath();
    ctx.ellipse(mx, my, r * 0.22, r * open, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(mx - r * 0.13, my - r * open * 0.72, r * 0.26, r * 0.05);
    return;
  }

  ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = lw * 1.1;
  if (expr === 'shock' || expr === 'scared') {
    ctx.beginPath(); ctx.ellipse(mx, my, r * 0.14, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
  } else if (expr === 'angry') {
    ctx.beginPath(); ctx.arc(mx, my + r * 0.14, r * 0.22, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  } else if (expr === 'flat' || expr === 'deadpan') {
    ctx.beginPath(); ctx.moveTo(mx - r * 0.18, my); ctx.lineTo(mx + r * 0.18, my); ctx.stroke();
  } else if (expr === 'smug' || expr === 'smirk') {
    ctx.beginPath(); ctx.moveTo(mx - r * 0.18, my + r * 0.04); ctx.quadraticCurveTo(mx + r * 0.05, my + r * 0.14, mx + r * 0.22, my - r * 0.06); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(mx, my - r * 0.08, r * 0.24, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke();
  }
}

export function drawCharacter2D(ctx, def = {}, state = {}) {
  const {
    screenX = 270,
    floorY = 680,
    scale = 1,
    yaw = 0,
    anim = 'idle',
    face = 'smile',
    talking = false,
    t = 0,
    phase = 0,
  } = state;

  const s = scale * clamp(Number(def.height) || 1, 0.45, 2.5);
  const lw = Math.max(2, 3.2 * s);
  const skin = def.skin || '#f1c27d';
  const shirt = def.shirt || '#2f4a6b';
  const pants = def.pants || '#1e2533';
  const shoeCol = def.shoeColor || '#2563eb';
  const p = t + phase;
  const facing = Math.sin(yaw) >= -0.05 ? 1 : -1;

  // Puppet motion curves
  let bobY = Math.sin(p * 2.2) * 3 * s;
  let lean = 0;
  let stride = 0;
  let armL = [-0.28, 0.2];
  let armR = [0.28, 0.2];
  let crouch = 0;

  if (anim === 'walk') {
    const w = Math.sin(p * 7);
    stride = w * 22 * s;
    bobY = -Math.abs(w) * 7 * s;
    armL = [-w * 0.55 - 0.15, 0.25];
    armR = [w * 0.55 + 0.15, 0.25];
  } else if (anim === 'run') {
    const w = Math.sin(p * 11);
    stride = w * 32 * s;
    bobY = -Math.abs(w) * 12 * s;
    lean = 0.14 * facing;
    armL = [-w * 0.85, 0.4];
    armR = [w * 0.85, 0.4];
  } else if (anim === 'sneak') {
    const w = Math.sin(p * 5);
    stride = w * 14 * s;
    crouch = 12 * s;
    lean = 0.22 * facing;
    armL = [-0.4, 0.6];
    armR = [0.55, 0.5];
  } else if (anim === 'point') {
    armR = [1.35 * facing, -1.25];
  } else if (anim === 'cheer' || anim === 'wave') {
    armL = [-0.9, -1.7 + Math.sin(p * 8) * 0.3];
    armR = [0.9, -1.7 + Math.cos(p * 8) * 0.3];
    bobY = -Math.abs(Math.sin(p * 7)) * 10 * s;
  } else if (anim === 'cower' || anim === 'cry') {
    crouch = 10 * s;
    armL = [-0.3, -1.3];
    armR = [0.3, -1.3];
    bobY = Math.sin(p * 18) * 2 * s;
  } else if (anim === 'shrug') {
    armL = [-0.95, -0.55];
    armR = [0.95, -0.55];
  } else if (anim === 'sit') {
    crouch = 24 * s;
  }

  if (talking) {
    const g = Math.sin(p * 7.5);
    bobY -= Math.abs(g) * 3.5 * s;
    if (anim === 'idle') {
      armL = [-0.45 + g * 0.25, -0.35];
      armR = [0.55 - g * 0.3, -0.55 + g * 0.25];
    }
  }

  // Contact shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(screenX, floorY, 38 * s, 10 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  const hipX = screenX;
  const hipY = floorY - 56 * s + bobY + crouch;
  const shoulderX = hipX + Math.sin(lean) * 68 * s;
  const shoulderY = hipY - 72 * s;
  const headR = 32 * s;
  const headX = shoulderX + Math.sin(lean) * 16 * s;
  const headY = shoulderY - 40 * s;

  // Cape / backpack behind body
  if (def.accessory === 'cape') {
    ctx.beginPath();
    ctx.moveTo(shoulderX - 18 * s, shoulderY);
    ctx.lineTo(shoulderX + 18 * s, shoulderY);
    ctx.lineTo(hipX - facing * 42 * s, floorY - 10 * s);
    ctx.lineTo(hipX + facing * 12 * s, floorY - 10 * s);
    ctx.closePath();
    strokeFill(ctx, def.capeColor || '#b91c1c', lw);
  } else if (def.accessory === 'backpack') {
    ctx.beginPath();
    ctx.roundRect(shoulderX - facing * 34 * s, shoulderY + 6 * s, 26 * s, 46 * s, 8 * s);
    strokeFill(ctx, '#5c4033', lw);
  }

  // Legs + Sneakers
  for (const side of [-1, 1]) {
    const lx = hipX + side * 14 * s;
    const footX = lx + side * stride + (anim === 'sit' ? facing * 22 * s : 0);
    const footY = floorY - 6 * s - Math.max(0, side * stride * 0.18);
    drawLimb(ctx, lx, hipY, footX, footY, 21 * s, pants, lw);
    ctx.beginPath();
    ctx.roundRect(footX - 13 * s, footY - 8 * s, 30 * s, 14 * s, 6 * s);
    strokeFill(ctx, shoeCol, lw);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(footX - 11 * s, footY + 1 * s, 26 * s, 5 * s);
  }

  // Left arm behind torso when facing right
  const lHandX = shoulderX - 24 * s + armL[0] * 48 * s;
  const lHandY = shoulderY + 46 * s + armL[1] * 42 * s;
  drawLimb(ctx, shoulderX - 18 * s, shoulderY + 8 * s, lHandX, lHandY, 17 * s, shirt, lw);
  ctx.beginPath(); ctx.arc(lHandX, lHandY, 9 * s, 0, Math.PI * 2); strokeFill(ctx, skin, lw * 0.9);

  // Torso + Outfit detail
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(lean);
  ctx.beginPath();
  ctx.roundRect(-27 * s, -74 * s, 54 * s, 76 * s, 14 * s);
  strokeFill(ctx, shirt, lw);
  // Subtle left-side cel shading shadow
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.roundRect(-25 * s, -72 * s, 16 * s, 72 * s, 10 * s); ctx.fill();

  const topKind = def.topKind || (def.jacket ? 'suit' : 'hoodie');
  if (def.jacket || topKind === 'suit') {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(-9 * s, -72 * s); ctx.lineTo(9 * s, -72 * s); ctx.lineTo(0, -34 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath(); ctx.moveTo(-3 * s, -68 * s); ctx.lineTo(3 * s, -68 * s); ctx.lineTo(0, -36 * s); ctx.closePath(); ctx.fill();
  } else if (topKind === 'hoodie') {
    ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = lw * 0.8;
    ctx.beginPath(); ctx.moveTo(-7 * s, -70 * s); ctx.lineTo(-7 * s, -46 * s);
    ctx.moveTo(7 * s, -70 * s); ctx.lineTo(7 * s, -46 * s); ctx.stroke();
  } else if (topKind === 'vest') {
    ctx.fillStyle = def.accent || '#f59e0b';
    ctx.fillRect(-25 * s, -70 * s, 16 * s, 68 * s);
    ctx.fillRect(9 * s, -70 * s, 16 * s, 68 * s);
  }
  ctx.restore();

  // Head + Hair + Face
  ctx.save();
  ctx.translate(headX, headY);
  drawHairBack(ctx, def.hairStyle || 'bob', def.hair || '#2b2019', headR, lw);
  // Neck
  ctx.beginPath(); ctx.roundRect(-9 * s, headR * 0.7, 18 * s, 20 * s, 6 * s); strokeFill(ctx, skin, lw * 0.9);
  // Head silhouette
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0, Math.PI * 2);
  strokeFill(ctx, skin, lw);
  // Soft shadow crescent on left cheek
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.beginPath();
  ctx.arc(-headR * 0.25, 0, headR * 0.72, Math.PI * 0.55, Math.PI * 1.45);
  ctx.fill();

  const blink = ((t + (def.skin || '').length) % 2.8) > 2.68;
  drawFace2D(ctx, face, blink, talking, headR, lw, facing);
  drawHairFront(ctx, def.hairStyle || 'bob', def.hair || '#2b2019', headR, lw, facing);

  if (def.accessory === 'glasses' || def.accessory === 'monocle') {
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = lw * 0.9;
    const ey = -headR * 0.04;
    const eyeOff = facing * headR * 0.12;
    ctx.beginPath(); ctx.arc(headR * 0.34 + eyeOff, ey, headR * 0.22, 0, Math.PI * 2); ctx.stroke();
    if (def.accessory === 'glasses') {
      ctx.beginPath(); ctx.arc(-headR * 0.34 + eyeOff, ey, headR * 0.22, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-headR * 0.12 + eyeOff, ey); ctx.lineTo(headR * 0.12 + eyeOff, ey); ctx.stroke();
    }
  }
  ctx.restore();

  // Right arm (foreground hand holds props!)
  const rHandX = shoulderX + 24 * s + armR[0] * 48 * s;
  const rHandY = shoulderY + 44 * s + armR[1] * 42 * s;
  drawLimb(ctx, shoulderX + 18 * s, shoulderY + 8 * s, rHandX, rHandY, 17 * s, shirt, lw);
  ctx.beginPath(); ctx.arc(rHandX, rHandY, 9.5 * s, 0, Math.PI * 2); strokeFill(ctx, skin, lw * 0.9);
  ctx.restore();

  return { handX: rHandX, handY: rHandY, headX, headY, facing, s };
}
