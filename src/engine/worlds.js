import * as THREE from 'three';
import { box, rbox, prism, signTexture, canvasTexture, masonryTexture } from './util.js';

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
  const wallMat = new THREE.MeshLambertMaterial({ map: masonryTexture(bodyCol) });
  g.add(box(w, h, d, bodyCol, 0, h / 2, 0, { material: wallMat }));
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

  const lampGlowMat = new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#fde68a', emissiveIntensity: 1.6 });
  const addLamp = (zone, x, z, dir = 1) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.2, 6), new THREE.MeshLambertMaterial({ color: '#334155' }));
    pole.position.y = 2.1;
    pole.castShadow = true;
    g.add(pole, box(0.75, 0.1, 0.1, '#334155', dir * 0.34, 4.15, 0));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lampGlowMat);
    bulb.position.set(dir * 0.68, 3.98, 0);
    g.add(bulb);
    zone.add(g);
  };
  const addTree = (zone, x, z, s = 1) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.4, 7), new THREE.MeshLambertMaterial({ color: '#8b6142' }));
    trunk.position.y = 1.2;
    trunk.castShadow = true;
    g.add(trunk);
    const l1 = new THREE.MeshLambertMaterial({ color: '#4f9c48' });
    const l2 = new THREE.MeshLambertMaterial({ color: '#65b856' });
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(1.55 - i * 0.24, 8, 6), i % 2 ? l2 : l1);
      b.position.set(((i % 2) - 0.5) * 0.45, 2.7 + i * 0.95, (i === 1 ? 0.2 : -0.15));
      b.castShadow = true;
      g.add(b);
    }
    g.scale.setScalar(s);
    zone.add(g);
    if (Array.isArray(trees)) trees.push(g);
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
  addLamp(suburb, -4.4, -3.5, 1);
  addLamp(suburb, 4.4, -3.5, -1);
  addTree(suburb, -9.0, -5.0, 0.95);
  addTree(suburb, 9.2, -5.2, 1.0);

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
  addLamp(city, -5.4, -4.4, 1);
  addLamp(city, 5.4, -4.4, -1);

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
  park.add(box(20, 0.04, 2.4, '#d6cbb8', 0, 0.02, 0.2)); // stone footpath
  addLamp(park, -2.5, -1.6, 1);
  addLamp(park, 3.6, -1.8, -1);
  for (const [tx, tz, ts] of [[-9.5, -7.5, 1.1], [-1.5, -11.5, 1.2], [9.5, -6.5, 1.05], [-8.5, 2.0, 0.95], [8.5, 2.2, 1.0]]) {
    addTree(park, tx, tz, ts);
  }
  for (const [bx, bz, col] of [[-6.5, -1.2, '#f43f5e'], [2.5, -1.8, '#f59e0b'], [6.8, -4.2, '#a855f7']]) {
    park.add(box(0.9, 0.45, 0.7, '#3f7d38', bx, 0.22, bz));
    park.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 5), new THREE.MeshLambertMaterial({ color: col })));
    park.children[park.children.length - 1].position.set(bx, 0.48, bz);
  }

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
  school.add(box(14, 0.35, 28, '#cbd5e1', 0, 7.2, -4)); // indoor ceiling blocks night sky
  const ceilMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e0f2fe', emissiveIntensity: 1.5 });
  for (const cz of [-12, -6, 0]) {
    school.add(box(2.4, 0.14, 1.0, '#ffffff', 0, 6.98, cz, { material: ceilMat }));
  }
  school.add(box(0.08, 1.6, 2.4, '#f59e0b', -5.15, 3.6, -5.5)); // bulletin board
  school.add(box(0.08, 1.6, 2.4, '#38bdf8', 5.15, 3.6, -5.5)); // notice board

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
  diner.add(box(14, 0.35, 14, '#fef3c7', 0, 6.8, -1)); // diner ceiling
  for (const sx of [-4.6, 4.6]) {
    diner.add(rbox(1.8, 0.85, 2.6, '#dc2626', sx, 0.44, -1.6)); // red diner booth
    diner.add(box(1.4, 0.12, 1.2, '#f8fafc', sx, 0.88, -1.6));
  }
  const jukeMat = new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#ec4899', emissiveIntensity: 1.3 });
  diner.add(rbox(1.1, 2.1, 0.9, '#b91c1c', -5.6, 1.05, -5.8));
  diner.add(box(0.7, 0.9, 0.1, '#ec4899', -5.6, 1.35, -5.3, { material: jukeMat }));
  for (const px of [-2.4, 2.4]) diner.add(box(0.7, 0.25, 0.7, '#fef08a', px, 6.45, -2.5, { material: jukeMat }));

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
  const poster = signTexture(['NOTES'], { width: 512, height: 512, font: '82px Anton', bg: '#334155', fg: '#e2e8f0' });
  room.add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.1, 0.08), new THREE.MeshLambertMaterial({ map: poster })));
  room.children[room.children.length - 1].position.set(0.6, 3.4, -5.98);
  room.add(box(14, 0.35, 13, '#f3e7d3', 0, 6.8, -0.5)); // room ceiling
  const ledMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 1.4 });
  room.add(box(2.4, 0.1, 0.1, '#38bdf8', 4.2, 2.5, -5.9, { material: ledMat })); // glowing desk LED strip

  // --- 8. ALLEY (moody brick corridor with dumpster, crates, neon sign) ---
  const alley = makeZone('alley');
  alley.add(box(12, 0.05, 18, '#3f424a', 0, 0.025, -2));
  alley.add(box(1.4, 8.5, 18, '#5b4040', -5.4, 4.25, -2));
  alley.add(box(1.4, 8.5, 18, '#4a3535', 5.4, 4.25, -2));
  alley.add(box(12, 8.5, 1.4, '#3d2f2f', 0, 4.25, -10.5));
  alley.add(rbox(1.7, 1.2, 2.1, '#15803d', -3.7, 0.6, -4.2));
  const neonMat = new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#ec4899', emissiveIntensity: 1.4 });
  alley.add(box(2.6, 0.75, 0.16, '#ec4899', 0, 4.2, -9.7, { material: neonMat }));

  // Shared helper for closed indoor mystery/crime sets (ceiling hides outdoor stars)
  const addRoomShell = (zone, floorCol, wallCol, ceilCol, w = 14, h = 7.0, d = 14, zc = -1.5) => {
    zone.add(box(w, 0.1, d, floorCol, 0, 0.05, zc));
    zone.add(box(w, h, 0.35, wallCol, 0, h / 2, zc - d / 2));
    zone.add(box(0.35, h, d, wallCol, -w / 2, h / 2, zc));
    zone.add(box(0.35, h, d, wallCol, w / 2, h / 2, zc));
    zone.add(box(w, 0.35, d, ceilCol, 0, h, zc));
  };

  // --- 9. BANK VAULT (steel walls, giant round safe door, gold bars, security lasers) ---
  const vault = makeZone('vault');
  addRoomShell(vault, '#1e293b', '#334155', '#0f172a', 14, 7.2, 14, -1.5);
  const vDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.55, 24), new THREE.MeshLambertMaterial({ color: '#94a3b8' }));
  vDisc.rotation.x = Math.PI / 2;
  vDisc.position.set(0, 2.5, -8.1);
  vault.add(vDisc);
  const vWheel = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.09, 8, 22), new THREE.MeshLambertMaterial({ color: '#fbbf24' }));
  vWheel.position.set(0, 2.5, -7.75);
  vault.add(vWheel);
  const laserMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.8 });
  for (const lx of [-3.5, 3.5]) {
    vault.add(box(1.1, 1.0, 1.1, '#475569', lx, 0.5, -5.2));
    vault.add(box(0.8, 0.35, 0.45, '#facc15', lx, 1.18, -5.2));
  }
  vault.add(box(12, 0.06, 0.06, '#ef4444', 0, 1.1, -6.2, { material: laserMat }));
  vault.add(box(12, 0.06, 0.06, '#ef4444', 0, 2.3, -6.2, { material: laserMat }));

  // --- 10. POLICE PRECINCT (desks, computers, case corkboard with evidence pins, cell bars) ---
  const precinct = makeZone('precinct');
  addRoomShell(precinct, '#cbd5e1', '#e2e8f0', '#94a3b8', 15, 7.2, 16, -2);
  for (const cz of [-7, -2]) precinct.add(box(2.6, 0.14, 1.0, '#ffffff', 0, 6.82, cz, { material: lampGlowMat }));
  const boardSign = signTexture(['CASE BOARD'], { width: 512, height: 180, font: '68px Anton', bg: '#b45309', fg: '#ffffff' });
  precinct.add(new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.8, 0.12), new THREE.MeshLambertMaterial({ map: boardSign })));
  precinct.children[precinct.children.length - 1].position.set(-1.5, 3.2, -9.7);
  for (const bx of [-4.2, 4.2]) {
    precinct.add(box(2.4, 0.14, 1.3, '#8b5e3c', bx, 1.0, -5.5));
    precinct.add(rbox(1.2, 0.75, 0.1, '#1e293b', bx, 1.5, -5.8));
    precinct.add(box(1.05, 0.62, 0.04, '#38bdf8', bx, 1.5, -5.73, { material: winBlue }));
  }

  // --- 11. PRISON CELL (concrete walls, heavy steel bars, bunk bed, spotlight) ---
  const prison = makeZone('prison');
  addRoomShell(prison, '#475569', '#64748b', '#334155', 13, 7.0, 13, -1.5);
  for (let bx = -5.4; bx <= 5.4; bx += 0.9) {
    prison.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.8, 8), new THREE.MeshLambertMaterial({ color: '#1e293b' })));
    prison.children[prison.children.length - 1].position.set(bx, 3.4, -7.2);
  }
  prison.add(box(12, 0.25, 0.25, '#1e293b', 0, 4.2, -7.2));
  prison.add(box(2.0, 0.4, 3.2, '#334155', -4.8, 0.45, -4.0));
  prison.add(box(1.9, 0.25, 3.0, '#cbd5e1', -4.8, 0.78, -4.0));
  prison.add(box(2.2, 1.4, 0.14, '#7dd3fc', 2.8, 4.5, -7.75, { material: winBlue }));

  // --- 12. MUSEUM GALLERY (marble floor, framed paintings, velvet stanchions, display pedestal) ---
  const museum = makeZone('museum');
  addRoomShell(museum, '#e2e8f0', '#334155', '#1e293b', 15, 7.6, 15, -1.5);
  for (const [fx, col] of [[-4.2, '#f59e0b'], [0, '#38bdf8'], [4.2, '#ec4899']]) {
    museum.add(box(2.2, 2.6, 0.14, '#ca8a04', fx, 3.3, -8.75));
    museum.add(box(1.8, 2.2, 0.16, col, fx, 3.3, -8.7));
  }
  museum.add(rbox(1.4, 1.4, 1.4, '#cbd5e1', -4.5, 0.7, -4.5));
  for (const rx of [-3.0, 3.0]) {
    museum.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.16, 1.1, 10), new THREE.MeshLambertMaterial({ color: '#fbbf24' })));
    museum.children[museum.children.length - 1].position.set(rx, 0.55, -6.2);
  }
  museum.add(box(6.0, 0.08, 0.08, '#dc2626', 0, 1.0, -6.2));

  // --- 13. WOODS / CABIN (pine clearing at night, log cabin with warm window light) ---
  const cabin = makeZone('cabin');
  cabin.add(box(140, 0.06, 140, '#2d4a2b', 0, 0.03, 0));
  const logH = new THREE.Group();
  logH.position.set(0, 0, -10.5);
  logH.add(box(8.5, 4.5, 6.2, '#78350f', 0, 2.25, 0));
  const cRoof = prism(9.6, 2.4, 7.0, '#451a03');
  cRoof.position.y = 4.5;
  logH.add(cRoof);
  logH.add(box(1.6, 2.4, 0.14, '#451a03', 0, 1.2, 3.15));
  logH.add(box(1.6, 1.4, 0.14, '#fef08a', -2.4, 2.5, 3.15, { material: lampGlowMat }));
  logH.add(box(1.6, 1.4, 0.14, '#fef08a', 2.4, 2.5, 3.15, { material: lampGlowMat }));
  cabin.add(logH);
  scalableBuildings.push(logH);
  for (const [px, pz, ps] of [[-9, -6, 1.3], [-7.5, -1, 1.1], [8.5, -5.5, 1.25], [9, 1, 1.0], [-11, -13, 1.4], [11, -12, 1.35]]) {
    const pine = new THREE.Group();
    pine.position.set(px, 0, pz);
    pine.add(box(0.45, 2.4, 0.45, '#5c3d2e', 0, 1.2, 0));
    for (let k = 0; k < 3; k++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.7 - k * 0.35, 2.3, 8), new THREE.MeshLambertMaterial({ color: '#14532d' }));
      cone.position.y = 2.6 + k * 1.2;
      pine.add(cone);
    }
    pine.scale.setScalar(ps);
    cabin.add(pine);
  }

  // --- 14. COURTROOM (polished wood judge bench, witness stand, prosecutor tables) ---
  const courtroom = makeZone('courtroom');
  addRoomShell(courtroom, '#92400e', '#f5ebd6', '#cbd5e1', 15, 7.4, 15, -1.5);
  courtroom.add(box(5.6, 2.0, 2.2, '#78350f', 0, 1.0, -7.2));
  courtroom.add(box(6.0, 0.18, 2.4, '#451a03', 0, 2.05, -7.2));
  courtroom.add(box(1.8, 1.5, 1.5, '#92400e', -4.0, 0.75, -6.5));
  for (const tx of [-3.2, 3.2]) courtroom.add(box(2.6, 1.05, 1.4, '#78350f', tx, 0.52, -3.5));
  const jSign = signTexture(['ORDER'], { width: 512, height: 180, font: '82px Anton', bg: '#78350f', fg: '#fde68a' });
  courtroom.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 0.12), new THREE.MeshLambertMaterial({ map: jSign })));
  courtroom.children[courtroom.children.length - 1].position.set(0, 4.4, -8.8);

  // --- 15. AIRPLANE CABIN (bright modern airline cabin with glowing ceiling strips, 2A/2B bins, white headrests) ---
  const plane = makeZone('plane');
  addRoomShell(plane, '#334155', '#e2e8f0', '#f8fafc', 10, 5.8, 16, -1.5);
  plane.add(box(2.1, 0.08, 16, '#94a3b8', 0, 0.04, -1.5)); // bright center carpet runner
  const stripMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#e0f2fe', emissiveIntensity: 1.5 });
  const screenMat = new THREE.MeshLambertMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.7 });
  for (const sx of [-1.45, 1.45]) {
    plane.add(box(0.28, 0.08, 14, '#ffffff', sx, 5.55, -1.5, { material: stripMat }));
  }
  const seatTag = signTexture(['2A   2B   2C'], { width: 512, height: 110, font: '54px Arial', bg: '#1d4ed8', fg: '#ffffff' });
  for (const sx of [-3.35, 3.35]) {
    plane.add(rbox(1.9, 0.64, 14, '#2563eb', sx, 5.15, -1.5)); // overhead blue bins pushed wide so high cameras stay clear
    const binLabel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 14), new THREE.MeshLambertMaterial({ map: seatTag }));
    binLabel.position.set(sx < 0 ? -2.38 : 2.38, 5.02, -1.5);
    plane.add(binLabel);
    for (const sz of [-6.0, -3.6, -1.2, 1.2, 3.6]) {
      plane.add(rbox(2.15, 0.86, 1.15, '#1d4ed8', sx, 0.52, sz)); // cushioned seat base
      plane.add(rbox(2.1, 1.65, 0.34, '#2563eb', sx, 1.42, sz - 0.38)); // seatback
      plane.add(rbox(1.5, 0.52, 0.38, '#f8fafc', sx, 1.98, sz - 0.36)); // white cloth headrest antimacassar
      plane.add(box(0.85, 0.52, 0.05, '#38bdf8', sx, 1.55, sz - 0.19, { material: screenMat })); // seatback display
      plane.add(rbox(0.62, 0.92, 0.14, '#bae6fd', sx < 0 ? -4.78 : 4.78, 2.85, sz, { material: winBlue })); // daylight cabin window
    }
  }
  plane.add(box(2.0, 3.6, 0.18, '#64748b', 0, 1.8, -9.25)); // cockpit cabin door
  const flightSign = signTexture(['FIRST CLASS'], { width: 512, height: 130, font: '58px Arial', bg: '#1e3a8a', fg: '#ffffff' });
  plane.add(new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.65, 0.12), new THREE.MeshLambertMaterial({ map: flightSign })));
  plane.children[plane.children.length - 1].position.set(0, 4.3, -9.2);

  return {
    zones,
    scalableBuildings,
    pal,
  };
}
