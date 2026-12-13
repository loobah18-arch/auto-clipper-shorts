import * as THREE from 'three';
import { box, rbox, prism, signTexture, canvasTexture } from './util.js';

const PALETTES = {
  sunny:  { wall: ['#ffe0a8', '#bfe4bb', '#ffccb3', '#d6c9f0', '#b9e0f0'], roof: ['#b9503a', '#3a6280', '#7f4530', '#6d5280'] },
  pastel: { wall: ['#ffd2dd', '#cdeac0', '#bde0fe', '#fff1c9', '#e2d4f0'], roof: ['#ef7aa5', '#4ea8de', '#f4a261', '#8b7bd4'] },
  neon:   { wall: ['#2b2d42', '#1d2d44', '#312244', '#264653'], roof: ['#ff006e', '#00bbf9', '#9b5de5', '#00f5d4'] },
  autumn: { wall: ['#f4d58d', '#e8b489', '#d9a066', '#f2e8cf'], roof: ['#9b2226', '#bb3e03', '#ca6702', '#6b4226'] },
  arctic: { wall: ['#e0f2fe', '#f1f5f9', '#bae6fd', '#dbeafe'], roof: ['#0284c7', '#38bdf8', '#1e40af', '#64748b'] },
  retro:  { wall: ['#fde68a', '#fca5a5', '#a7f3d0', '#fed7aa'], roof: ['#dc2626', '#0d9488', '#d97706', '#2563eb'] },
};

function houseMesh(w, h, d, bodyCol, roofCol, detail = true) {
  const g = new THREE.Group();
  g.add(box(w, h, d, bodyCol, 0, h / 2, 0));
  const rf = prism(w * 1.14, h * 0.48, d * 1.14, roofCol);
  rf.position.y = h;
  rf.castShadow = true;
  g.add(rf);
  if (detail) {
    g.add(box(w * 0.2, h * 0.44, 0.12, '#6b4a33', 0, h * 0.22, d / 2 + 0.04));
    g.add(box(w * 0.27, h * 0.48, 0.06, '#faf7ee', 0, h * 0.22, d / 2 + 0.02, { cast: false }));
    const glass = new THREE.MeshLambertMaterial({ color: '#7fc6e8', emissive: '#1d4a63', emissiveIntensity: 0.28 });
    for (const sx of [-1, 1]) {
      g.add(box(w * 0.24, h * 0.25, 0.06, '#faf7ee', sx * w * 0.3, h * 0.66, d / 2 + 0.02, { cast: false }));
      const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.18, h * 0.18), glass);
      win.position.set(sx * w * 0.3, h * 0.66, d / 2 + 0.06);
      g.add(win);
    }
    g.add(box(w * 0.62, 0.14, 0.5, '#f4ede0', 0, h * 0.52, d / 2 + 0.22));
  }
  return g;
}

export function buildWorldZones({ rng, theme, envOpts, cars, trees, flags }) {
  const pal = PALETTES[envOpts.palette] || PALETTES[theme === 'dusk' ? 'autumn' : 'sunny'];
  const scalableBuildings = [];
  const zones = {};

  const makeZone = (name) => {
    const g = new THREE.Group();
    g.visible = false;
    zones[name] = g;
    return g;
  };

  // --- 1. SUBURB (winding sidewalk, picket fences, cozy varied houses, mailboxes) ---
  const suburb = makeZone('suburb');
  suburb.add(box(120, 0.04, 10, '#d8d1c2', 0, 0.02, 2.5));
  suburb.add(box(120, 0.04, 7.5, '#4c515c', 0, 0.02, -8.5));
  for (let x = -48; x <= 48; x += 7) {
    suburb.add(box(3.8, 0.03, 0.28, '#f3ede0', x, 0.045, -8.5, { cast: false }));
  }
  const subHouses = [
    [-12.5, -15.5, 7.5, 5.2, 6.5, 0.06],
    [-3.5, -16.5, 8.2, 6.2, 7.2, -0.05],
    [6.5, -15.8, 7.4, 5.5, 6.8, 0.04],
    [16.0, -14.8, 8.0, 5.8, 7.0, -0.12],
    [-13.5, -1.5, 7.2, 5.0, 6.4, 0.24],
    [13.5, -1.2, 7.6, 5.4, 6.6, -0.22],
  ];
  subHouses.forEach(([x, z, w, h, d, r], i) => {
    const hm = houseMesh(w, h, d, pal.wall[(i + Math.floor(rng() * 5)) % pal.wall.length], pal.roof[i % pal.roof.length], true);
    hm.position.set(x, 0, z);
    hm.rotation.y = r;
    suburb.add(hm);
    scalableBuildings.push(hm);
  });
  // picket fences + mailboxes
  for (let x = -16; x <= 16; x += 1.1) {
    if (Math.abs(x) < 3) continue;
    suburb.add(box(0.16, 0.85, 0.08, '#faf8f2', x, 0.42, -3.8));
  }
  suburb.add(box(32, 0.1, 0.08, '#faf8f2', 0, 0.65, -3.8));
  for (const mx of [-5.5, 5.5]) {
    suburb.add(box(0.12, 1.0, 0.12, '#6b4a33', mx, 0.5, -3.0));
    suburb.add(rbox(0.45, 0.32, 0.65, '#3b82f6', mx, 1.05, -3.0));
  }

  // --- 2. CITY (skyscrapers, neon signs, crosswalk, hydrants, traffic light) ---
  const city = makeZone('city');
  city.add(box(120, 0.06, 28, '#6c727d', 0, 0.03, -2));
  city.add(box(120, 0.08, 10, '#363b45', 0, 0.04, -10));
  for (let x = -48; x <= 48; x += 7) {
    city.add(box(3.8, 0.03, 0.3, '#fbbf24', x, 0.085, -10, { cast: false }));
  }
  for (let cx = -3; cx <= 3; cx += 1.2) {
    city.add(box(0.65, 0.03, 8.5, '#f8fafc', cx, 0.085, -10, { cast: false }));
  }
  const winBlue = new THREE.MeshStandardMaterial({ color: '#7dd3fc', emissive: '#0284c7', emissiveIntensity: 0.45 });
  const winGold = new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#f59e0b', emissiveIntensity: 0.45 });
  const towers = [
    [-16, -21, 8, 18, 8], [-6.5, -22, 7.5, 24, 7.5], [3.5, -21.5, 8.5, 20, 8],
    [13.5, -20.5, 8, 16, 7.5], [-14.5, -2, 7.5, 14, 8], [14.5, -2, 7.5, 15, 8],
  ];
  towers.forEach(([x, z, w, h, d], i) => {
    const t = new THREE.Group();
    t.position.set(x, 0, z);
    const bodyCol = ['#475569', '#334155', '#64748b', '#1e293b'][i % 4];
    t.add(box(w, h, d, bodyCol, 0, h / 2, 0));
    t.add(box(w + 0.3, 0.4, d + 0.3, '#94a3b8', 0, h, 0));
    const floors = Math.floor(h / 2.6);
    for (let f = 1; f < floors; f++) {
      for (const wx of [-w * 0.25, 0, w * 0.25]) {
        const wm = (f + i) % 3 === 0 ? winGold : winBlue;
        t.add(box(w * 0.18, 1.1, 0.08, '#7dd3fc', wx, f * 2.5, d / 2 + 0.05, { material: wm }));
      }
    }
    const signCol = ['#ec4899', '#06b6d4', '#f59e0b', '#10b981'][i % 4];
    const sm = new THREE.MeshStandardMaterial({ color: signCol, emissive: signCol, emissiveIntensity: 1.2 });
    t.add(box(w * 0.65, 0.75, 0.15, signCol, 0, 3.8, d / 2 + 0.12, { material: sm }));
    city.add(t);
    scalableBuildings.push(t);
  });
  // fire hydrants + traffic pole
  for (const hx of [-6.5, 6.5]) {
    city.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.85, 8), new THREE.MeshLambertMaterial({ color: '#ef4444' })));
    city.children[city.children.length - 1].position.set(hx, 0.42, -4.4);
  }

  // --- 3. PARK (pond, wooden bridge, fountain, picnic tables, slide, lush trees) ---
  const park = makeZone('park');
  const pondMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0369a1', emissiveIntensity: 0.3, roughness: 0.2 });
  const pond = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, 0.08, 24), pondMat);
  pond.position.set(-4.5, 0.04, -5.5);
  park.add(pond);
  // wooden bridge over pond edge
  park.add(box(2.6, 0.22, 5.8, '#9c6644', -4.5, 0.35, -5.5));
  for (const rx of [-5.7, -3.3]) park.add(box(0.12, 0.75, 5.8, '#7f5539', rx, 0.75, -5.5));
  // picnic table + playground slide
  park.add(box(2.4, 0.14, 1.2, '#b08968', 4.6, 0.85, -3.5));
  park.add(box(2.4, 0.12, 0.45, '#b08968', 4.6, 0.45, -2.5));
  park.add(box(2.4, 0.12, 0.45, '#b08968', 4.6, 0.45, -4.5));
  const slide = new THREE.Group();
  slide.position.set(5.5, 0, -8.5);
  slide.add(box(1.4, 2.6, 1.4, '#f59e0b', 0, 1.3, 0));
  const chute = box(1.0, 0.14, 3.4, '#ef4444', 0, 1.3, 1.9);
  chute.rotation.x = 0.62;
  slide.add(chute);
  park.add(slide);
  scalableBuildings.push(slide);

  // --- 4. SCHOOL HALLWAY (checkered floor, colored lockers, classroom doors, overhead lights) ---
  const school = makeZone('school');
  const hallFloor = canvasTexture(256, 256, (ctx, w, h) => {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#e2e8f0' : '#cbd5e1';
        ctx.fillRect(x * 64, y * 64, 64, 64);
      }
    }
  });
  hallFloor.wrapS = hallFloor.wrapT = THREE.RepeatWrapping;
  hallFloor.repeat.set(6, 10);
  const hf = new THREE.Mesh(new THREE.PlaneGeometry(14, 28), new THREE.MeshLambertMaterial({ map: hallFloor }));
  hf.rotation.x = -Math.PI / 2;
  hf.position.set(0, 0.03, -4);
  hf.receiveShadow = true;
  school.add(hf);
  school.add(box(14, 7.2, 0.4, '#f1f5f9', 0, 3.6, -16));
  school.add(box(0.4, 7.2, 28, '#e2e8f0', -5.4, 3.6, -4));
  school.add(box(0.4, 7.2, 28, '#e2e8f0', 5.4, 3.6, -4));
  // locker rows
  const lockerCol = ['#2563eb', '#3b82f6', '#1d4ed8'];
  for (let lz = -13; lz <= 3; lz += 1.6) {
    school.add(rbox(0.75, 2.5, 1.35, lockerCol[Math.abs(Math.round(lz)) % 3], -4.8, 1.25, lz));
    school.add(rbox(0.75, 2.5, 1.35, lockerCol[Math.abs(Math.round(lz)) % 3], 4.8, 1.25, lz));
  }
  school.add(box(1.8, 2.8, 0.18, '#92400e', 0, 1.4, -15.75));
  const schoolSign = signTexture(['SCHOOL HALL'], { width: 512, height: 160, font: '64px Anton', bg: '#1e3a8a', fg: '#ffffff' });
  school.add(new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.0, 0.14), new THREE.MeshLambertMaterial({ map: schoolSign })));
  school.children[school.children.length - 1].position.set(0, 4.4, -15.72);

  // --- 5. DINER (checkered floor, red booths, counter stools, neon OPEN sign) ---
  const diner = makeZone('diner');
  const dinerFloor = canvasTexture(256, 256, (ctx) => {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#1e293b' : '#f8fafc';
        ctx.fillRect(x * 64, y * 64, 64, 64);
      }
    }
  });
  dinerFloor.wrapS = dinerFloor.wrapT = THREE.RepeatWrapping;
  dinerFloor.repeat.set(5, 5);
  const df = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshLambertMaterial({ map: dinerFloor }));
  df.rotation.x = -Math.PI / 2;
  df.position.set(0, 0.03, -1);
  df.receiveShadow = true;
  diner.add(df);
  diner.add(box(14, 6.8, 0.35, '#fef3c7', 0, 3.4, -7.2));
  diner.add(box(0.35, 6.8, 14, '#fde68a', -6.8, 3.4, -1));
  diner.add(box(0.35, 6.8, 14, '#fde68a', 6.8, 3.4, -1));
  // counter & stools
  diner.add(rbox(7.5, 1.25, 1.1, '#ef4444', 0, 0.625, -4.4));
  diner.add(box(7.8, 0.14, 1.3, '#f8fafc', 0, 1.28, -4.4));
  for (const sx of [-2.6, -0.9, 0.9, 2.6]) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.78, 12), new THREE.MeshLambertMaterial({ color: '#dc2626' }));
    stool.position.set(sx, 0.39, -3.2);
    diner.add(stool);
  }
  const openSign = signTexture(['DINER OPEN'], { width: 512, height: 160, font: '72px Anton', bg: '#111827', fg: '#f43f5e' });
  diner.add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 0.14), new THREE.MeshLambertMaterial({ map: openSign })));
  diner.children[diner.children.length - 1].position.set(0, 3.9, -6.95);

  // --- 6. FLOATING ISLANDS (sky islands connected by bridges) ---
  const floating = makeZone('floating');
  for (const [ix, iy, iz, iw, id] of [[0, -0.2, 0, 9.5, 9.5], [-8.5, 1.2, -7.5, 6.5, 6.5], [8.5, 1.8, -6.5, 7, 7]]) {
    const isl = new THREE.Group();
    isl.position.set(ix, iy, iz);
    isl.add(box(iw, 0.45, id, '#65a30d', 0, 0, 0));
    isl.add(box(iw * 0.92, 1.6, id * 0.92, '#78350f', 0, -1.0, 0));
    isl.add(box(iw * 0.6, 1.4, id * 0.6, '#451a03', 0, -2.3, 0));
    floating.add(isl);
    scalableBuildings.push(isl);
  }
  const fHouse = houseMesh(3.6, 2.6, 3.4, '#fef08a', '#f97316', true);
  fHouse.position.set(-8.5, 1.45, -7.5);
  floating.add(fHouse);
  scalableBuildings.push(fHouse);

  // --- 7. INDOOR ROOM (closed 4-wall room with rug, window, bed, gaming desk, posters) ---
  const room = makeZone('room');
  room.add(box(14, 0.1, 13, '#b98556', 0, 0.05, -0.5));
  room.add(box(5.5, 0.12, 4.2, '#60a5fa', 0, 0.07, 0.6)); // cozy rug
  room.add(box(14, 6.8, 0.35, '#f5ebd6', 0, 3.4, -6.2));
  room.add(box(0.35, 6.8, 13, '#eadbc2', -6.8, 3.4, -0.5));
  room.add(box(0.35, 6.8, 13, '#eadbc2', 6.8, 3.4, -0.5));
  room.add(box(2.8, 2.1, 0.16, '#8be0ff', -2.8, 3.4, -5.98)); // window
  room.add(box(2.95, 0.16, 0.24, '#ffffff', -2.8, 2.35, -5.96));
  room.add(rbox(2.3, 0.55, 3.5, '#8b5e3c', -4.7, 0.32, -3.8));
  room.add(rbox(2.15, 0.36, 3.2, '#ef4444', -4.7, 0.72, -3.8));
  room.add(rbox(1.5, 0.24, 0.85, '#ffffff', -4.7, 0.96, -5.0));
  room.add(box(2.8, 0.16, 1.4, '#8b5e3c', 4.2, 1.12, -4.4));
  room.add(rbox(1.5, 0.95, 0.12, '#1f2937', 4.2, 1.72, -4.8));
  room.add(box(1.32, 0.78, 0.05, '#38bdf8', 4.2, 1.72, -4.72, { material: winBlue }));
  const poster = signTexture(['LEVEL UP'], { width: 512, height: 512, font: '92px Anton', bg: '#f59e0b', fg: '#1f2937' });
  room.add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.1, 0.08), new THREE.MeshLambertMaterial({ map: poster })));
  room.children[room.children.length - 1].position.set(0.6, 3.4, -5.98);

  // --- 8. ALLEY (moody brick corridor with dumpster, crates, neon sign) ---
  const alley = makeZone('alley');
  alley.add(box(12, 0.05, 18, '#3f424a', 0, 0.025, -2));
  alley.add(box(1.4, 8.5, 18, '#5b4040', -5.4, 4.25, -2));
  alley.add(box(1.4, 8.5, 18, '#4a3535', 5.4, 4.25, -2));
  alley.add(box(12, 8.5, 1.4, '#3d2f2f', 0, 4.25, -10.5));
  alley.add(rbox(1.7, 1.2, 2.1, '#15803d', -3.7, 0.6, -4.2));
  const neonMat = new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#ec4899', emissiveIntensity: 1.4 });
  alley.add(box(2.6, 0.75, 0.16, '#ec4899', 0, 4.2, -9.7, { material: neonMat }));

  return {
    zones,
    scalableBuildings,
    pal,
  };
}
