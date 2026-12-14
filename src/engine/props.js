import * as THREE from 'three';
import { box, rbox, prism, signTexture } from './util.js';

const MAT_CACHE = new Map();
function mat(color, glow = false) {
  const hex = String(color || '#ffffff').toLowerCase();
  const key = `${hex}|${glow ? 1 : 0}`;
  if (MAT_CACHE.has(key)) return MAT_CACHE.get(key);
  const c = new THREE.Color(hex);
  const isMetallic = ['#cbd5e1', '#e2e8f0', '#94a3b8', '#64748b', '#475569', '#facc15', '#d4a72c', '#fbbf24', '#d4af37'].includes(hex);
  const m = glow
    ? new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.08 })
    : new THREE.MeshStandardMaterial({ color: c, roughness: isMetallic ? 0.28 : 0.62, metalness: isMetallic ? 0.72 : 0.05 });
  MAT_CACHE.set(key, m);
  return m;
}

export function buildCustomModel(spec = {}) {
  const g = new THREE.Group();
  const parts = Array.isArray(spec.parts) ? spec.parts : [];
  for (const p of parts.slice(0, 24)) {
    const [sx, sy, sz] = Array.isArray(p.size) ? p.size : [0.8, 0.8, 0.8];
    const [ax, ay, az] = Array.isArray(p.at) ? p.at : [0, sy / 2, 0];
    const material = mat(p.color || '#f2b632', !!p.glow);
    let mesh;
    if (p.type === 'cylinder') {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(sx * 0.5, sx * 0.5, sy, 16), material);
    } else if (p.type === 'sphere') {
      mesh = new THREE.Mesh(new THREE.SphereGeometry(sx * 0.5, 14, 12), material);
      mesh.scale.set(1, sy / Math.max(0.01, sx), sz / Math.max(0.01, sx));
    } else if (p.type === 'cone') {
      mesh = new THREE.Mesh(new THREE.ConeGeometry(sx * 0.5, sy, 14), material);
    } else if (p.type === 'sign') {
      const tex = signTexture([String(p.label || '!')], {
        width: 512,
        height: 256,
        font: '76px Anton',
        bg: p.color || '#f7efdc',
        fg: p.textColor || '#221810',
      });
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(sx, sy, Math.max(0.06, sz)),
        new THREE.MeshLambertMaterial({ map: tex })
      );
    } else {
      mesh = rbox(sx, sy, sz, p.color || '#f2b632', 0, 0, 0, { material });
    }
    mesh.position.set(ax, ay, az);
    if (Array.isArray(p.rot)) {
      mesh.rotation.set(p.rot[0] || 0, p.rot[1] || 0, p.rot[2] || 0);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  // Auto-ground custom model so its base rests cleanly at y = 0 unless elevated intentionally.
  const box3 = new THREE.Box3().setFromObject(g);
  if (Number.isFinite(box3.min.y) && box3.min.y < 0) {
    g.children.forEach((ch) => { ch.position.y -= box3.min.y; });
  }
  return g;
}

export function createBuiltinProps(RH, customModels = []) {
  const props = {};

  // 1. Roof tile
  const tile = box(0.75, 0.16, 0.6, '#b5563f', RH.x - 0.6, RH.h + 0.4, RH.z + 2.4);
  props.tile = tile;

  // 2. Golden chest
  const chest = new THREE.Group();
  const goldMat = mat('#f2b632', false);
  goldMat.emissive = new THREE.Color('#7a5200');
  goldMat.emissiveIntensity = 0.25;
  chest.add(box(1.2, 0.75, 0.9, '#f2b632', 0, 0.38, 0, { material: goldMat }));
  chest.add(box(1.26, 0.18, 0.96, '#ffd25e', 0, 0.81, 0));
  chest.add(box(0.15, 0.9, 0.94, '#c98f1a', 0, 0.46, 0, { cast: false }));
  chest.scale.setScalar(0.78);
  chest.position.set(1.5, 0, 4.2);
  chest.visible = false;
  props.chest = chest;

  // 3. Ball
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), mat('#e8474b'));
  ball.position.set(-1.5, 1.1, 3.2);
  ball.castShadow = true;
  ball.visible = false;
  props.ball = ball;

  // 4. Tiny wooden shack
  const shack = new THREE.Group();
  shack.add(rbox(1.9, 1.45, 1.7, '#9c6e46', 0, 0.725, 0));
  const shackRoof = prism(2.1, 0.7, 1.9, '#6e492e');
  shackRoof.position.y = 1.45;
  shackRoof.castShadow = true;
  shack.add(shackRoof);
  shack.add(box(0.45, 0.9, 0.08, '#4a311e', 0, 0.45, 0.86));
  shack.visible = false;
  props.shack = shack;

  // 5. Golden mansion
  const mansion = new THREE.Group();
  mansion.add(rbox(4.2, 2.8, 3.6, '#fff3cf', 0, 1.4, 0));
  mansion.add(rbox(4.45, 0.28, 3.85, '#f2b632', 0, 2.88, 0));
  const mRoof = prism(4.7, 1.5, 4.1, '#d4941c');
  mRoof.position.y = 3.0;
  mRoof.castShadow = true;
  mansion.add(mRoof);
  for (const px of [-1.4, -0.5, 0.5, 1.4]) {
    mansion.add(box(0.24, 2.6, 0.24, '#f2b632', px, 1.3, 1.9));
  }
  const winGlow = mat('#8ae3ff', true);
  for (const wx of [-1.1, 1.1]) {
    mansion.add(box(0.75, 0.75, 0.08, '#8ae3ff', wx, 2.0, 1.82, { material: winGlow }));
  }
  mansion.add(box(0.9, 1.4, 0.1, '#8c5327', 0, 0.7, 1.82));
  mansion.visible = false;
  props.mansion = mansion;

  // 6. Stackable tower house floor
  const towerBlock = new THREE.Group();
  towerBlock.add(rbox(3.2, 1.6, 3.0, '#eaf4ff', 0, 0.8, 0));
  towerBlock.add(box(3.35, 0.18, 3.15, '#3b82f6', 0, 1.62, 0));
  for (const wx of [-0.9, 0, 0.9]) {
    towerBlock.add(box(0.55, 0.65, 0.08, '#7dd3fc', wx, 0.9, 1.51, { material: winGlow }));
  }
  towerBlock.visible = false;
  props.tower_block = towerBlock;

  // 7. Sandwich
  const sandwich = new THREE.Group();
  sandwich.add(rbox(0.55, 0.1, 0.45, '#e0a96d', 0, 0.05, 0));
  sandwich.add(rbox(0.56, 0.06, 0.46, '#59b347', 0, 0.12, 0));
  sandwich.add(rbox(0.52, 0.05, 0.42, '#e8474b', 0, 0.17, 0));
  sandwich.add(rbox(0.54, 0.05, 0.44, '#ffd23f', 0, 0.21, 0));
  sandwich.add(rbox(0.55, 0.1, 0.45, '#e0a96d', 0, 0.28, 0));
  sandwich.visible = false;
  props.sandwich = sandwich;

  // 8. Money stack
  const money = new THREE.Group();
  money.add(rbox(0.95, 0.45, 0.55, '#46a758', 0, 0.225, 0));
  money.add(box(0.24, 0.47, 0.57, '#f2b632', 0, 0.225, 0));
  money.visible = false;
  props.money_stack = money;

  // 9. Clock
  const clock = new THREE.Group();
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.16, 20), mat('#fffaf0'));
  face.rotation.x = Math.PI / 2;
  face.position.y = 0.7;
  clock.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.07, 8, 24), mat('#2b2f3a'));
  rim.position.y = 0.7;
  clock.add(rim);
  clock.add(box(0.06, 0.36, 0.06, '#2b2f3a', 0, 0.84, 0.1));
  clock.add(box(0.28, 0.06, 0.06, '#e8474b', 0.12, 0.7, 0.1));
  clock.visible = false;
  props.clock = clock;

  // 10. Prison cage
  const cage = new THREE.Group();
  const barMat = mat('#343a46');
  cage.add(box(2.2, 0.1, 2.2, '#343a46', 0, 0.05, 0, { material: barMat }));
  cage.add(box(2.2, 0.1, 2.2, '#343a46', 0, 2.8, 0, { material: barMat }));
  for (const x of [-0.95, -0.32, 0.32, 0.95]) {
    for (const z of [-0.95, 0.95]) {
      cage.add(box(0.08, 2.75, 0.08, '#343a46', x, 1.42, z, { material: barMat }));
    }
  }
  for (const z of [-0.32, 0.32]) {
    for (const x of [-0.95, 0.95]) {
      cage.add(box(0.08, 2.75, 0.08, '#343a46', x, 1.42, z, { material: barMat }));
    }
  }
  cage.visible = false;
  props.cage = cage;

  // 11. Crown prop
  const crown = new THREE.Group();
  const cMat = mat('#ffd23f', true);
  crown.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.4, 0.25, 16), cMat));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 4), cMat);
    tip.position.set(Math.sin(a) * 0.32, 0.24, Math.cos(a) * 0.32);
    crown.add(tip);
  }
  crown.position.y = 0.2;
  crown.visible = false;
  props.crown = crown;

  // 12. Giant baby bottle
  const bottle = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 16), mat('#f4f9ff'));
  glass.position.y = 0.55;
  bottle.add(glass);
  const milk = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.72, 16), mat('#fff8e6'));
  milk.position.y = 0.42;
  bottle.add(milk);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 16), mat('#60a5fa'));
  collar.position.y = 1.15;
  bottle.add(collar);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 14), mat('#fbbf24'));
  tip.position.y = 1.38;
  bottle.add(tip);
  bottle.visible = false;
  props.bottle = bottle;

  // 13. Megaphone
  const mega = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.75, 16), mat('#ef4444'));
  cone.rotation.z = Math.PI / 2;
  cone.position.y = 0.4;
  mega.add(cone);
  mega.add(box(0.12, 0.38, 0.12, '#2b2f3a', -0.1, 0.18, 0));
  mega.visible = false;
  props.megaphone = mega;

  // 14. Smartphone
  const phone = new THREE.Group();
  phone.add(rbox(0.45, 0.85, 0.07, '#1f2937', 0, 0.45, 0));
  phone.add(box(0.37, 0.72, 0.02, '#60a5fa', 0, 0.45, 0.04, { material: mat('#60a5fa', true) }));
  phone.visible = false;
  props.phone = phone;

  // 15. Blocky car
  const car = new THREE.Group();
  car.add(rbox(2.0, 0.75, 3.8, '#e8474b', 0, 0.58, 0));
  car.add(rbox(1.75, 0.65, 2.0, '#f3f4f6', 0, 1.25, -0.15));
  car.add(box(1.55, 0.42, 2.04, '#8be0ff', 0, 1.25, -0.15, { material: mat('#8be0ff', true) }));
  for (const wx of [-0.95, 0.95]) {
    for (const wz of [-1.2, 1.2]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.25, 14), mat('#1f2937'));
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.38, wz);
      car.add(w);
    }
  }
  car.visible = false;
  props.car = car;

  // 16. TV / Gaming screen
  const tv = new THREE.Group();
  tv.add(rbox(2.1, 1.3, 0.2, '#1f2937', 0, 0.85, 0));
  tv.add(box(1.85, 1.05, 0.04, '#7dd3fc', 0, 0.85, 0.1, { material: mat('#7dd3fc', true) }));
  tv.add(box(0.5, 0.25, 0.4, '#374151', 0, 0.12, 0));
  tv.visible = false;
  props.tv = tv;

  // 17. Trophy
  const trophy = new THREE.Group();
  const tMat = mat('#ffd23f', true);
  trophy.add(box(0.5, 0.2, 0.5, '#6b4423', 0, 0.1, 0));
  trophy.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.35, 12), tMat));
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.2, 0.45, 14), tMat);
  cup.position.y = 0.62;
  trophy.add(cup);
  trophy.visible = false;
  props.trophy = trophy;

  // 18. Balloon
  const balloon = new THREE.Group();
  const bOrb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), mat('#f43f5e'));
  bOrb.position.y = 1.45;
  bOrb.scale.y = 1.18;
  balloon.add(bOrb);
  balloon.add(box(0.03, 1.1, 0.03, '#e5e7eb', 0, 0.55, 0));
  balloon.visible = false;
  props.balloon = balloon;

  // 19. Glowing Portal
  const portal = new THREE.Group();
  const pRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.16, 10, 28), mat('#8b5cf6', true));
  pRing.position.y = 1.35;
  portal.add(pRing);
  const pCore = new THREE.Mesh(new THREE.CircleGeometry(1.02, 24), mat('#38bdf8', true));
  pCore.position.y = 1.35;
  portal.add(pCore);
  portal.visible = false;
  props.portal = portal;

  // 20. Stopwatch / Timer
  const stopwatch = new THREE.Group();
  const swBody = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.24, 20), mat('#334155'));
  swBody.rotation.x = Math.PI / 2;
  swBody.position.y = 0.72;
  stopwatch.add(swBody);
  const swFace = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.26, 20), mat('#f8fafc'));
  swFace.rotation.x = Math.PI / 2;
  swFace.position.y = 0.72;
  stopwatch.add(swFace);
  stopwatch.add(box(0.22, 0.26, 0.22, '#f59e0b', 0, 1.48, 0));
  stopwatch.add(box(0.06, 0.38, 0.05, '#ef4444', 0, 0.86, 0.15));
  stopwatch.visible = false;
  props.stopwatch = stopwatch;

  // 21. Robot
  const robot = new THREE.Group();
  robot.add(rbox(0.85, 0.9, 0.5, '#64748b', 0, 1.15, 0));
  robot.add(rbox(0.62, 0.56, 0.56, '#94a3b8', 0, 1.92, 0));
  robot.add(box(0.42, 0.14, 0.06, '#38bdf8', 0, 1.96, 0.28, { material: mat('#38bdf8', true) }));
  robot.add(box(0.06, 0.28, 0.06, '#ef4444', 0, 2.34, 0, { material: mat('#ef4444', true) }));
  for (const sx of [-0.22, 0.22]) robot.add(rbox(0.24, 0.7, 0.26, '#475569', sx, 0.35, 0));
  for (const sx of [-0.55, 0.55]) robot.add(rbox(0.22, 0.72, 0.22, '#94a3b8', sx, 1.15, 0));
  robot.visible = false;
  props.robot = robot;

  // 22. Rocket
  const rocket = new THREE.Group();
  const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 1.8, 16), mat('#f8fafc'));
  rBody.position.y = 1.05;
  rocket.add(rBody);
  const rNose = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.75, 16), mat('#ef4444'));
  rNose.position.y = 2.32;
  rocket.add(rNose);
  const rWin = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mat('#38bdf8', true));
  rWin.position.set(0, 1.35, 0.42);
  rocket.add(rWin);
  for (const a of [0, 2.1, 4.2]) {
    const fin = box(0.1, 0.65, 0.45, '#ef4444', Math.sin(a) * 0.52, 0.35, Math.cos(a) * 0.52);
    fin.rotation.y = a;
    rocket.add(fin);
  }
  rocket.visible = false;
  props.rocket = rocket;

  // 23. Arcade Machine
  const arcade = new THREE.Group();
  arcade.add(rbox(1.1, 2.2, 0.95, '#312e81', 0, 1.1, 0));
  arcade.add(box(0.88, 0.72, 0.08, '#22d3ee', 0, 1.55, 0.48, { material: mat('#22d3ee', true) }));
  arcade.add(box(1.0, 0.16, 0.42, '#f43f5e', 0, 1.05, 0.56));
  arcade.visible = false;
  props.arcade = arcade;

  // 24. Police Cruiser
  const policeCar = new THREE.Group();
  policeCar.add(rbox(2.1, 0.78, 4.0, '#111827', 0, 0.58, 0));
  policeCar.add(rbox(2.14, 0.72, 1.4, '#f8fafc', 0, 0.59, 0));
  policeCar.add(rbox(1.8, 0.65, 2.0, '#f8fafc', 0, 1.25, -0.15));
  policeCar.add(box(1.6, 0.42, 2.04, '#7dd3fc', 0, 1.25, -0.15, { material: mat('#7dd3fc', true) }));
  policeCar.add(box(0.55, 0.16, 0.25, '#ef4444', -0.35, 1.66, -0.15, { material: mat('#ef4444', true) }));
  policeCar.add(box(0.55, 0.16, 0.25, '#3b82f6', 0.35, 1.66, -0.15, { material: mat('#3b82f6', true) }));
  for (const wx of [-0.98, 0.98]) {
    for (const wz of [-1.25, 1.25]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 14), mat('#1f2937'));
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.38, wz);
      policeCar.add(w);
    }
  }
  policeCar.visible = false;
  props.police_car = policeCar;

  // 25. Bank Vault Door
  const vaultDoor = new THREE.Group();
  vaultDoor.add(box(3.4, 3.2, 0.5, '#334155', 0, 1.6, 0));
  const vDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.62, 24), mat('#94a3b8'));
  vDisc.rotation.x = Math.PI / 2;
  vDisc.position.set(0, 1.6, 0.15);
  vaultDoor.add(vDisc);
  const vWheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 20), mat('#fbbf24'));
  vWheel.position.set(0, 1.6, 0.52);
  vaultDoor.add(vWheel);
  vaultDoor.add(box(0.85, 0.08, 0.08, '#fbbf24', 0, 1.6, 0.52), box(0.08, 0.85, 0.08, '#fbbf24', 0, 1.6, 0.52));
  vaultDoor.visible = false;
  props.vault_door = vaultDoor;

  // 26. Evidence File Folder
  const evidenceFile = new THREE.Group();
  evidenceFile.add(rbox(0.65, 0.08, 0.82, '#e5b869', 0, 0.05, 0));
  evidenceFile.add(box(0.54, 0.02, 0.68, '#f8fafc', 0, 0.1, 0));
  evidenceFile.add(box(0.28, 0.03, 0.12, '#dc2626', 0, 0.12, 0.15));
  evidenceFile.visible = false;
  props.evidence_file = evidenceFile;

  // 27. Flashlight + Light Beam
  const flashlight = new THREE.Group();
  const flBody = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.55, 12), mat('#1f2937'));
  flBody.rotation.x = Math.PI / 2;
  flBody.position.set(0, 0.14, 0);
  flashlight.add(flBody);
  const flHead = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.16, 12), mat('#f59e0b'));
  flHead.rotation.x = Math.PI / 2;
  flHead.position.set(0, 0.14, 0.34);
  flashlight.add(flHead);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const flBeam = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.8, 16, 1, true), beamMat);
  flBeam.rotation.x = -Math.PI / 2;
  flBeam.position.set(0, 0.14, 1.25);
  flashlight.add(flBeam);
  flashlight.visible = false;
  props.flashlight = flashlight;

  // 28. Skeleton Key
  const key = new THREE.Group();
  const kMat = mat('#fbbf24', true);
  const kBow = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 18), kMat);
  kBow.position.set(0, 0.22, 0);
  key.add(kBow);
  key.add(box(0.08, 0.08, 0.55, '#fbbf24', 0, 0.22, 0.42, { material: kMat }));
  key.add(box(0.08, 0.14, 0.09, '#fbbf24', 0, 0.13, 0.58, { material: kMat }));
  key.add(box(0.08, 0.14, 0.08, '#fbbf24', 0, 0.13, 0.42, { material: kMat }));
  key.visible = false;
  props.key = key;

  // 29. Detective / Heist Briefcase
  const briefcase = new THREE.Group();
  briefcase.add(rbox(0.85, 0.62, 0.24, '#3b2314', 0, 0.34, 0));
  briefcase.add(box(0.28, 0.12, 0.08, '#94a3b8', 0, 0.68, 0));
  briefcase.add(box(0.1, 0.08, 0.26, '#fbbf24', -0.22, 0.48, 0));
  briefcase.add(box(0.1, 0.08, 0.26, '#fbbf24', 0.22, 0.48, 0));
  briefcase.visible = false;
  props.briefcase = briefcase;

  // 30. Glowing Stolen Diamond
  const diamond = new THREE.Group();
  const dGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mat('#38bdf8', true));
  dGem.position.y = 0.42;
  diamond.add(dGem);
  diamond.visible = false;
  props.diamond = diamond;

  // 31. Steel Handcuffs
  const handcuffs = new THREE.Group();
  const hcMat = mat('#cbd5e1');
  for (const sx of [-0.22, 0.22]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 18), hcMat);
    r.position.set(sx, 0.22, 0);
    handcuffs.add(r);
  }
  handcuffs.add(box(0.16, 0.05, 0.05, '#94a3b8', 0, 0.22, 0));
  handcuffs.visible = false;
  props.handcuffs = handcuffs;

  // 32. CCTV Security Camera
  const cctv = new THREE.Group();
  cctv.add(rbox(0.32, 0.28, 0.65, '#f8fafc', 0, 2.2, 0));
  cctv.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.15, 12), mat('#111827')));
  cctv.children[cctv.children.length - 1].rotation.x = Math.PI / 2;
  cctv.children[cctv.children.length - 1].position.set(0, 2.2, 0.36);
  cctv.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mat('#ef4444', true)));
  cctv.children[cctv.children.length - 1].position.set(0.1, 2.3, 0.34);
  cctv.visible = false;
  props.cctv = cctv;

  // 33. Scene Spotlight
  const spotlight = new THREE.Group();
  spotlight.add(rbox(0.55, 0.45, 0.55, '#1f2937', 0, 3.6, 0));
  const spCone = new THREE.Mesh(
    new THREE.ConeGeometry(1.75, 3.6, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: '#fef9c3', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })
  );
  spCone.position.y = 1.8;
  spotlight.add(spCone);
  spotlight.visible = false;
  props.spotlight = spotlight;

  // 34. Police Caution Tape Barrier
  const cautionTape = new THREE.Group();
  for (const sx of [-1.4, 1.4]) cautionTape.add(box(0.1, 1.25, 0.1, '#fbbf24', sx, 0.625, 0));
  cautionTape.add(box(2.9, 0.16, 0.04, '#facc15', 0, 1.05, 0));
  for (const bx of [-0.9, -0.3, 0.3, 0.9]) cautionTape.add(box(0.16, 0.17, 0.05, '#111827', bx, 1.05, 0));
  cautionTape.visible = false;
  props.caution_tape = cautionTape;

  // 35. Detective Magnifying Glass
  const mag = new THREE.Group();
  const mgRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 20), mat('#fbbf24'));
  mgRim.position.y = 0.52;
  mag.add(mgRim);
  const mgLens = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  mgLens.position.y = 0.52;
  mag.add(mgLens);
  mag.add(box(0.08, 0.36, 0.08, '#5c3d2e', 0, 0.18, 0));
  mag.visible = false;
  props.magnifying_glass = mag;

  // 36. Walkie-Talkie Radio
  const radio = new THREE.Group();
  radio.add(rbox(0.24, 0.5, 0.14, '#1e293b', 0, 0.25, 0));
  radio.add(box(0.04, 0.32, 0.04, '#475569', 0.07, 0.62, 0));
  radio.add(box(0.16, 0.18, 0.03, '#334155', 0, 0.32, 0.07));
  radio.add(box(0.06, 0.06, 0.04, '#22c55e', -0.05, 0.44, 0.07, { material: mat('#22c55e', true) }));
  radio.visible = false;
  props.walkie_talkie = radio;

  // 37. True-Crime Extended Props (upgraded cleanly by Sculta .glb when available)
  const badge = new THREE.Group();
  badge.add(rbox(0.38, 0.46, 0.08, '#facc15', 0, 0.3, 0));
  badge.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 16), mat('#1d4ed8')));
  badge.children[badge.children.length - 1].rotation.x = Math.PI / 2;
  badge.children[badge.children.length - 1].position.set(0, 0.32, 0);
  badge.visible = false;
  props.badge = badge;

  const watch = new THREE.Group();
  watch.add(rbox(0.14, 0.58, 0.06, '#78350f', 0, 0.32, 0));
  watch.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.09, 18), mat('#facc15')));
  watch.children[watch.children.length - 1].rotation.x = Math.PI / 2;
  watch.children[watch.children.length - 1].position.set(0, 0.32, 0);
  watch.visible = false;
  props.watch = watch;

  const rope = new THREE.Group();
  for (let ry = 0.08; ry <= 0.24; ry += 0.08) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.045, 8, 18), mat('#b45309'));
    r.rotation.x = Math.PI / 2;
    r.position.y = ry;
    rope.add(r);
  }
  rope.visible = false;
  props.rope = rope;

  const painting = new THREE.Group();
  painting.add(rbox(1.1, 1.3, 0.1, '#d4a72c', 0, 0.7, 0));
  painting.add(box(0.84, 1.04, 0.12, '#1e293b', 0, 0.7, 0));
  painting.visible = false;
  props.painting = painting;

  const spoon = new THREE.Group();
  spoon.add(box(0.06, 0.48, 0.03, '#cbd5e1', 0, 0.26, 0));
  spoon.add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), mat('#e2e8f0')));
  spoon.children[spoon.children.length - 1].position.set(0, 0.52, 0);
  spoon.visible = false;
  props.spoon = spoon;

  const note = new THREE.Group();
  note.add(rbox(0.4, 0.52, 0.04, '#fef3c7', 0, 0.3, 0));
  note.add(box(0.28, 0.06, 0.05, '#ef4444', 0, 0.38, 0));
  note.visible = false;
  props.note = note;

  const uniform = new THREE.Group();
  uniform.add(rbox(0.54, 0.42, 0.08, '#1d4ed8', 0, 0.26, 0));
  uniform.add(box(0.18, 0.08, 0.09, '#facc15', 0, 0.32, 0));
  uniform.visible = false;
  props.uniform = uniform;

  // Placeholder slots replaced by PBR models in realistic_props.js
  const parachute = new THREE.Group();
  parachute.visible = false;
  props.parachute = parachute;

  const ticket = new THREE.Group();
  ticket.visible = false;
  props.ticket = ticket;

  // 38. Custom episode models defined in story.models
  for (const spec of customModels || []) {
    if (!spec || !spec.name) continue;
    const key = String(spec.name).trim();
    if (!key) continue;
    const built = buildCustomModel(spec);
    built.visible = false;
    props[key] = built;
  }

  return props;
}
