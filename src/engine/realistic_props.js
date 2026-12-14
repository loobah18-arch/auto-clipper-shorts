import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from './util.js';

const stdMat = (color, opts = {}) => new THREE.MeshStandardMaterial({
  color: opts.map ? 0xffffff : new THREE.Color(color),
  map: opts.map || null,
  roughness: opts.roughness ?? 0.5,
  metalness: opts.metalness ?? 0.06,
  emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
  emissiveIntensity: opts.emissiveIntensity ?? 0,
  side: opts.side ?? THREE.FrontSide,
});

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

export function buildRealisticPropsMap() {
  return {
    briefcase: buildRealisticBriefcase(),
    money_stack: buildRealisticMoneyStack(),
    note: buildRealisticNote(),
    evidence_file: buildRealisticEvidenceFile(),
    phone: buildRealisticPhone(),
  };
}
