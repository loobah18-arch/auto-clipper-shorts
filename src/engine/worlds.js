import * as THREE from 'three';
import { box, rbox, prism, signTexture, canvasTexture, masonryTexture } from './util.js';

const PALETTES = {
  sunny:  { wall: ['#e2e8f0', '#cbd5e1', '#f1f5f9', '#dbeafe', '#f8fafc'], roof: ['#334155', '#475569', '#1e293b', '#64748b'] },
  pastel: { wall: ['#f1f5f9', '#e2e8f0', '#dbeafe', '#f8fafc', '#e0e7ff'], roof: ['#475569', '#334155', '#64748b', '#1e293b'] },
  neon:   { wall: ['#2b2d42', '#1d2d44', '#312244', '#264653'], roof: ['#0f172a', '#1e293b', '#334155', '#475569'] },
  autumn: { wall: ['#e7dfd3', '#dcd3c4', '#f1ebe2', '#d4c8b8'], roof: ['#5c4033', '#3f2e26', '#6b4226', '#4a3728'] },
  arctic: { wall: ['#e0f2fe', '#f1f5f9', '#bae6fd', '#dbeafe'], roof: ['#334155', '#1e40af', '#475569', '#64748b'] },
  retro:  { wall: ['#f1ebe0', '#e2e8f0', '#dbeafe', '#ede9fe'], roof: ['#334155', '#1e3a8a', '#475569', '#374151'] },
};

const pbr = (color, opts = {}) => new THREE.MeshStandardMaterial({
  color: opts.map ? 0xffffff : new THREE.Color(color),
  map: opts.map || null,
  roughness: opts.roughness ?? 0.62,
  metalness: opts.metalness ?? 0.06,
  emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
  emissiveIntensity: opts.emissiveIntensity ?? 0,
  transparent: !!opts.transparent,
  opacity: opts.opacity ?? 1,
  side: opts.side ?? THREE.FrontSide,
});

function woodFloorTex(base = '#9c6e46', plank = '#7c5230') {
  const tex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(0, y, w, 32);
      ctx.strokeStyle = plank;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      const jx = ((y * 3) % w);
      ctx.beginPath();
      ctx.moveTo(jx, y);
      ctx.lineTo(jx, y + 32);
      ctx.stroke();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function tileFloorTex(c1 = '#cbd5e1', c2 = '#e2e8f0', rep = 6) {
  const tex = canvasTexture(256, 256, (ctx, w, h) => {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        ctx.fillStyle = (x + y) % 2 ? c1 : c2;
        ctx.fillRect(x * 64, y * 64, 64, 64);
      }
    }
    ctx.strokeStyle = 'rgba(15,23,42,0.12)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rep, rep);
  return tex;
}

function carpetTex(base = '#334155') {
  const tex = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 1, h);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 10);
  return tex;
}

function buildWallClock(x, y, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 24), pbr('#1e293b', { roughness: 0.3, metalness: 0.6 }));
  rim.rotation.x = Math.PI / 2;
  const faceTex = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(64 + Math.sin(a) * 48, 64 - Math.cos(a) * 48);
      ctx.lineTo(64 + Math.sin(a) * 56, 64 - Math.cos(a) * 56);
      ctx.stroke();
    }
    ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64, 28); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(92, 74); ctx.stroke();
  });
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.37, 24), pbr('#ffffff', { map: faceTex, roughness: 0.4 }));
  face.position.z = 0.045;
  g.add(rim, face);
  return g;
}

function buildKeycardScanner(x, y, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.add(rbox(0.24, 0.34, 0.08, '#1e293b', 0, 0, 0, { material: pbr('#1e293b', { roughness: 0.35, metalness: 0.5 }) }));
  const led = box(0.14, 0.04, 0.02, '#22c55e', 0, 0.09, 0.045, {
    material: pbr('#22c55e', { emissive: '#22c55e', emissiveIntensity: 1.6, roughness: 0.2 }),
  });
  const pad = box(0.14, 0.14, 0.02, '#334155', 0, -0.04, 0.045, { material: pbr('#334155', { roughness: 0.25 }) });
  g.add(led, pad);
  return g;
}

function buildGlassWindow(x, y, z, w = 3.2, h = 2.2, nightOutside = false) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  // Dark aluminum frame + center mullion
  const frameMat = pbr('#1e293b', { roughness: 0.35, metalness: 0.6 });
  g.add(box(w + 0.2, 0.12, 0.18, '#1e293b', 0, h / 2, 0, { material: frameMat }));
  g.add(box(w + 0.2, 0.12, 0.18, '#1e293b', 0, -h / 2, 0, { material: frameMat }));
  g.add(box(0.12, h, 0.18, '#1e293b', -w / 2, 0, 0, { material: frameMat }));
  g.add(box(0.12, h, 0.18, '#1e293b', w / 2, 0, 0, { material: frameMat }));
  g.add(box(0.08, h, 0.14, '#1e293b', 0, 0, 0, { material: frameMat }));
  // Lit scenic backdrop behind glass
  const skyTex = canvasTexture(256, 256, (ctx) => {
    const gr = ctx.createLinearGradient(0, 0, 0, 256);
    if (nightOutside) {
      gr.addColorStop(0, '#0f172a');
      gr.addColorStop(0.6, '#1e293b');
      gr.addColorStop(1, '#334155');
    } else {
      gr.addColorStop(0, '#7dd3fc');
      gr.addColorStop(0.65, '#bae6fd');
      gr.addColorStop(1, '#e2e8f0');
    }
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = nightOutside ? '#0b1220' : '#64748b';
    for (let bx = 12; bx < 240; bx += 38) {
      const bh = 45 + ((bx * 7) % 65);
      ctx.fillRect(bx, 256 - bh, 28, bh);
      ctx.fillStyle = nightOutside ? '#fde047' : '#e0f2fe';
      for (let wy = 256 - bh + 10; wy < 244; wy += 16) {
        ctx.fillRect(bx + 6, wy, 5, 7);
        ctx.fillRect(bx + 16, wy, 5, 7);
      }
      ctx.fillStyle = nightOutside ? '#0b1220' : '#64748b';
    }
  });
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.08, h - 0.08),
    pbr('#ffffff', { map: skyTex, roughness: 0.12, metalness: 0.1, emissive: nightOutside ? '#1e293b' : '#bae6fd', emissiveIntensity: 0.45 })
  );
  glass.position.z = -0.02;
  g.add(glass);
  return g;
}

function buildPanelDoor(x, y, z, w = 1.65, h = 2.85, woodCol = '#7c4a2d') {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const frameMat = pbr('#f8fafc', { roughness: 0.45 });
  g.add(box(w + 0.22, h + 0.12, 0.18, '#f8fafc', 0, h / 2, 0, { material: frameMat }));
  g.add(box(w, h, 0.12, woodCol, 0, h / 2, 0.04, { material: pbr(woodCol, { roughness: 0.5 }) }));
  g.add(rbox(0.18, 0.06, 0.12, '#cbd5e1', w * 0.36, h * 0.46, 0.14, { material: pbr('#e2e8f0', { roughness: 0.2, metalness: 0.85 }) }));
  return g;
}

function buildErgonomicChair(x, z, rotY = 0, col = '#1e293b') {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const metal = pbr('#94a3b8', { roughness: 0.25, metalness: 0.8 });
  const pad = pbr(col, { roughness: 0.42, metalness: 0.05 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 10), metal));
  g.children[0].position.y = 0.25;
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12), metal));
  g.children[1].position.y = 0.04;
  g.add(rbox(0.62, 0.11, 0.58, col, 0, 0.52, 0, { material: pad }));
  const back = rbox(0.58, 0.72, 0.1, col, 0, 0.9, -0.25, { material: pad });
  back.rotation.x = -0.1;
  g.add(back);
  return g;
}

function seatLeatherTex() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const gr = ctx.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, '#102d5c');
    gr.addColorStop(0.5, '#1d4d8f');
    gr.addColorStop(1, '#102d5c');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, w, h);
    // Fine leather pebble grain
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect((i * 67) % w, (i * 113 + Math.floor(i / 5)) % h, 2, 2);
    }
    // Vertical quilted channel ribs & stitched seams
    for (const sx of [52, 102, 154, 204]) {
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(sx - 2, 0, 4, h);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(sx + 2, 0, 2, h);
      ctx.strokeStyle = 'rgba(180,210,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();
    }
    ctx.setLineDash([]);
    // Horizontal lumbar seam
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.fillRect(0, h * 0.62, w, 4);
  });
}

function linenWeaveTex() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 1;
    for (let i = 0; i < w; i += 6) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(30,64,175,0.22)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, h - 10, w - 8, 2);
  });
}

function ifeScreenTex() {
  return canvasTexture(256, 160, (ctx, w, h) => {
    const gr = ctx.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#071b45');
    gr.addColorStop(1, '#103c85');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    // Curved flight path arc
    ctx.strokeStyle = 'rgba(56,189,248,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(24, 124); ctx.quadraticCurveTo(w / 2, 52, w - 24, 118); ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(24, 124, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w - 24, 118, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Welcome', w / 2, 58);
    ctx.fillStyle = 'rgba(224,242,254,0.75)';
    ctx.font = '13px Arial, sans-serif';
    ctx.fillText('FLIGHT 305  •  FIRST CLASS', w / 2, 142);
  });
}

function cabinPanelTex() {
  const tex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#eaf0f7';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(100,116,139,0.22)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let x = 0; x < w; x += 64) ctx.fillRect(x + 4, 0, 8, h);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

function foliageClusterTex() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const leaves = [
      [64, 64, 44, '#1b4332'], [44, 54, 30, '#2d6a4f'], [82, 58, 32, '#2d6a4f'],
      [58, 38, 28, '#40916c'], [76, 40, 22, '#52b788'], [40, 78, 26, '#1f4e37'],
      [86, 80, 24, '#2d6a4f'], [64, 88, 24, '#1b4332'],
    ];
    for (const [cx, cy, r, col] of leaves) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
  });
}

let _sharedSeatAssets = null;
function getSeatAssets() {
  if (_sharedSeatAssets) return _sharedSeatAssets;
  const leatherMap = seatLeatherTex();
  const linenMap = linenWeaveTex();
  const ifeMap = ifeScreenTex();
  const shape = new THREE.Shape();
  shape.moveTo(-0.30, 0.42);
  shape.lineTo(0.32, 0.42);
  shape.quadraticCurveTo(0.40, 0.44, 0.39, 0.56);
  shape.quadraticCurveTo(0.38, 0.62, 0.24, 0.62);
  shape.lineTo(-0.18, 0.62);
  shape.lineTo(-0.30, 1.38);
  shape.quadraticCurveTo(-0.32, 1.46, -0.39, 1.44);
  shape.lineTo(-0.46, 1.36);
  shape.lineTo(-0.36, 0.48);
  shape.closePath();
  const coreGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 4 });
  coreGeo.center();
  _sharedSeatAssets = {
    coreGeo,
    leather: pbr('#ffffff', { map: leatherMap, roughness: 0.40, metalness: 0.08 }),
    leatherDark: pbr('#0f274d', { roughness: 0.38, metalness: 0.1 }),
    shell: pbr('#e2e8f0', { roughness: 0.36, metalness: 0.12 }),
    metal: pbr('#cbd5e1', { roughness: 0.22, metalness: 0.88 }),
    cloth: pbr('#ffffff', { map: linenMap, roughness: 0.88, metalness: 0 }),
    bezel: pbr('#0f172a', { roughness: 0.18, metalness: 0.45 }),
    tray: pbr('#dde5ef', { roughness: 0.45, metalness: 0.05 }),
    screen: pbr('#ffffff', { map: ifeMap, emissive: '#38bdf8', emissiveIntensity: 0.28, roughness: 0.12 }),
  };
  return _sharedSeatAssets;
}

// Detailed quilted-leather reclining first-class airline seat with tray table, IFE display & tubular frame
function buildAirlineSeat() {
  const g = new THREE.Group();
  const a = getSeatAssets();

  // Tubular aluminum floor-mounted legs + crossbeam
  for (const lx of [-0.30, 0.30]) {
    const legF = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.44, 10), a.metal);
    legF.position.set(lx, 0.22, 0.20);
    legF.rotation.x = 0.08;
    const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.44, 10), a.metal);
    legB.position.set(lx, 0.22, -0.22);
    legB.rotation.x = -0.14;
    const foot = rbox(0.06, 0.03, 0.56, '#475569', lx, 0.015, -0.02, { material: a.bezel });
    g.add(legF, legB, foot);
  }
  g.add(rbox(0.68, 0.05, 0.08, '#94a3b8', 0, 0.32, 0.02, { material: a.metal }));

  // Sculpted contoured quilted leather cushion core
  const cushion = new THREE.Mesh(a.coreGeo, a.leather);
  cushion.rotation.y = Math.PI / 2;
  cushion.position.set(0, 0.90, 0);
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  g.add(cushion);

  // Side shoulder bolsters for authentic ergonomic aviation seat silhouette
  for (const sx of [-0.36, 0.36]) {
    const bolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.62, 6, 12), a.leatherDark);
    bolster.position.set(sx, 1.02, -0.20);
    bolster.rotation.x = -0.15;
    bolster.castShadow = true;
    g.add(bolster);
    // Molded plastic outer armrest frame + soft dark leather pad + recline button
    const armBody = rbox(0.075, 0.26, 0.54, '#e2e8f0', sx * 1.18, 0.64, 0.02, { material: a.shell });
    const armPad = rbox(0.105, 0.055, 0.52, '#0f274d', sx * 1.18, 0.78, 0.03, { material: a.leatherDark });
    const btn = rbox(0.04, 0.02, 0.05, '#cbd5e1', sx * 1.18, 0.81, 0.21, { material: a.metal });
    g.add(armBody, armPad, btn);
  }

  // Winged padded headrest pillow + crisp woven white linen antimacassar
  const pillow = rbox(0.56, 0.24, 0.14, '#0f274d', 0, 1.48, -0.27, { material: a.leatherDark });
  pillow.rotation.x = -0.16;
  const headCloth = rbox(0.58, 0.27, 0.165, '#f8fafc', 0, 1.49, -0.265, { material: a.cloth });
  headCloth.rotation.x = -0.16;
  g.add(pillow, headCloth);

  // Rear molded backrest shell + glossy Welcome IFE touchscreen + folded tray table + latch
  const rearShell = rbox(0.70, 0.82, 0.07, '#e2e8f0', 0, 1.02, -0.35, { material: a.shell });
  rearShell.rotation.x = -0.15;
  const screenFrame = rbox(0.48, 0.31, 0.035, '#0f172a', 0, 1.18, -0.388, { material: a.bezel });
  screenFrame.rotation.x = -0.15;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.26), a.screen);
  screen.position.set(0, 1.18, -0.408);
  screen.rotation.y = Math.PI;
  screen.rotation.x = 0.15;
  const tray = rbox(0.52, 0.27, 0.028, '#dde5ef', 0, 0.80, -0.39, { material: a.tray });
  tray.rotation.x = -0.15;
  const latch = rbox(0.11, 0.028, 0.024, '#334155', 0, 0.94, -0.402, { material: a.bezel });
  g.add(rearShell, screenFrame, screen, tray, latch);

  return g;
}

function houseMesh(w, h, d, bodyCol, roofCol, detail = true) {
  const g = new THREE.Group();
  const wallMat = pbr(bodyCol, { map: masonryTexture(bodyCol), roughness: 0.78 });
  g.add(box(w, h, d, bodyCol, 0, h / 2, 0, { material: wallMat }));
  const rf = prism(w * 1.12, h * 0.42, d * 1.12, roofCol);
  rf.material = pbr(roofCol, { roughness: 0.7 });
  rf.position.y = h;
  rf.castShadow = true;
  g.add(rf);
  if (detail) {
    g.add(buildPanelDoor(0, 0, d / 2 + 0.02, w * 0.22, h * 0.44, '#5c3d2e'));
    for (const sx of [-1, 1]) {
      g.add(buildGlassWindow(sx * w * 0.28, h * 0.64, d / 2 + 0.04, w * 0.24, h * 0.26, false));
    }
  }
  return g;
}

export function buildWorldZones({ rng, theme, envOpts, cars, trees, flags }) {
  void cars; void flags;
  const pal = PALETTES[envOpts.palette] || PALETTES[theme === 'dusk' ? 'autumn' : 'sunny'];
  const scalableBuildings = [];
  const zones = {};

  const makeZone = (name) => {
    const g = new THREE.Group();
    g.visible = false;
    zones[name] = g;
    return g;
  };

  const lampGlowMat = pbr('#fff7d6', { emissive: '#fde68a', emissiveIntensity: 1.5, roughness: 0.2 });
  const winBlue = pbr('#7dd3fc', { emissive: '#0284c7', emissiveIntensity: 0.45, roughness: 0.15 });
  const winGold = pbr('#fde68a', { emissive: '#f59e0b', emissiveIntensity: 0.45, roughness: 0.15 });

  const addLamp = (zone, x, z, dir = 1) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const poleMat = pbr('#334155', { roughness: 0.3, metalness: 0.7 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.2, 8), poleMat);
    pole.position.y = 2.1;
    pole.castShadow = true;
    g.add(pole, box(0.75, 0.08, 0.08, '#334155', dir * 0.34, 4.15, 0, { material: poleMat }));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), lampGlowMat);
    bulb.position.set(dir * 0.68, 3.98, 0);
    g.add(bulb);
    zone.add(g);
  };

  const foliageTex = foliageClusterTex();
  const foliageMat = new THREE.MeshStandardMaterial({ map: foliageTex, alphaTest: 0.35, roughness: 0.88, side: THREE.DoubleSide });
  const barkMat = pbr('#5c3d2e', { roughness: 0.92 });
  const addTree = (zone, x, z, s = 1) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 2.7, 9), barkMat);
    trunk.position.y = 1.35;
    trunk.castShadow = true;
    g.add(trunk);
    // Angled primary branches + layered cross-plane organic foliage tufts (zero plastic sphere balls!)
    const cards = [
      [0, 3.3, 0, 2.8, 0], [0, 3.3, 0, 2.8, Math.PI / 2],
      [0, 3.5, 0, 2.6, Math.PI / 4], [0, 3.5, 0, 2.6, -Math.PI / 4],
      [-0.7, 2.7, 0.3, 2.0, 0.3], [0.75, 2.8, -0.25, 2.0, -0.6],
      [0.2, 4.1, 0.1, 2.1, 1.1],
    ];
    for (const [cx, cy, cz, sz, ry] of cards) {
      const tuft = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), foliageMat);
      tuft.position.set(cx, cy, cz);
      tuft.rotation.y = ry;
      tuft.rotation.x = (cx * 0.12);
      g.add(tuft);
    }
    g.scale.setScalar(s);
    zone.add(g);
    if (Array.isArray(trees)) trees.push(g);
  };

  // --- Architectural PBR Indoor Shell Helper ---
  const addArchRoom = (zone, { floorTex, wallCol = '#e2e8f0', ceilCol = '#f8fafc', w = 14, h = 6.2, d = 14, zc = -1.5 }) => {
    const floorMat = pbr('#ffffff', { map: floorTex, roughness: 0.55 });
    const wallMat = pbr(wallCol, { roughness: 0.72 });
    const ceilMat = pbr(ceilCol, { roughness: 0.8 });
    const trimMat = pbr('#ffffff', { roughness: 0.4 });
    const dFull = d + 3.0;
    const zMid = zc + 1.5;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, dFull), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.03, zMid);
    floor.receiveShadow = true;
    zone.add(floor);
    zone.add(box(w, h, 0.35, wallCol, 0, h / 2, zc - d / 2, { material: wallMat }));
    zone.add(box(w, h, 0.35, wallCol, 0, h / 2, zc + d / 2 + 3.0, { material: wallMat }));
    zone.add(box(0.35, h, dFull, wallCol, -w / 2, h / 2, zMid, { material: wallMat }));
    zone.add(box(0.35, h, dFull, wallCol, w / 2, h / 2, zMid, { material: wallMat }));
    zone.add(box(w, 0.35, dFull, ceilCol, 0, h, zMid, { material: ceilMat }));
    // Baseboards & recessed ceiling light panels
    zone.add(box(w, 0.22, 0.08, '#ffffff', 0, 0.14, zc - d / 2 + 0.19, { material: trimMat }));
    zone.add(box(0.08, 0.22, dFull, '#ffffff', -w / 2 + 0.19, 0.14, zMid, { material: trimMat }));
    zone.add(box(0.08, 0.22, dFull, '#ffffff', w / 2 - 0.19, 0.14, zMid, { material: trimMat }));
    for (const cz of [zc - d * 0.22, zc + d * 0.18]) {
      zone.add(box(2.6, 0.08, 0.8, '#ffffff', 0, h - 0.18, cz, { material: lampGlowMat, cast: false }));
    }
  };

  // --- 1. SUBURB ---
  const suburb = makeZone('suburb');
  suburb.add(box(120, 0.04, 10, '#cbd5e1', 0, 0.02, 2.5, { material: pbr('#cbd5e1', { roughness: 0.85 }) }));
  suburb.add(box(120, 0.04, 7.5, '#334155', 0, 0.02, -8.5, { material: pbr('#334155', { roughness: 0.85 }) }));
  for (let x = -48; x <= 48; x += 7) suburb.add(box(3.8, 0.03, 0.28, '#f8fafc', x, 0.045, -8.5, { cast: false }));
  [
    [-12.5, -15.5, 7.5, 5.2, 6.5, 0.06], [-3.5, -16.5, 8.2, 6.2, 7.2, -0.05],
    [6.5, -15.8, 7.4, 5.5, 6.8, 0.04], [16.0, -14.8, 8.0, 5.8, 7.0, -0.12],
  ].forEach(([x, z, w, h, d, r], i) => {
    const hm = houseMesh(w, h, d, pal.wall[(i + Math.floor(rng() * 5)) % pal.wall.length], pal.roof[i % pal.roof.length], true);
    hm.position.set(x, 0, z);
    hm.rotation.y = r;
    suburb.add(hm);
    scalableBuildings.push(hm);
  });
  addLamp(suburb, -4.4, -3.5, 1);
  addLamp(suburb, 4.4, -3.5, -1);
  addTree(suburb, -9.0, -5.0, 0.95);
  addTree(suburb, 9.2, -5.2, 1.0);

  // --- 2. CITY ---
  const city = makeZone('city');
  city.add(box(120, 0.06, 28, '#3f4756', 0, 0.03, -2, { material: pbr('#3f4756', { roughness: 0.85 }) }));
  city.add(box(120, 0.08, 10, '#1e293b', 0, 0.04, -10, { material: pbr('#1e293b', { roughness: 0.88 }) }));
  const cityFacadeTex = (baseHex, accentHex, seedIdx) => canvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, w, h);
    // Vertical architectural curtain-wall mullions
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let x = 0; x < w; x += 32) ctx.fillRect(x, 0, 3, h);
    // Office window grid with realistic mix of lit warm, cool sky-reflected, and dark panes
    const cols = 4, rows = 14;
    const padX = 12, padY = 8;
    const cw = (w - padX * (cols + 1)) / cols;
    const ch = (h - 70 - padY * (rows + 1)) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = (r * 37 + c * 17 + seedIdx * 29) % 11;
        ctx.fillStyle = hash < 3 ? '#fde68a' : (hash < 6 ? '#38bdf8' : accentHex);
        ctx.globalAlpha = hash < 3 ? 0.85 : (hash < 6 ? 0.48 : 0.72);
        ctx.fillRect(padX + c * (cw + padX), padY + r * (ch + padY), cw, ch);
      }
    }
    ctx.globalAlpha = 1;
    // Recessed dark storefront lobby band
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, h - 54, w, 54);
    ctx.fillStyle = '#fde68a';
    ctx.globalAlpha = 0.55;
    ctx.fillRect(24, h - 42, w - 48, 32);
    ctx.globalAlpha = 1;
  });
  [[-16, -21, 8, 18, 8], [-6.5, -22, 7.5, 24, 7.5], [3.5, -21.5, 8.5, 20, 8], [13.5, -20.5, 8, 16, 7.5]].forEach(([x, z, w, h, d], i) => {
    const t = new THREE.Group();
    t.position.set(x, 0, z);
    const bodyCol = ['#334155', '#1e293b', '#475569', '#2b3445'][i % 4];
    const sideMat = pbr(bodyCol, { roughness: 0.55, metalness: 0.3 });
    const frontMat = pbr('#ffffff', { map: cityFacadeTex(bodyCol, '#1e293b', i + 1), roughness: 0.35, metalness: 0.45 });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat]);
    tower.position.y = h / 2;
    tower.castShadow = true;
    tower.receiveShadow = true;
    const parapet = box(w + 0.35, 0.55, d + 0.35, '#1e293b', 0, h + 0.25, 0, { material: pbr('#1e293b', { roughness: 0.65 }) });
    t.add(tower, parapet);
    city.add(t);
    scalableBuildings.push(t);
  });
  addLamp(city, -5.4, -4.4, 1);
  addLamp(city, 5.4, -4.4, -1);

  // --- 3. PARK ---
  const park = makeZone('park');
  const pond = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, 0.08, 28), pbr('#0ea5e9', { roughness: 0.1, metalness: 0.2 }));
  pond.position.set(-4.5, 0.04, -5.5);
  park.add(pond, box(20, 0.04, 2.4, '#cbd5e1', 0, 0.02, 0.2, { material: pbr('#cbd5e1', { roughness: 0.8 }) }));
  addLamp(park, -2.5, -1.6, 1);
  addLamp(park, 3.6, -1.8, -1);
  for (const [tx, tz, ts] of [[-9.5, -7.5, 1.1], [-1.5, -11.5, 1.2], [9.5, -6.5, 1.05], [-8.5, 2.0, 0.95], [8.5, 2.2, 1.0]]) {
    addTree(park, tx, tz, ts);
  }

  // --- 4. SCHOOL ---
  const school = makeZone('school');
  addArchRoom(school, { floorTex: tileFloorTex('#cbd5e1', '#e2e8f0', 8), wallCol: '#f1f5f9', ceilCol: '#f8fafc', w: 12, h: 6.2, d: 24, zc: -4 });
  for (let lz = -13; lz <= 3; lz += 1.6) {
    school.add(rbox(0.75, 2.4, 1.35, '#1d4ed8', -5.2, 1.2, lz, { material: pbr('#1d4ed8', { roughness: 0.35, metalness: 0.35 }) }));
    school.add(rbox(0.75, 2.4, 1.35, '#1d4ed8', 5.2, 1.2, lz, { material: pbr('#1d4ed8', { roughness: 0.35, metalness: 0.35 }) }));
  }
  school.add(buildPanelDoor(0, 0, -15.7, 1.8, 2.8, '#7c4a2d'), buildWallClock(2.5, 3.6, -15.65));

  // --- 5. DINER ---
  const diner = makeZone('diner');
  addArchRoom(diner, { floorTex: tileFloorTex('#1e293b', '#f8fafc', 6), wallCol: '#f8fafc', ceilCol: '#e2e8f0', w: 14, h: 6.0, d: 14, zc: -1.5 });
  diner.add(buildGlassWindow(-2.2, 3.2, -8.25, 4.2, 2.4, true), buildWallClock(2.8, 3.7, -8.25));
  diner.add(rbox(6.5, 1.1, 1.0, '#991b1b', 0, 0.55, -5.2, { material: pbr('#991b1b', { roughness: 0.4 }) }));
  diner.add(box(6.8, 0.12, 1.2, '#f8fafc', 0, 1.15, -5.2, { material: pbr('#f8fafc', { roughness: 0.2 }) }));
  for (const sx of [-4.5, 4.5]) {
    diner.add(rbox(1.8, 0.65, 2.2, '#991b1b', sx, 0.34, -2.0, { material: pbr('#991b1b', { roughness: 0.45 }) }));
    diner.add(box(1.4, 0.1, 1.2, '#e2e8f0', sx, 0.78, -2.0, { material: pbr('#e2e8f0', { roughness: 0.25 }) }));
  }

  // --- 6. FLOATING ---
  const floating = makeZone('floating');
  for (const [ix, iy, iz, iw, id] of [[0, -0.2, 0, 9.5, 9.5], [-8.5, 1.2, -7.5, 6.5, 6.5]]) {
    const isl = new THREE.Group();
    isl.position.set(ix, iy, iz);
    isl.add(box(iw, 0.45, id, '#4d7c0f', 0, 0, 0, { material: pbr('#4d7c0f', { roughness: 0.85 }) }));
    isl.add(box(iw * 0.9, 1.6, id * 0.9, '#5c4033', 0, -1.0, 0, { material: pbr('#5c4033', { roughness: 0.9 }) }));
    floating.add(isl);
    scalableBuildings.push(isl);
  }

  // --- 7. MODERN INDOOR ROOM (wood floor, floor-to-ceiling window, wall clock, RFID scanner, oak table) ---
  const room = makeZone('room');
  addArchRoom(room, { floorTex: woodFloorTex('#9c6e46', '#7c5230'), wallCol: '#f1f5f9', ceilCol: '#f8fafc', w: 13.6, h: 6.0, d: 13, zc: -1.0 });
  room.add(buildGlassWindow(1.8, 3.1, -7.25, 4.4, 2.5, true));
  room.add(buildWallClock(-2.6, 3.8, -7.25));
  room.add(buildPanelDoor(-4.5, 0, -7.25, 1.6, 2.85, '#6b4226'));
  room.add(buildKeycardScanner(-3.3, 2.0, -7.22));
  room.add(rbox(2.8, 0.12, 1.4, '#8b5e3c', 3.4, 0.95, -4.4, { material: pbr('#8b5e3c', { roughness: 0.42 }) }));
  room.add(buildErgonomicChair(3.4, -3.5, Math.PI, '#1e293b'));
  room.add(rbox(1.15, 0.72, 0.08, '#0f172a', 3.4, 1.45, -4.6, { material: pbr('#0f172a', { roughness: 0.2, metalness: 0.4 }) }));
  room.add(box(1.02, 0.58, 0.04, '#38bdf8', 3.4, 1.45, -4.55, { material: winBlue }));

  // --- 8. ALLEY ---
  const alley = makeZone('alley');
  alley.add(box(12, 0.05, 18, '#334155', 0, 0.025, -2, { material: pbr('#334155', { roughness: 0.8 }) }));
  alley.add(box(1.4, 8.5, 18, '#475569', -5.4, 4.25, -2, { material: pbr('#475569', { map: masonryTexture('#475569'), roughness: 0.85 }) }));
  alley.add(box(1.4, 8.5, 18, '#334155', 5.4, 4.25, -2, { material: pbr('#334155', { map: masonryTexture('#334155'), roughness: 0.85 }) }));
  alley.add(box(12, 8.5, 1.4, '#1e293b', 0, 4.25, -10.5, { material: pbr('#1e293b', { roughness: 0.85 }) }));
  addLamp(alley, -3.8, -4.0, 1);

  // --- 9. BANK VAULT ---
  const vault = makeZone('vault');
  addArchRoom(vault, { floorTex: tileFloorTex('#334155', '#475569', 6), wallCol: '#1e293b', ceilCol: '#0f172a', w: 14, h: 6.4, d: 14, zc: -1.5 });
  const vDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.55, 28), pbr('#94a3b8', { roughness: 0.28, metalness: 0.88 }));
  vDisc.rotation.x = Math.PI / 2;
  vDisc.position.set(0, 2.5, -8.1);
  const vWheel = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.09, 10, 24), pbr('#fbbf24', { roughness: 0.2, metalness: 0.9 }));
  vWheel.position.set(0, 2.5, -7.75);
  vault.add(vDisc, vWheel, buildKeycardScanner(-2.5, 2.0, -8.25));

  // --- 10. POLICE PRECINCT / MODERN OFFICE ---
  const precinct = makeZone('precinct');
  addArchRoom(precinct, { floorTex: woodFloorTex('#a88462', '#876444'), wallCol: '#f1f5f9', ceilCol: '#f8fafc', w: 14, h: 6.2, d: 15, zc: -2 });
  precinct.add(buildGlassWindow(-2.8, 3.2, -9.25, 3.6, 2.4, false));
  precinct.add(buildWallClock(0.4, 4.0, -9.25));
  precinct.add(buildPanelDoor(3.6, 0, -9.25, 1.65, 2.85, '#6b4226'));
  precinct.add(buildKeycardScanner(2.3, 2.0, -9.22));
  for (const bx of [-4.0, 4.0]) {
    precinct.add(rbox(2.5, 0.12, 1.3, '#8b5e3c', bx, 0.92, -5.2, { material: pbr('#8b5e3c', { roughness: 0.42 }) }));
    precinct.add(buildErgonomicChair(bx, -4.3, Math.PI, '#1e293b'));
    precinct.add(rbox(1.15, 0.72, 0.08, '#0f172a', bx, 1.42, -5.5, { material: pbr('#0f172a', { roughness: 0.2, metalness: 0.4 }) }));
    precinct.add(box(1.02, 0.58, 0.04, '#38bdf8', bx, 1.42, -5.45, { material: winBlue }));
  }

  // --- 11. PRISON ---
  const prison = makeZone('prison');
  addArchRoom(prison, { floorTex: tileFloorTex('#475569', '#64748b', 6), wallCol: '#64748b', ceilCol: '#334155', w: 13, h: 6.2, d: 13, zc: -1.5 });
  const barMat = pbr('#1e293b', { roughness: 0.3, metalness: 0.85 });
  for (let bx = -5.4; bx <= 5.4; bx += 0.9) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6.0, 10), barMat);
    bar.position.set(bx, 3.0, -7.2);
    prison.add(bar);
  }
  prison.add(box(12, 0.2, 0.2, '#1e293b', 0, 4.0, -7.2, { material: barMat }));

  // --- 12. MUSEUM ---
  const museum = makeZone('museum');
  addArchRoom(museum, { floorTex: tileFloorTex('#d6d3cb', '#e7e4dc', 7), wallCol: '#f1ede4', ceilCol: '#e7e4dc', w: 15, h: 6.4, d: 15, zc: -1.5 });
  const paintCanvas = (variant) => canvasTexture(256, 320, (ctx, w, h) => {
    if (variant === 0) {
      // Classic stormy seascape
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.58);
      sky.addColorStop(0, '#1e293b'); sky.addColorStop(1, '#64748b');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * 0.58);
      const sea = ctx.createLinearGradient(0, h * 0.58, 0, h);
      sea.addColorStop(0, '#0f3f5c'); sea.addColorStop(1, '#0c1e2e');
      ctx.fillStyle = sea; ctx.fillRect(0, h * 0.58, w, h * 0.42);
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.moveTo(118, 178); ctx.lineTo(138, 108); ctx.lineTo(156, 178); ctx.fill();
      ctx.fillStyle = '#3b2416'; ctx.fillRect(92, 176, 86, 18);
    } else if (variant === 1) {
      // Classical dark portrait study
      const bg = ctx.createRadialGradient(w / 2, h * 0.4, 24, w / 2, h / 2, h * 0.65);
      bg.addColorStop(0, '#5a4632'); bg.addColorStop(1, '#1b140e');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#292524';
      ctx.beginPath(); ctx.ellipse(w / 2, h * 0.85, 74, 88, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d6b08c';
      ctx.beginPath(); ctx.ellipse(w / 2, h * 0.42, 34, 46, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e7e5e4';
      ctx.fillRect(w / 2 - 22, h * 0.58, 44, 14);
    } else {
      // Golden valley landscape
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
      sky.addColorStop(0, '#475569'); sky.addColorStop(1, '#d97706');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * 0.55);
      ctx.fillStyle = '#3f4f2f';
      ctx.beginPath(); ctx.moveTo(0, h * 0.6); ctx.quadraticCurveTo(w * 0.35, h * 0.44, w, h * 0.62); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
      ctx.fillStyle = '#1f2b18';
      ctx.beginPath(); ctx.moveTo(0, h * 0.78); ctx.quadraticCurveTo(w * 0.65, h * 0.62, w, h * 0.8); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 10; ctx.strokeRect(0, 0, w, h);
  });
  const goldFrameMat = pbr('#b88928', { roughness: 0.28, metalness: 0.78 });
  [[-4.2, 0], [0, 1], [4.2, 2]].forEach(([fx, idx]) => {
    museum.add(rbox(2.26, 2.7, 0.14, '#b88928', fx, 3.15, -8.76, { material: goldFrameMat }));
    museum.add(box(1.88, 2.32, 0.08, '#ffffff', fx, 3.15, -8.68, { material: pbr('#ffffff', { map: paintCanvas(idx), roughness: 0.65 }) }));
  });
  // Dark wood museum wainscoting dado rail + velvet stanchions
  museum.add(box(14.8, 1.1, 0.12, '#4a3525', 0, 0.55, -8.78, { material: pbr('#4a3525', { roughness: 0.62 }) }));
  museum.add(buildPanelDoor(5.4, 0, -8.75, 1.65, 2.85, '#334155'));

  // --- 13. MODERN LODGE / FOREST ROOM (replaces old cartoon brown box house!) ---
  const cabin = makeZone('cabin');
  addArchRoom(cabin, { floorTex: woodFloorTex('#8b5e3c', '#5c3d2e'), wallCol: '#e7dfd3', ceilCol: '#d6c8b8', w: 14, h: 6.2, d: 14, zc: -1.5 });
  cabin.add(buildGlassWindow(0, 3.1, -8.25, 5.2, 2.7, true));
  cabin.add(buildWallClock(-4.0, 3.8, -8.25));
  cabin.add(buildPanelDoor(4.2, 0, -8.25, 1.65, 2.85, '#5c3d2e'));
  cabin.add(rbox(2.6, 0.12, 1.4, '#78350f', 0, 0.92, -4.8, { material: pbr('#78350f', { roughness: 0.45 }) }));
  cabin.add(buildErgonomicChair(-0.8, -3.9, Math.PI, '#334155'));
  cabin.add(buildErgonomicChair(0.8, -3.9, Math.PI, '#334155'));

  // --- 14. COURTROOM ---
  const courtroom = makeZone('courtroom');
  addArchRoom(courtroom, { floorTex: woodFloorTex('#7c4a2d', '#5c341d'), wallCol: '#f1ebe0', ceilCol: '#e2e8f0', w: 15, h: 6.4, d: 15, zc: -1.5 });
  const woodMat = pbr('#6b3f24', { roughness: 0.4 });
  courtroom.add(rbox(5.6, 1.8, 2.0, '#6b3f24', 0, 0.9, -7.2, { material: woodMat }));
  courtroom.add(buildPanelDoor(-5.0, 0, -8.75, 1.65, 2.85, '#5c341d'), buildWallClock(4.5, 4.0, -8.75));
  for (const tx of [-3.2, 3.2]) courtroom.add(rbox(2.5, 0.95, 1.3, '#6b3f24', tx, 0.48, -3.5, { material: woodMat }));

  // --- 15. CURVED MODERN AIRPLANE CABIN (@herytstory style!) ---
  const plane = makeZone('plane');
  const aisleFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(9.2, 26),
    pbr('#ffffff', { map: carpetTex('#334155'), roughness: 0.85 })
  );
  aisleFloor.rotation.x = -Math.PI / 2;
  aisleFloor.position.set(0, 0.02, -0.5);
  aisleFloor.receiveShadow = true;
  plane.add(aisleFloor);

  // Curved interior elliptical fuselage shell wrapping floor-to-roof with molded panel seams
  const hullShell = new THREE.Mesh(
    new THREE.CylinderGeometry(4.65, 4.65, 26, 36, 1, true, Math.PI * 0.40, Math.PI * 1.20),
    pbr('#ffffff', { map: cabinPanelTex(), roughness: 0.46, metalness: 0.08, side: THREE.BackSide })
  );
  hullShell.rotation.x = Math.PI / 2;
  hullShell.position.set(0, 1.9, -0.5);
  hullShell.scale.set(1.06, 1, 0.92);
  plane.add(hullShell);
  for (const sx of [-4.68, 4.68]) {
    plane.add(box(0.24, 1.1, 26, '#dce5f0', sx, 0.55, -0.5, { material: pbr('#dce5f0', { roughness: 0.55 }) }));
  }

  // Sleek linear LED cabin light coves along curved ceiling
  const stripMat = pbr('#ffffff', { emissive: '#e0f2fe', emissiveIntensity: 1.8, roughness: 0.1 });
  for (const sx of [-1.25, 1.25]) {
    const cove = box(0.28, 0.06, 24, '#ffffff', sx, 5.45, -0.5, { material: stripMat, cast: false });
    cove.rotation.z = sx < 0 ? 0.25 : -0.25;
    plane.add(cove);
  }

  // Front AND rear cabin bulkheads so turning around never exposes empty sky
  plane.add(box(9.6, 6.4, 0.25, '#dce5f0', 0, 3.2, -10.8, { material: pbr('#dce5f0', { roughness: 0.55 }) }));
  plane.add(buildPanelDoor(0, 0, -10.62, 1.65, 2.95, '#64748b'));
  plane.add(box(9.6, 6.4, 0.25, '#dce5f0', 0, 3.2, 10.6, { material: pbr('#dce5f0', { roughness: 0.55 }) }));
  plane.add(buildPanelDoor(0, 0, 10.42, 1.65, 2.95, '#64748b'));
  const flightSign = signTexture(['FIRST CLASS'], { width: 512, height: 120, font: '54px Arial', bg: '#1e3a8a', fg: '#ffffff' });
  const signPlate = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.54, 0.08), pbr('#ffffff', { map: flightSign, roughness: 0.3 }));
  signPlate.position.set(0, 3.7, -10.6);
  plane.add(signPlate);

  // Angled overhead luggage bins (2A 2B 2C) tucked outside the camera corridor + sculpted reclining seats
  const binMat = pbr('#1d4ed8', { roughness: 0.35, metalness: 0.15 });
  const binLatch = pbr('#cbd5e1', { roughness: 0.25, metalness: 0.85 });
  const seatTag = signTexture(['2A   2B   2C'], { width: 512, height: 110, font: '54px Arial', bg: '#1d4ed8', fg: '#ffffff' });
  const skyPane = canvasTexture(128, 128, (ctx) => {
    const gr = ctx.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#38bdf8');
    gr.addColorStop(0.65, '#bae6fd');
    gr.addColorStop(1, '#f8fafc');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 128, 128);
  });
  const winPaneMat = pbr('#ffffff', { map: skyPane, emissive: '#bae6fd', emissiveIntensity: 0.65, roughness: 0.15 });

  for (const sx of [-1, 1]) {
    // Upper luggage bin module angled cleanly inward along upper cabin wall
    const binBody = rbox(1.5, 0.68, 22, '#f1f5f9', sx * 3.05, 4.55, -0.5, { material: pbr('#f1f5f9', { roughness: 0.4 }) });
    binBody.rotation.z = sx * 0.28;
    const binStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 22), pbr('#ffffff', { map: seatTag, roughness: 0.35 }));
    binStrip.position.set(sx * 2.32, 4.28, -0.5);
    const binLip = rbox(0.14, 0.14, 22, '#1d4ed8', sx * 2.30, 4.5, -0.5, { material: binMat });
    plane.add(binBody, binStrip, binLip);

    for (const sz of [-7.5, -5.0, -2.5, 0.0, 2.5, 5.0, 7.5]) {
      // Sculpted ergonomic twin-seat row with clear wider center aisle
      for (const colOff of [1.74, 2.86]) {
        const seat = buildAirlineSeat();
        seat.position.set(sx * colOff, 0, sz);
        plane.add(seat);
      }
      // Curved oval recessed cabin window
      const bezel = rbox(0.16, 0.92, 0.68, '#f8fafc', sx * 4.52, 2.35, sz, { material: pbr('#f8fafc', { roughness: 0.3 }) });
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.72), winPaneMat);
      pane.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
      pane.position.set(sx * 4.42, 2.35, sz);
      plane.add(bezel, pane, rbox(0.28, 0.08, 0.36, '#cbd5e1', sx * 2.32, 4.2, sz, { material: binLatch }));
    }
  }

  return { zones, scalableBuildings, pal };
}
