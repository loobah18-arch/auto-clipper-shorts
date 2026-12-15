import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from './util.js';

const STD_CACHE = new Map();
const stdMat = (color, opts = {}) => {
  const canCache = !opts.map;
  const cacheKey = canCache
    ? `${color}|${opts.roughness ?? 0.5}|${opts.metalness ?? 0.06}|${opts.emissive || ''}|${opts.emissiveIntensity ?? 0}|${opts.side ?? THREE.FrontSide}|${opts.transparent ? 1 : 0}|${opts.opacity ?? 1}`
    : '';
  if (canCache && STD_CACHE.has(cacheKey)) return STD_CACHE.get(cacheKey);
  const m = new THREE.MeshStandardMaterial({
    color: opts.map ? 0xffffff : new THREE.Color(color),
    map: opts.map || null,
    roughness: opts.roughness ?? 0.5,
    metalness: opts.metalness ?? 0.06,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    side: opts.side ?? THREE.FrontSide,
    ...(opts.transparent ? { transparent: true, opacity: opts.opacity ?? 0.55 } : {}),
  });
  if (canCache) STD_CACHE.set(cacheKey, m);
  return m;
};

function leatherGrainTex(base = '#2e1c14', stitch = '#6b4730') {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // Fine pebble grain variation
    for (let i = 0; i < 4200; i++) {
      const x = (i * 73) % w;
      const y = (i * 137 + Math.floor(i / 4)) % h;
      const shade = i % 3 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, 2, 2);
    }
    // Subtle saddle-stitch border
    ctx.strokeStyle = stitch;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.setLineDash([]);
    // Slight edge vignette shading for padded leather look
    const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.72);
    grad.addColorStop(0, 'rgba(255,255,255,0.05)');
    grad.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

function dollarBillFaceTex() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d4e2cb';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2d4a31';
    ctx.lineWidth = 5;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    // Engraved oval portrait frame
    ctx.fillStyle = '#b9ccb0';
    ctx.beginPath(); ctx.ellipse(w / 2, h / 2, 34, 42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#263f29'; ctx.lineWidth = 2; ctx.stroke();
    // Stylized silhouette bust inside oval
    ctx.fillStyle = '#425e45';
    ctx.beginPath(); ctx.arc(w / 2, h / 2 - 12, 11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(w / 2, h / 2 + 18, 19, 14, 0, Math.PI, Math.PI * 2); ctx.fill();
    // Corner denominations & micro serial lines
    ctx.fillStyle = '#1e3521';
    ctx.font = 'bold 16px Georgia, serif';
    ctx.textAlign = 'left'; ctx.fillText('100', 18, 30); ctx.fillText('100', 18, h - 18);
    ctx.textAlign = 'right'; ctx.fillText('100', w - 18, 30); ctx.fillText('100', w - 18, h - 18);
    ctx.fillStyle = '#3b6b42';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'left'; ctx.fillText('LB 48209174 A', 36, 48);
    ctx.textAlign = 'right'; ctx.fillText('SERIES 1971', w - 22, h - 34);
  });
}

function billEdgesTex() {
  return canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#c8d6be';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(38,63,41,0.28)' : 'rgba(255,255,255,0.22)';
      ctx.fillRect(0, y, w, 1);
    }
  });
}

function notePaperTex() {
  return canvasTexture(256, 320, (ctx, w, h) => {
    ctx.fillStyle = '#f8f5ec';
    ctx.fillRect(0, 0, w, h);
    // Subtle paper fiber noise
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = 'rgba(120,105,80,0.04)';
      ctx.fillRect((i * 53) % w, (i * 89) % h, 2, 2);
    }
    // Fold crease across center
    const crease = ctx.createLinearGradient(0, h / 2 - 12, 0, h / 2 + 12);
    crease.addColorStop(0, 'rgba(0,0,0,0)');
    crease.addColorStop(0.5, 'rgba(0,0,0,0.08)');
    crease.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = crease;
    ctx.fillRect(0, h / 2 - 12, w, 24);
    // Ruled notepad lines
    ctx.strokeStyle = 'rgba(96,145,196,0.35)';
    ctx.lineWidth = 1.5;
    for (let y = 52; y < h - 24; y += 22) {
      ctx.beginPath(); ctx.moveTo(22, y); ctx.lineTo(w - 22, y); ctx.stroke();
    }
    // Handwritten-style ink lines
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    const widths = [175, 192, 154, 184, 128];
    widths.forEach((lw, idx) => {
      const ly = 68 + idx * 22;
      ctx.beginPath();
      ctx.moveTo(28, ly);
      for (let sx = 28; sx < 28 + lw; sx += 12) {
        ctx.quadraticCurveTo(sx + 6, ly + ((sx + idx * 5) % 3 === 0 ? -4 : 3), sx + 12, ly);
      }
      ctx.stroke();
    });
    // Small stamped header line
    ctx.fillStyle = '#991b1b';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText('CONFIDENTIAL NOTE', 28, 36);
  });
}

function manilaFolderTex() {
  return canvasTexture(256, 320, (ctx, w, h) => {
    ctx.fillStyle = '#d6b479';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 800; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(92,64,25,0.05)';
      ctx.fillRect((i * 47) % w, (i * 97) % h, 2, 2);
    }
    ctx.strokeStyle = 'rgba(130,30,30,0.82)';
    ctx.lineWidth = 4;
    ctx.save();
    ctx.translate(w / 2, h * 0.42);
    ctx.rotate(-0.14);
    ctx.strokeRect(-78, -24, 156, 48);
    ctx.fillStyle = 'rgba(130,30,30,0.86)';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CASE FILE', 0, 0);
    ctx.restore();
    ctx.fillStyle = '#292524';
    ctx.fillRect(36, 210, 140, 4);
    ctx.fillRect(36, 224, 108, 3);
  });
}

export function buildRealisticBriefcase() {
  const g = new THREE.Group();
  const leather = stdMat('#2e1c14', { map: leatherGrainTex('#2d1b13', '#5c3c28'), roughness: 0.46, metalness: 0.04 });
  const trim = stdMat('#cbd5e1', { roughness: 0.24, metalness: 0.88 });
  const brass = stdMat('#d4af37', { roughness: 0.22, metalness: 0.92 });
  const darkMetal = stdMat('#1f2937', { roughness: 0.35, metalness: 0.72 });

  // Main contoured twin-shell leather body (hanging downward from grip handle origin!)
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.33, 0.115, 4, 0.018), leather);
  body.position.set(0, -0.22, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Brushed aluminum center valance seam frame
  const seam = new THREE.Mesh(new RoundedBoxGeometry(0.468, 0.338, 0.018, 2, 0.005), trim);
  seam.position.set(0, -0.22, 0);
  g.add(seam);

  // Corner bumper guards
  for (const sx of [-0.22, 0.22]) {
    for (const sy of [-0.065, -0.375]) {
      const bumper = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.036, 0.122, 2, 0.008), darkMetal);
      bumper.position.set(sx, sy, 0);
      g.add(bumper);
    }
  }

  // Twin brass combination-dial latches on top edge
  for (const lx of [-0.115, 0.115]) {
    const plate = new THREE.Mesh(new RoundedBoxGeometry(0.052, 0.022, 0.068, 2, 0.005), brass);
    plate.position.set(lx, -0.048, 0.018);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.022, 12), darkMetal);
    dial.rotation.z = Math.PI / 2;
    dial.position.set(lx + 0.012, -0.046, 0.048);
    g.add(plate, dial);
  }

  // Chrome D-ring mounts + arched stitched leather grip handle centered right at origin (y=0)
  for (const px of [-0.072, 0.072]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.034, 10), trim);
    post.position.set(px, -0.038, 0);
    g.add(post);
  }
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.072, -0.032, 0),
    new THREE.Vector3(-0.06, 0.012, 0),
    new THREE.Vector3(0, 0.018, 0),
    new THREE.Vector3(0.06, 0.012, 0),
    new THREE.Vector3(0.072, -0.032, 0),
  ]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.013, 10, false), leather);
  handle.castShadow = true;
  g.add(handle);

  g.userData.holdMode = 'carry';
  return g;
}

export function buildRealisticMoneyStack() {
  const g = new THREE.Group();
  const faceMat = stdMat('#ffffff', { map: dollarBillFaceTex(), roughness: 0.72, metalness: 0.02 });
  const edgeMat = stdMat('#ffffff', { map: billEdgesTex(), roughness: 0.85, metalness: 0.0 });
  const stackGeo = new THREE.BoxGeometry(0.18, 0.048, 0.088);
  const stackMats = [edgeMat, edgeMat, faceMat, faceMat, edgeMat, edgeMat];
  const strapTex = canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f5ecd4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#92400e';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$10,000', w / 2, h / 2);
  });
  const strapMat = stdMat('#ffffff', { map: strapTex, roughness: 0.75 });

  // Three slightly fanned realistic currency bricks so it looks authentic on the floor or table
  const offsets = [[0, 0.024, 0, 0], [0.02, 0.072, 0.01, 0.14], [-0.015, 0.12, -0.008, -0.09]];
  for (const [ox, oy, oz, ry] of offsets) {
    const unit = new THREE.Group();
    const bills = new THREE.Mesh(stackGeo, stackMats);
    bills.castShadow = true;
    bills.receiveShadow = true;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.052, 0.092), strapMat);
    unit.add(bills, strap);
    unit.position.set(ox, oy, oz);
    unit.rotation.y = ry;
    g.add(unit);
  }
  g.userData.holdMode = 'paper';
  return g;
}

export function buildRealisticNote() {
  const g = new THREE.Group();
  const paper = stdMat('#ffffff', { map: notePaperTex(), roughness: 0.86, metalness: 0.0, side: THREE.DoubleSide });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.24, 2, 4), paper);
  // Gentle realistic curl on the paper edge
  const pos = sheet.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setZ(i, Math.sin(y * 10) * 0.006);
  }
  sheet.geometry.computeVertexNormals();
  sheet.position.set(0, 0.11, 0);
  sheet.castShadow = true;
  g.add(sheet);
  g.userData.holdMode = 'paper';
  return g;
}

export function buildRealisticEvidenceFile() {
  const g = new THREE.Group();
  const kraft = stdMat('#ffffff', { map: manilaFolderTex(), roughness: 0.78 });
  const paper = stdMat('#f8fafc', { roughness: 0.88 });
  const clip = stdMat('#cbd5e1', { roughness: 0.25, metalness: 0.9 });

  const backCover = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.31, 0.012, 2, 0.003), kraft);
  backCover.position.set(0, 0.14, 0);
  const tab = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.025, 0.012, 2, 0.003), stdMat('#d6b479', { roughness: 0.78 }));
  tab.position.set(-0.06, 0.30, 0);
  for (let i = 0; i < 3; i++) {
    const pg = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.28, 0.004), paper);
    pg.position.set(0.008 * i, 0.142 + 0.002 * i, 0.007 + 0.003 * i);
    pg.rotation.z = (i - 1) * 0.025;
    g.add(pg);
  }
  const paperclip = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.003, 6, 14), clip);
  paperclip.position.set(0.08, 0.27, 0.014);
  g.add(backCover, tab, paperclip);
  g.userData.holdMode = 'paper';
  return g;
}

export function buildRealisticPhone() {
  const g = new THREE.Group();
  const chassis = stdMat('#111827', { roughness: 0.22, metalness: 0.85 });
  const screenTex = canvasTexture(128, 256, (ctx, w, h) => {
    const gr = ctx.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#0f172a');
    gr.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 28px Arial'; ctx.textAlign = 'center';
    ctx.fillText('21:44', w / 2, 68);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(14, 112, w - 28, 42);
  });
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.082, 0.168, 0.011, 3, 0.004), chassis);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.072, 0.154), stdMat('#ffffff', { map: screenTex, emissive: '#38bdf8', emissiveIntensity: 0.35, roughness: 0.12 }));
  screen.position.z = 0.0062;
  g.add(body, screen);
  g.userData.holdMode = 'paper';
  return g;
}

function ripstopCanvasTex(base = '#4b553b', stitch = '#2c3322') {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i < w; i += 16) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    ctx.strokeStyle = stitch;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(28, 36, w - 56, 28);
  });
}

function ticketTex() {
  return canvasTexture(320, 160, (ctx, w, h) => {
    ctx.fillStyle = '#f8f6f0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillText('BOARDING PASS', 16, 23);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 34, w, 5);
    // Dashed stub perforation
    ctx.strokeStyle = '#94a3b8';
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(228, 42); ctx.lineTo(228, h - 10); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('FLIGHT', 18, 72);
    ctx.fillText('SEAT', 132, 72);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('GATE 14', 18, 102);
    // Barcode lines
    ctx.fillStyle = '#111827';
    for (let bx = 18; bx < 210; bx += 6) {
      ctx.fillRect(bx, 118, bx % 12 === 0 ? 3 : 2, 28);
    }
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText('STUB', 248, 76);
  });
}

function watchDialTex() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 58, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 4; ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(w / 2 + Math.sin(a) * 44, h / 2 - Math.cos(a) * 44);
      ctx.lineTo(w / 2 + Math.sin(a) * 52, h / 2 - Math.cos(a) * 52);
      ctx.stroke();
    }
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2 - 14, h / 2 - 22); ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2 + 24, h / 2 - 10); ctx.stroke();
  });
}

export function buildRealisticParachute() {
  const g = new THREE.Group();
  const canvas = stdMat('#4b553b', { map: ripstopCanvasTex('#4f5c3e', '#2f3724'), roughness: 0.84, metalness: 0.02 });
  const strap = stdMat('#2c2f28', { roughness: 0.78, metalness: 0.04 });
  const metal = stdMat('#cbd5e1', { roughness: 0.24, metalness: 0.88 });
  const orange = stdMat('#d97706', { roughness: 0.45, metalness: 0.06 });

  // Packed ripstop nylon reserve/main parachute pack (never a cone!)
  const pack = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.38, 0.14, 4, 0.032), canvas);
  pack.position.set(0, -0.19, 0);
  pack.castShadow = true;
  pack.receiveShadow = true;
  g.add(pack);

  // Top flap and fold seam
  const flap = new THREE.Mesh(new RoundedBoxGeometry(0.30, 0.12, 0.155, 3, 0.02), canvas);
  flap.position.set(0, -0.05, 0.004);
  g.add(flap);

  // Twin webbing harness straps wrapping vertically
  for (const sx of [-0.095, 0.095]) {
    const s = new THREE.Mesh(new RoundedBoxGeometry(0.042, 0.40, 0.162, 2, 0.006), strap);
    s.position.set(sx, -0.19, 0);
    g.add(s);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.005, 6, 12), metal);
    ring.position.set(sx, -0.04, 0.088);
    g.add(ring);
  }
  // Chest buckle + chrome D-ring ripcord handle
  const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.042, 0.022, 2, 0.004), metal);
  buckle.position.set(0, -0.22, 0.082);
  const ripTab = new THREE.Mesh(new RoundedBoxGeometry(0.072, 0.026, 0.018, 2, 0.005), orange);
  ripTab.position.set(0, -0.11, 0.086);
  const grip = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 8, 16), metal);
  grip.position.set(0, 0.0, 0);
  g.add(buckle, ripTab, grip);
  g.userData.holdMode = 'carry';
  return g;
}

export function buildRealisticTicket() {
  const g = new THREE.Group();
  const paper = stdMat('#ffffff', { map: ticketTex(), roughness: 0.82, metalness: 0.0, side: THREE.DoubleSide });
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.11), paper);
  card.position.set(0, 0.06, 0);
  g.add(card);
  g.userData.holdMode = 'paper';
  return g;
}

export function buildRealisticKey() {
  const g = new THREE.Group();
  const brass = stdMat('#d4af37', { roughness: 0.22, metalness: 0.92 });
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.009, 8, 16), brass);
  bow.position.set(0, 0.095, 0);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.11, 10), brass);
  shaft.position.set(0, 0.02, 0);
  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.008), brass);
  tooth1.position.set(0.016, -0.022, 0);
  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.008), brass);
  tooth2.position.set(0.013, -0.002, 0);
  g.add(bow, shaft, tooth1, tooth2);
  g.userData.holdMode = 'tool';
  return g;
}

export function buildRealisticBadge() {
  const g = new THREE.Group();
  const leather = stdMat('#1f242c', { roughness: 0.58, metalness: 0.06 });
  const gold = stdMat('#d4af37', { roughness: 0.22, metalness: 0.9 });
  const caseMesh = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.18, 0.02, 2, 0.005), leather);
  caseMesh.position.set(0, 0.09, 0);
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.014, 6), gold);
  shield.rotation.x = Math.PI / 2;
  shield.position.set(0, 0.095, 0.012);
  g.add(caseMesh, shield);
  g.userData.holdMode = 'tool';
  return g;
}

export function buildRealisticHandcuffs() {
  const g = new THREE.Group();
  const steel = stdMat('#cbd5e1', { roughness: 0.20, metalness: 0.94 });
  const left = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.009, 8, 18), steel);
  left.position.set(-0.068, 0.05, 0);
  const right = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.009, 8, 18), steel);
  right.position.set(0.068, 0.05, 0);
  const link = new THREE.Mesh(new RoundedBoxGeometry(0.055, 0.014, 0.014, 2, 0.004), steel);
  link.position.set(0, 0.05, 0);
  g.add(left, right, link);
  g.userData.holdMode = 'tool';
  return g;
}

export function buildRealisticFlashlight() {
  const g = new THREE.Group();
  const bodyMat = stdMat('#1f2937', { roughness: 0.34, metalness: 0.82 });
  const bezelMat = stdMat('#94a3b8', { roughness: 0.22, metalness: 0.9 });
  const lensMat = stdMat('#fef9c3', { emissive: '#fef08a', emissiveIntensity: 1.4, roughness: 0.12 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.20, 14), bodyMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.04, 0.04);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.06, 14), bezelMat);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 0.04, 0.15);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.031, 14), lensMat);
  lens.position.set(0, 0.04, 0.181);
  g.add(barrel, head, lens);
  g.userData.holdMode = 'tool';
  return g;
}

export function buildRealisticWalkieTalkie() {
  const g = new THREE.Group();
  const shell = stdMat('#1e293b', { roughness: 0.56, metalness: 0.18 });
  const rubber = stdMat('#0f172a', { roughness: 0.82, metalness: 0.04 });
  const led = stdMat('#22c55e', { emissive: '#22c55e', emissiveIntensity: 1.2, roughness: 0.2 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.16, 0.038, 2, 0.008), shell);
  body.position.set(0, 0.08, 0);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.11, 8), rubber);
  ant.position.set(0.022, 0.21, 0);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), led);
  light.position.set(-0.02, 0.15, 0.019);
  g.add(body, ant, light);
  g.userData.holdMode = 'tool';
  return g;
}

export function buildRealisticMagnifyingGlass() {
  const g = new THREE.Group();
  const wood = stdMat('#5c3d2e', { roughness: 0.58, metalness: 0.04 });
  const brass = stdMat('#d4af37', { roughness: 0.22, metalness: 0.9 });
  const glass = stdMat('#e0f2fe', { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.45 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.14, 10), wood);
  handle.position.set(0, 0.05, 0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.009, 10, 22), brass);
  rim.position.set(0, 0.18, 0);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.058, 20), glass);
  lens.position.set(0, 0.18, 0);
  g.add(handle, rim, lens);
  g.userData.holdMode = 'tool';
  return g;
}

export function buildRealisticDiamond() {
  const g = new THREE.Group();
  const gem = stdMat('#e0f2fe', { emissive: '#7dd3fc', emissiveIntensity: 0.35, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.85 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.068, 0.036, 8), gem);
  top.position.set(0, 0.085, 0);
  const bot = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.072, 8), gem);
  bot.rotation.x = Math.PI;
  bot.position.set(0, 0.032, 0);
  g.add(top, bot);
  g.userData.holdMode = 'tool';
  return g;
}

export function buildRealisticWatch() {
  const g = new THREE.Group();
  const strap = stdMat('#4a2f1d', { roughness: 0.65, metalness: 0.04 });
  const steel = stdMat('#cbd5e1', { roughness: 0.2, metalness: 0.92 });
  const dial = stdMat('#ffffff', { map: watchDialTex(), roughness: 0.25 });
  const band = new THREE.Mesh(new RoundedBoxGeometry(0.028, 0.14, 0.012, 2, 0.003), strap);
  band.position.set(0, 0.07, 0);
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.016, 18), steel);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0.07, 0.006);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.029, 18), dial);
  face.position.set(0, 0.07, 0.015);
  g.add(band, bezel, face);
  g.userData.holdMode = 'tool';
  return g;
}

export function buildRealisticPainting() {
  const g = new THREE.Group();
  const frameMat = stdMat('#b88928', { roughness: 0.28, metalness: 0.78 });
  const canvasTex = canvasTexture(256, 320, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
    sky.addColorStop(0, '#1e293b'); sky.addColorStop(1, '#d97706');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * 0.55);
    ctx.fillStyle = '#0f3f5c'; ctx.fillRect(0, h * 0.55, w, h * 0.45);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.moveTo(118, 172); ctx.lineTo(140, 108); ctx.lineTo(158, 172); ctx.fill();
    ctx.fillStyle = '#3b2416'; ctx.fillRect(92, 170, 86, 16);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 8; ctx.strokeRect(0, 0, w, h);
  });
  const frame = new THREE.Mesh(new RoundedBoxGeometry(0.92, 1.12, 0.08, 2, 0.015), frameMat);
  frame.position.set(0, 0.56, 0);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.96), stdMat('#ffffff', { map: canvasTex, roughness: 0.62 }));
  art.position.set(0, 0.56, 0.044);
  g.add(frame, art);
  return g;
}

function buildSedanBase(bodyHex, trimHex = '#cbd5e1', isPolice = false) {
  const g = new THREE.Group();
  const bodyMat = stdMat(bodyHex, { roughness: 0.28, metalness: 0.55 });
  const whiteMat = stdMat('#f1f5f9', { roughness: 0.26, metalness: 0.35 });
  const glassMat = stdMat('#0f172a', { roughness: 0.08, metalness: 0.72, transparent: true, opacity: 0.88 });
  const tireMat = stdMat('#111827', { roughness: 0.90, metalness: 0.02 });
  const rimMat = stdMat(trimHex, { roughness: 0.22, metalness: 0.92 });
  const headMat = stdMat('#fef9c3', { emissive: '#fef08a', emissiveIntensity: 1.4, roughness: 0.1 });
  const tailMat = stdMat('#dc2626', { emissive: '#ef4444', emissiveIntensity: 1.1, roughness: 0.15 });

  // Lower sculpted chassis + sloped passenger greenhouse
  const chassis = new THREE.Mesh(new RoundedBoxGeometry(3.8, 0.72, 1.72, 3, 0.12), bodyMat);
  chassis.position.set(0, 0.62, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  const cabin = new THREE.Mesh(new RoundedBoxGeometry(2.05, 0.62, 1.48, 3, 0.14), isPolice ? whiteMat : bodyMat);
  cabin.position.set(-0.18, 1.22, 0);
  cabin.castShadow = true;
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.44, 1.38), glassMat);
  windshield.position.set(-0.18, 1.20, 0);
  g.add(chassis, cabin, windshield);

  // Side white police doors + crisp POLICE stripe decal
  if (isPolice) {
    const doorBand = new THREE.Mesh(new RoundedBoxGeometry(1.75, 0.68, 1.76, 2, 0.04), whiteMat);
    doorBand.position.set(-0.12, 0.63, 0);
    g.add(doorBand);
    const barBase = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.08, 1.12, 2, 0.02), rimMat);
    barBase.position.set(-0.10, 1.56, 0);
    const redBar = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.12, 0.48, 2, 0.03), stdMat('#ef4444', { emissive: '#ef4444', emissiveIntensity: 1.8, roughness: 0.15 }));
    redBar.position.set(-0.10, 1.63, -0.28);
    const blueBar = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.12, 0.48, 2, 0.03), stdMat('#3b82f6', { emissive: '#3b82f6', emissiveIntensity: 1.8, roughness: 0.15 }));
    blueBar.position.set(-0.10, 1.63, 0.28);
    g.add(barBase, redBar, blueBar);
    const decalTex = canvasTexture(256, 64, (ctx, w, h) => {
      ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 34px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('POLICE', w / 2, h / 2 + 2);
    });
    for (const side of [-1, 1]) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.30), stdMat('#ffffff', { map: decalTex, roughness: 0.35 }));
      decal.position.set(-0.12, 0.64, side * 0.885);
      decal.rotation.y = side > 0 ? 0 : Math.PI;
      g.add(decal);
    }
  }

  // Headlights, tail lights, front & rear chrome bumpers
  for (const sz of [-0.56, 0.56]) {
    const hl = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.16, 0.34, 2, 0.02), headMat);
    hl.position.set(1.89, 0.68, sz);
    const tl = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.16, 0.38, 2, 0.02), tailMat);
    tl.position.set(-1.89, 0.68, sz);
    g.add(hl, tl);
  }
  const fBump = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.18, 1.68, 2, 0.04), rimMat);
  fBump.position.set(1.90, 0.34, 0);
  const rBump = fBump.clone();
  rBump.position.set(-1.90, 0.34, 0);
  g.add(fBump, rBump);

  // Four rubber tires + alloy rims seated cleanly at y = 0
  for (const wx of [-1.18, 1.18]) {
    for (const wz of [-0.84, 0.84]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18), tireMat);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(wx, 0.34, wz);
      tire.castShadow = true;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.26, 12), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(wx, 0.34, wz);
      g.add(tire, rim);
    }
  }
  return g;
}

export function buildRealisticPoliceCar() {
  return buildSedanBase('#172554', '#cbd5e1', true);
}

export function buildRealisticCar() {
  return buildSedanBase('#334155', '#cbd5e1', false);
}

export function buildRealisticCautionTape() {
  const g = new THREE.Group();
  const metal = stdMat('#475569', { roughness: 0.32, metalness: 0.82 });
  const tapeTex = canvasTexture(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#facc15'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111827';
    for (let x = -40; x < w + 40; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 22, 0); ctx.lineTo(x - 10, h); ctx.lineTo(x - 32, h); ctx.fill();
    }
    ctx.fillStyle = '#facc15'; ctx.fillRect(72, 10, 368, 44);
    ctx.fillStyle = '#111827'; ctx.font = 'bold 30px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('CRIME SCENE • DO NOT CROSS', w / 2, h / 2 + 1);
  });
  const tapeMat = stdMat('#ffffff', { map: tapeTex, roughness: 0.65, side: THREE.DoubleSide });
  for (const sx of [-1.2, 1.2]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.06, 14), metal);
    base.position.set(sx, 0.03, 0);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.08, 12), metal);
    pole.position.set(sx, 0.56, 0);
    pole.castShadow = true;
    g.add(base, pole);
  }
  const tape = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.14), tapeMat);
  tape.position.set(0, 0.94, 0);
  g.add(tape);
  return g;
}

export function buildRealisticVaultDoor() {
  const g = new THREE.Group();
  const steel = stdMat('#64748b', { roughness: 0.28, metalness: 0.88 });
  const darkSteel = stdMat('#1e293b', { roughness: 0.38, metalness: 0.78 });
  const brass = stdMat('#d4af37', { roughness: 0.22, metalness: 0.92 });
  const frame = new THREE.Mesh(new RoundedBoxGeometry(2.8, 3.0, 0.42, 3, 0.08), darkSteel);
  frame.position.set(0, 1.5, -0.05);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.32, 28), steel);
  disc.rotation.x = Math.PI / 2;
  disc.position.set(0, 1.48, 0.16);
  disc.castShadow = true;
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 10, 24), brass);
  wheel.position.set(0, 1.48, 0.38);
  g.add(frame, disc, wheel);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.82, 8), brass);
    spoke.rotation.z = a;
    spoke.position.set(0, 1.48, 0.38);
    g.add(spoke);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 10), steel);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(Math.cos(a) * 1.12, 1.48 + Math.sin(a) * 0.92, 0.12);
    g.add(bolt);
  }
  return g;
}

export function buildRealisticCctv() {
  const g = new THREE.Group();
  const housing = stdMat('#e2e8f0', { roughness: 0.35, metalness: 0.3 });
  const dark = stdMat('#0f172a', { roughness: 0.15, metalness: 0.72 });
  const led = stdMat('#ef4444', { emissive: '#ef4444', emissiveIntensity: 1.5, roughness: 0.2 });
  const mount = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.18, 0.12, 2, 0.02), dark);
  mount.position.set(0, 0.22, -0.18);
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.16, 0.36, 3, 0.03), housing);
  body.position.set(0, 0.22, 0.04);
  body.rotation.x = 0.28;
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 16), dark);
  lens.rotation.x = Math.PI / 2 + 0.28;
  lens.position.set(0, 0.16, 0.22);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), led);
  dot.position.set(0.06, 0.24, 0.21);
  g.add(mount, body, lens, dot);
  return g;
}

export function buildRealisticPropsMap() {
  return {
    briefcase: buildRealisticBriefcase(),
    parachute: buildRealisticParachute(),
    money_stack: buildRealisticMoneyStack(),
    note: buildRealisticNote(),
    ticket: buildRealisticTicket(),
    evidence_file: buildRealisticEvidenceFile(),
    phone: buildRealisticPhone(),
    key: buildRealisticKey(),
    badge: buildRealisticBadge(),
    handcuffs: buildRealisticHandcuffs(),
    flashlight: buildRealisticFlashlight(),
    walkie_talkie: buildRealisticWalkieTalkie(),
    magnifying_glass: buildRealisticMagnifyingGlass(),
    diamond: buildRealisticDiamond(),
    watch: buildRealisticWatch(),
    painting: buildRealisticPainting(),
    police_car: buildRealisticPoliceCar(),
    car: buildRealisticCar(),
    caution_tape: buildRealisticCautionTape(),
    vault_door: buildRealisticVaultDoor(),
    cctv: buildRealisticCctv(),
  };
}
