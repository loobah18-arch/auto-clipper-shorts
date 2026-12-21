import * as THREE from 'three';
import { box, prism, signTexture, canvasTexture, skyTexture, mulberry32, lerp, clamp } from './util.js';
import { createBuiltinProps, buildCustomModel } from './props.js';
import { buildWorldZones } from './worlds.js';
import { charTexture } from '../draw.ts';
import { hatFor, outfitFor, headShapeFor } from '../mapping.ts';
import { stridePhase } from '../../../src/engine/physics.js';

// Background townsfolk as painted Drive cards on camera-facing planes.
function makeNpc(def) {
  const s = clamp(Number(def.height) || 1, 0.35, 4);
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.04, side: THREE.DoubleSide });
  const H = 2.35 * s;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry((H * 448) / 576, H), mat);
  mesh.position.y = H * (0.5 - (576 - 544) / 576); // canvas feet sit at the group origin
  group.add(mesh);
  const specAt = (travelled) => {
    const g = stridePhase(travelled, 1.5);
    const sn = Math.sin(g);
    const hat = hatFor(def);
    return {
      coat: def.shirt, trousers: def.pants, accent: '#F2EDE2', skin: def.skin,
      hat: hat.hat, hatCol: def.hair, hairStyle: hat.hairStyle, hairCol: def.hair,
      outfit: outfitFor(def), headShape: headShapeFor(def), bodyShape: 'bean',
      eyes: 'dot', mouth: 'smile', brow: 0.08, blush: true, nose: true,
      armL: 0.28 + Math.sin(g - 0.7) * 0.26, armR: 0.28 - Math.sin(g - 0.7) * 0.26,
      bendL: 20, bendR: 20, legL: sn * 0.3, legR: -sn * 0.3, legBend: 12,
      lean: sn * 0.1, bodyY: -Math.abs(sn) * 4, headDY: Math.sin(g * 2) * 1.5, look: 0,
    };
  };
  mat.map = charTexture(specAt(0));
  return {
    group,
    update(_t, _mode, travelled) { mat.map = charTexture(specAt(travelled)); },
    faceCamera(camPos, holder) {
      const yaw = Math.atan2(camPos.x - holder.position.x, camPos.z - holder.position.z);
      group.rotation.y = yaw - holder.rotation.y;
    },
  };
}

const PASTEL = ['#ffe0a8', '#bfe4bb', '#ffccb3', '#d6c9f0', '#f5f1e2', '#b9e0f0', '#ffd2dd'];
const ROOFS = ['#b9503a', '#7f4530', '#3a6280', '#6d5280', '#a84a35'];

const ROOF_HOUSE = { x: 7.8, z: -1, w: 6, h: 3.55, d: 6 };

function makeSky(mode) {
  if (mode === 'dusk') {
    return canvasTexture(64, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#6673b8');
      g.addColorStop(0.55, '#c97e7a');
      g.addColorStop(0.8, '#f2a56b');
      g.addColorStop(1, '#ffd9a3');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }
  if (mode === 'night' || mode === 'space') {
    return canvasTexture(256, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, mode === 'space' ? '#040612' : '#0b1026');
      g.addColorStop(0.7, mode === 'space' ? '#101836' : '#1b264f');
      g.addColorStop(1, mode === 'space' ? '#1d2754' : '#2e3b68');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const rng = mulberry32(mode === 'space' ? 99 : 42);
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < (mode === 'space' ? 160 : 75); i++) {
        const r = 0.8 + rng() * 1.8;
        ctx.globalAlpha = 0.4 + rng() * 0.6;
        ctx.beginPath();
        ctx.arc(rng() * w, rng() * h * 0.78, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
  }
  if (mode === 'dawn') {
    return canvasTexture(64, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#7d8fd0');
      g.addColorStop(0.55, '#d9a37e');
      g.addColorStop(0.8, '#f7bd8a');
      g.addColorStop(1, '#ffd9a3');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }
  if (mode === 'redalert') {
    return canvasTexture(64, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#4f1116');
      g.addColorStop(0.55, '#a82b1d');
      g.addColorStop(1, '#ff7b3b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }
  return skyTexture();
}

export function buildTown(scene, seed = 7, theme = 'plaza', preset = {}, envOpts = {}) {
  const rng = mulberry32(seed);
  const root = new THREE.Group();
  scene.add(root);

  // registries for lighting-driven dressing (lit windows, lamp glow, ...)
  const windowMats = [];
  const bulbMats = [];
  const lampGlowMats = [];
  const lampLights = [];
  const skylineMats = [];

  const skies = {
    default: makeSky('morning'),
    dawn: makeSky('dawn'),
    dusk: makeSky('dusk'),
    night: makeSky('night'),
    space: makeSky('space'),
    redalert: makeSky('redalert'),
  };
  const pickSky = (l, th) => {
    if (l === 'night' || l === 'space' || l === 'redalert' || l === 'dusk' || l === 'dawn') return skies[l];
    if (th === 'dusk') return skies.dusk;
    return skies.default;
  };
  scene.background = pickSky(envOpts.lighting, theme);

  // --- ground & plaza zone -----------------------------------------------
  const plazaZone = new THREE.Group();
  root.add(plazaZone);
  const grassDefault = envOpts.palette === 'arctic' ? '#dcebf7'
    : envOpts.palette === 'autumn' ? '#9fa347'
    : envOpts.palette === 'neon' ? '#2c4a46' : '#79b457';
  const grassMat = new THREE.MeshLambertMaterial({ color: grassDefault });
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  root.add(grass);

  const paving = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d9d2c3';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c3bba9';
    ctx.lineWidth = 3;
    for (let i = 0; i <= w; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(120,112,98,${0.03 + rng() * 0.05})`;
      ctx.fillRect(rng() * w, rng() * h, 4 + rng() * 10, 4 + rng() * 10);
    }
  });
  paving.wrapS = paving.wrapT = THREE.RepeatWrapping;
  paving.repeat.set(6, 5);
  const plazaMat = new THREE.MeshLambertMaterial({ map: paving });
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), plazaMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.01, -2);
  plaza.receiveShadow = true;
  plazaZone.add(plaza);

  const lavaTex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ff4d00';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#ffcc33' : '#7a190a';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 10 + rng() * 24, 6 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  lavaTex.wrapS = lavaTex.wrapT = THREE.RepeatWrapping;
  lavaTex.repeat.set(16, 16);
  const lavaMat = new THREE.MeshStandardMaterial({
    map: lavaTex,
    emissive: new THREE.Color('#ff5500'),
    emissiveMap: lavaTex,
    emissiveIntensity: 0.9,
    roughness: 0.65,
  });
  const lavaOverlay = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), lavaMat);
  lavaOverlay.rotation.x = -Math.PI / 2;
  lavaOverlay.position.y = 0.055;
  lavaOverlay.visible = false;
  root.add(lavaOverlay);

  const waterMat = new THREE.MeshStandardMaterial({
    color: '#2d8be6',
    emissive: '#0c3a6e',
    emissiveIntensity: 0.35,
    roughness: 0.25,
    transparent: true,
    opacity: 0.88,
  });
  const waterOverlay = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), waterMat);
  waterOverlay.rotation.x = -Math.PI / 2;
  waterOverlay.position.y = 0.08;
  waterOverlay.visible = false;
  root.add(waterOverlay);

  const roadMat = new THREE.MeshLambertMaterial({ color: '#4f525b' });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(110, 9), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, -13.5);
  road.receiveShadow = true;
  plazaZone.add(road);

  for (let x = -52; x < 52; x += 7) {
    plazaZone.add(box(4, 0.02, 0.34, '#efe9d8', x, 0.045, -13.5, { cast: false, receive: false }));
  }
  for (const z of [-8.7, -18.3]) {
    plazaZone.add(box(110, 0.22, 1.7, '#cec7b7', 0, 0.11, z));
  }

  // --- houses -------------------------------------------------------------
  const plazaBuildings = [];
  function house(x, z, w, h, d, roofColor, bodyColor, rotY = 0, detail = true) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    g.add(box(w, h, d, bodyColor, 0, h / 2, 0));
    const rf = prism(w * 1.14, h * 0.5, d * 1.14, roofColor);
    rf.position.y = h;
    rf.castShadow = true;
    g.add(rf);

    if (detail) {
      g.add(box(w * 0.19, h * 0.44, 0.12, '#6b4a33', 0, h * 0.22, d / 2 + 0.04));
      g.add(box(w * 0.26, h * 0.48, 0.06, '#faf7ee', 0, h * 0.22, d / 2 + 0.02, { cast: false }));
      const glass = new THREE.MeshLambertMaterial({ color: '#7fc6e8', emissive: '#1d4a63', emissiveIntensity: 0.25 });
      windowMats.push(glass);
      for (const sx of [-1, 1]) {
        g.add(box(w * 0.24, h * 0.26, 0.06, '#faf7ee', sx * w * 0.3, h * 0.66, d / 2 + 0.02, { cast: false }));
        const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.18, h * 0.18), glass);
        win.position.set(sx * w * 0.3, h * 0.66, d / 2 + 0.06);
        g.add(win);
      }
      g.add(box(w * 0.1, h * 0.46, d * 0.1, '#a8564a', w * 0.3, h + h * 0.32, -d * 0.22));
      // awning strips so the walls are not flat colour
      g.add(box(w * 0.62, 0.14, 0.5, '#f4ede0', 0, h * 0.52, d / 2 + 0.22));
    }
    plazaZone.add(g);
    plazaBuildings.push(g);
    return g;
  }

  // close houses that frame the plaza
  house(-14.5, -2.5, 9, 7.2, 9, ROOFS[0], PASTEL[0], 0.16);
  house(16, -1.5, 8.5, 6.4, 9, ROOFS[3], PASTEL[3], -0.12);
  // back row along the road
  const back = [
    [-19, -21, 9, 6.4, 8], [-9, -22, 8, 5.6, 7], [0.5, -23, 8.5, 7, 7.5],
    [10, -21.5, 9, 5.8, 8], [20, -20, 8, 5.2, 7],
  ];
  back.forEach(([x, z, w, h, d], i) => house(x, z, w, h, d, ROOFS[i % ROOFS.length], PASTEL[(i + 2) % PASTEL.length], (rng() - 0.5) * 0.14));
  for (let i = 0; i < 8; i++) {
    house(-52 + i * 14 + rng() * 4, -32 - rng() * 8, 9, 6 + rng() * 3, 8, ROOFS[i % ROOFS.length], '#e7e1d4', 0, false);
  }

  // --- the low building Neo stands on -------------------------------------
  const roofHouse = new THREE.Group();
  roofHouse.position.set(ROOF_HOUSE.x, 0, ROOF_HOUSE.z);
  const RH = ROOF_HOUSE;
  roofHouse.add(box(RH.w, RH.h, RH.d, '#f3dcbc', 0, RH.h / 2, 0));
  roofHouse.add(box(RH.w + 0.35, 0.3, RH.d + 0.35, '#c9705a', 0, RH.h + 0.05, 0));
  roofHouse.add(box(RH.w - 0.2, 0.12, RH.d - 0.2, '#d8cbb4', 0, RH.h + 0.22, 0, { cast: false }));
  // trim + door + window so it reads as a building from below
  roofHouse.add(box(RH.w * 0.2, 2.1, 0.12, '#6b4a33', -RH.w * 0.22, 1.05, RH.d / 2 + 0.03));
  roofHouse.add(box(1.5, 1.2, 0.12, '#8fd4ef', RH.w * 0.22, 2.1, RH.d / 2 + 0.03));
  roofHouse.add(box(RH.w * 0.86, 0.16, 0.5, '#e8dcc6', 0, 0.45, RH.d / 2 + 0.2));
  roofHouse.add(box(RH.w + 0.4, 0.18, RH.d + 0.4, '#e8dcc6', 0, 0.09, 0, { cast: false }));
  plazaZone.add(roofHouse);
  plazaBuildings.push(roofHouse);

  // --- archway sign -------------------------------------------------------
  const arch = new THREE.Group();
  arch.position.set(0, 0, -10.2);
  for (const sx of [-1, 1]) {
    arch.add(box(0.8, 5.4, 0.8, '#f2e8d2', sx * 4.1, 2.7, 0));
    arch.add(box(1.05, 0.32, 1.05, '#d8c8a8', sx * 4.1, 5.25, 0));
    arch.add(box(1.05, 0.3, 1.05, '#d8c8a8', sx * 4.1, 0.15, 0));
  }
  const signLabel = String(envOpts.signText || 'IN THIS TOWN').toUpperCase().slice(0, 18);
  const boardTex = signTexture([signLabel], {
    width: 1024,
    height: 232,
    font: signLabel.length > 13 ? '92px Anton' : '118px Anton',
    bg: '#f7efdc',
    fg: '#2a2118',
  });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 1.9, 0.36),
    [
      new THREE.MeshLambertMaterial({ color: '#f7efdc' }),
      new THREE.MeshLambertMaterial({ color: '#f7efdc' }),
      new THREE.MeshLambertMaterial({ color: '#f7efdc' }),
      new THREE.MeshLambertMaterial({ color: '#f7efdc' }),
      new THREE.MeshLambertMaterial({ map: boardTex }),
      new THREE.MeshLambertMaterial({ color: '#f7efdc' }),
    ]
  );
  board.position.set(0, 4.1, 0);
  board.castShadow = true;
  arch.add(board);
  plazaZone.add(arch);

  const trees = [];
  const flags = [];
  const birds = [];

  // --- trees, lamps, benches, bushes --------------------------------------
  function tree(x, z, s = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 2.4, 7), new THREE.MeshLambertMaterial({ color: '#8b6142' }));
    trunk.position.y = 1.2;
    trunk.castShadow = true;
    g.add(trunk);
    const leaf = new THREE.MeshLambertMaterial({ color: '#4f9c48' });
    const leaf2 = new THREE.MeshLambertMaterial({ color: '#62b356' });
    for (let i = 0; i < 3; i++) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1.7 - i * 0.28, 8, 6), i % 2 ? leaf2 : leaf);
      ball.position.set((rng() - 0.5) * 0.7, 2.8 + i * 1.0, (rng() - 0.5) * 0.7);
      ball.castShadow = true;
      g.add(ball);
    }
    g.scale.setScalar(s);
    plazaZone.add(g);
    trees.push(g);
    return g;
  }
  [[-8.5, -6.5, 1.05], [8.5, -6.8, 1.0], [-19, 3, 1.15], [17.5, 3.5, 1.1], [-4.5, 6.8, 0.9]].forEach(([x, z, s]) => tree(x, z, s));

  const plazaFurniture = new THREE.Group();
  plazaZone.add(plazaFurniture);

  function lamp(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.2, 6), new THREE.MeshLambertMaterial({ color: '#3d4450' }));
    pole.position.y = 2.1;
    pole.castShadow = true;
    g.add(pole);
    g.add(box(0.9, 0.12, 0.12, '#3d4450', 0.4, 4.15, 0));
    const bulbMat = new THREE.MeshLambertMaterial({ color: '#fff6cf', emissive: '#ffe9a8', emissiveIntensity: theme === 'dusk' ? 2.0 : 0.6 });
    bulbMats.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulbMat);
    bulb.position.set(0.8, 4.0, 0);
    g.add(bulb);
    const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: '#ffcf8a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    lampGlowMats.push(glowMat);
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(2.4, 2.4, 1);
    glow.position.set(0.8, 4.0, 0);
    g.add(glow);
    plazaFurniture.add(g);
  }
  const glowTex = canvasTexture(128, 128, (ctx, w, h) => {
    const gr = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, w, h);
  });
  lamp(-5.2, 2.6); lamp(5.2, 3.4); lamp(-11.5, -7.5); lamp(11.5, -7.5);
  // real light pools under the two plaza lamps when it gets dark
  for (const [lx, lz] of [[-4.4, 2.6], [6.0, 3.4]]) {
    const pl = new THREE.PointLight('#ffd9a0', 0, 20, 2);
    pl.position.set(lx, 4.0, lz);
    plazaFurniture.add(pl);
    lampLights.push(pl);
  }

  function bench(x, z, rot) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    const wood = new THREE.MeshLambertMaterial({ color: '#b1764c' });
    g.add(box(2, 0.12, 0.7, '#b1764c', 0, 0.55, 0, { material: wood }));
    g.add(box(2, 0.55, 0.12, '#b1764c', 0, 0.85, -0.3, { material: wood }));
    for (const sx of [-1, 1]) g.add(box(0.12, 0.55, 0.6, '#4a4f58', sx * 0.85, 0.28, 0));
    plazaFurniture.add(g);
  }
  bench(-3.4, 1.4, 0.1); bench(2.6, 1.2, -0.15);

  function bush(x, z, s = 1) {
    const g = new THREE.Group();
    const m = new THREE.MeshLambertMaterial({ color: '#489544' });
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.55 - i * 0.08, 7, 5), m);
      b.position.set((i - 1) * 0.55, 0.4 + i * 0.12, (rng() - 0.5) * 0.3);
      b.castShadow = true;
      g.add(b);
    }
    g.position.set(x, 0, z);
    g.scale.setScalar(s);
    plazaFurniture.add(g);
  }
  [[-4.6, -7.2], [4.4, -7.6], [-10, 5], [13.5, 3.4], [-6.2, 3.2]].forEach(([x, z]) => bush(x, z, 0.9 + rng() * 0.3));

  // small planters near the action, so the foreground is not bare pavement
  for (const [x, z] of [[-2.4, -1.4], [2.2, -0.6], [-4.2, 2.4]]) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.add(box(1.1, 0.55, 1.1, '#c8875d', 0, 0.28, 0));
    const m = new THREE.MeshLambertMaterial({ color: '#4f9c48' });
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.26, 6, 5), m);
      b.position.set((rng() - 0.5) * 0.6, 0.62 + rng() * 0.12, (rng() - 0.5) * 0.6);
      g.add(b);
    }
    plazaFurniture.add(g);
  }


  // --- per-story environment dressing -------------------------------------
  // The town re-dresses itself for the episode: market stalls for sharing tales,
  // bunting for a shouting-at-noon festival, string lights for a hushed dusk.
  function stripeTexture(a, b) {
    return canvasTexture(128, 64, (ctx, w, h) => {
      for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? a : b; ctx.fillRect((w / 8) * i, 0, w / 8, h); }
    });
  }
  function stall(x, z, rotY, c1, c2) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    for (const [px, pz] of [[-1.15, -0.7], [1.15, -0.7], [-1.15, 0.7], [1.15, 0.7]])
      g.add(box(0.14, 2.3, 0.14, '#8b6142', px, 1.15, pz));
    g.add(box(2.6, 0.14, 1.7, '#a9764f', 0, 1.0, 0));
    g.add(box(2.6, 0.5, 1.6, '#96683f', 0, 0.55, 0));
    const awn = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.1, 2.1),
      new THREE.MeshLambertMaterial({ map: stripeTexture(c1, c2) }));
    awn.position.set(0, 2.45, 0.15);
    awn.rotation.x = -0.32;
    awn.castShadow = true;
    g.add(awn);
    // crates of round fruit on the counter
    for (const cx of [-0.75, 0.1, 0.85]) {
      g.add(box(0.62, 0.3, 0.5, '#b98a5a', cx, 1.22, 0.35));
      for (let i = 0; i < 5; i++) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6),
          new THREE.MeshLambertMaterial({ color: ['#e8862e', '#d63b3b', '#7fb069'][(i + Math.round(cx * 10)) % 3 < 0 ? 0 : (i + Math.abs(Math.round(cx * 10))) % 3] }));
        f.position.set(cx - 0.18 + (i % 3) * 0.18, 1.42, 0.28 + Math.floor(i / 3) * 0.18);
        f.castShadow = true;
        g.add(f);
      }
    }
    plazaZone.add(g);
    return g;
  }
  function triangleFlag(color) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.19, 0, 0, 0.19, 0, 0, 0, -0.44, 0], 3));
    geo.setIndex([0, 1, 2]);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
    m.castShadow = false;
    return m;
  }
  function bunting(x1, y1, z1, x2, y2, z2, sag, n) {
    const cols = ['#e8574b', '#f6b73c', '#4fae62', '#3f8fd2', '#9b7bd4', '#ef7aa5'];
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const f = triangleFlag(cols[i % cols.length]);
      f.position.set(lerp(x1, x2, u), lerp(y1, y2, u) - Math.sin(u * Math.PI) * sag, lerp(z1, z2, u));
      plazaZone.add(f);
      flags.push({ o: f, ph: i * 0.7, amp: 0.22 });
    }
  }
  function bulbString(x1, y1, z1, x2, y2, z2, sag, n) {
    const mat = new THREE.MeshLambertMaterial({ color: '#ffe9bb', emissive: '#ffcf8a', emissiveIntensity: 1.8 });
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat);
      b.position.set(lerp(x1, x2, u), lerp(y1, y2, u) - Math.sin(u * Math.PI) * sag - 0.08, lerp(z1, z2, u));
      plazaZone.add(b);
    }
  }
  function crates(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.add(box(1.1, 1.1, 1.1, '#b98a5a', 0, 0.55, 0));
    g.add(box(0.9, 0.9, 0.9, '#a87c50', 0.35, 1.55, 0.1));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 10),
      new THREE.MeshLambertMaterial({ color: '#96683f' }));
    barrel.position.set(1.15, 0.5, 0.3);
    barrel.castShadow = true;
    g.add(barrel);
    plazaZone.add(g);
  }
  if (theme === 'market') {
    stall(-4.9, 1.0, Math.PI / 2 - 0.3, '#e8574b', '#f7efdc');
    stall(-4.9, -3.4, Math.PI / 2 - 0.15, '#3f8fd2', '#f7efdc');
    stall(4.9, 0.6, -Math.PI / 2 + 0.3, '#4fae62', '#f7efdc');
    stall(4.9, -3.8, -Math.PI / 2 + 0.15, '#f6b73c', '#f7efdc');
  } else if (theme === 'festival') {
    bunting(-5, 4.9, -4.6, 5, 4.9, -4.6, 0.5, 11);
    bunting(-4.1, 5.6, -9.8, 4.1, 5.6, -9.8, 0.35, 9);
    bulbString(-4.1, 5.4, -9.8, 4.1, 5.4, -9.8, 0.4, 9);
  } else if (theme === 'dusk') {
    bulbString(-4.1, 5.5, -9.8, 4.1, 5.5, -9.8, 0.45, 9);
    bulbString(-5, 4.7, -4.6, 5, 4.7, -4.6, 0.45, 11);
    crates(-5.8, -5.2);
  } else if (theme === 'tower') {
    // Rich stacked mansion tower on the left + tiny wooden shacks on the right
    for (let lvl = 0; lvl < 6; lvl++) {
      const y = lvl * 2.8;
      const towerUnit = new THREE.Group();
      towerUnit.position.set(-10.5, y, -3.5);
      towerUnit.add(box(5.6, 2.7, 5.4, lvl % 2 ? '#fff4d4' : '#f9e3a4', 0, 1.35, 0));
      towerUnit.add(box(5.9, 0.22, 5.7, '#e2a929', 0, 2.7, 0));
      for (const wx of [-1.4, 0, 1.4]) {
        towerUnit.add(box(0.85, 1.0, 0.08, '#8be0ff', wx, 1.45, 2.72));
      }
      plazaZone.add(towerUnit);
      plazaBuildings.push(towerUnit);
    }
    crates(6.2, -5.4);
  } else if (theme === 'shacks') {
    for (const [sx, sz] of [[-5.6, 1.5], [-6.8, -2.5], [5.8, 1.8]]) {
      const s = new THREE.Group();
      s.position.set(sx, 0, sz);
      s.add(box(2.0, 1.5, 1.8, '#9c6e46', 0, 0.75, 0));
      const rf = prism(2.2, 0.7, 2.0, '#6e492e');
      rf.position.y = 1.5;
      s.add(rf);
      plazaZone.add(s);
      plazaBuildings.push(s);
    }
  } else {
    crates(-6.0, 3.4);
    crates(6.2, -5.4);
  }

  // --- outdoor horizon (birds, clouds, distant hills) ---------------------
  const outdoorDecor = new THREE.Group();
  root.add(outdoorDecor);

  // --- distant skyline silhouette (depth behind the back row) -------------
  const facadeTex = canvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#55627f';
    ctx.fillRect(0, 0, w, h);
    const frng = mulberry32(seed * 31 + 7);
    for (let wy = 12; wy < h - 16; wy += 26) {
      for (let wx = 12; wx < w - 16; wx += 26) {
        const lit = frng() < 0.38;
        ctx.fillStyle = lit ? '#ffca7a' : '#33405c';
        ctx.fillRect(wx, wy, 15, 19);
      }
    }
  });
  facadeTex.wrapS = facadeTex.wrapT = THREE.RepeatWrapping;
  for (let i = 0; i < 15; i++) {
    const bw = 9 + rng() * 6;
    const bh = 11 + rng() * 17;
    const bmat = new THREE.MeshLambertMaterial({ map: facadeTex });
    skylineMats.push(bmat);
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 8), bmat);
    b.position.set(-98 + i * 14 + rng() * 6, bh / 2 - 0.5, -64 - rng() * 20);
    outdoorDecor.add(b);
  }
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group();
    const bodyM = new THREE.MeshLambertMaterial({ color: '#40506b' });
    const bd = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.16), bodyM);
    b.add(bd);
    const wings = [];
    for (const s of [-1, 1]) {
      const piv = new THREE.Group();
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.05, 0.05), bodyM);
      w.position.x = s * 0.45;
      piv.add(w);
      b.add(piv);
      wings.push({ piv, s });
    }
    b.scale.setScalar(1.5);
    b.userData = { baseX: -55 + i * 38, y: 11 + i * 2, z: -17 - i * 4, speed: 2.2 + i * 0.5, wings, ph: i * 2.1 };
    outdoorDecor.add(b);
    birds.push(b);
  }

  // --- clouds -------------------------------------------------------------
  const clouds = [];
  const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#eaf4ff', emissiveIntensity: 0.4 });
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const n = 3 + Math.floor(rng() * 3);
    for (let j = 0; j < n; j++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(1.5 + rng() * 1.4, 8, 6), cloudMat);
      b.position.set((j - n / 2) * 2.3 + rng(), rng() * 0.9, rng() * 1.5);
      b.scale.y = 0.6;
      g.add(b);
    }
    g.position.set(-50 + rng() * 100, 18 + rng() * 10, -50 + rng() * 26);
    g.userData.baseX = g.position.x;
    g.userData.speed = 0.25 + rng() * 0.3;
    outdoorDecor.add(g);
    clouds.push(g);
  }

  // --- distant hills ------------------------------------------------------
  const hillMat = new THREE.MeshLambertMaterial({ color: '#6fae66' });
  for (let i = 0; i < 7; i++) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(16 + rng() * 10, 12, 8), hillMat);
    h.position.set(-90 + i * 30 + rng() * 12, -9 - rng() * 4, -86 - rng() * 20);
    h.scale.y = 0.5;
    outdoorDecor.add(h);
  }

  // --- passing cars along the back road -----------------------------------
  const carsGroup = new THREE.Group();
  root.add(carsGroup);
  const cars = [];
  const carColors = ['#ef4444', '#3b82f6', '#f59e0b', '#10b981'];
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Group();
    const col = carColors[(i + Math.floor(rng() * 4)) % carColors.length];
    c.add(box(2.8, 0.75, 1.5, col, 0, 0.55, 0));
    c.add(box(1.5, 0.55, 1.35, '#f3f4f6', -0.1, 1.15, 0));
    for (const wx of [-0.9, 0.9]) {
      for (const wz of [-0.75, 0.75]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 10), new THREE.MeshLambertMaterial({ color: '#1f2937' }));
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.28, wz);
        c.add(w);
      }
    }
    const dir = i % 2 === 0 ? 1 : -1;
    c.rotation.y = dir > 0 ? 0 : Math.PI;
    c.userData = { baseX: -35 + i * 28, z: dir > 0 ? -12.0 : -15.0, speed: dir * (4.2 + rng() * 2.5) };
    c.position.set(c.userData.baseX, 0, c.userData.z);
    carsGroup.add(c);
    cars.push(c);
  }

  // --- living background townsfolk (NPCs) ---------------------------------
  const extrasGroup = new THREE.Group();
  root.add(extrasGroup);
  const extras = [];
  const npcSkins = ['#f6c9a0', '#e0a97c', '#b98159', '#8d5a3b'];
  const npcShirts = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];
  const npcHair = ['spiky', 'bob', 'cap', 'bun', 'curly', 'short', 'hood'];
  for (let i = 0; i < 5; i++) {
    const av = makeNpc({
      skin: npcSkins[(i + Math.floor(rng() * 4)) % npcSkins.length],
      shirt: npcShirts[(i + Math.floor(rng() * 6)) % npcShirts.length],
      pants: '#2b2f3a',
      hair: '#2a1d17',
      hairStyle: npcHair[(i + Math.floor(rng() * 7)) % npcHair.length],
      face: 'smile',
      height: 0.92 + rng() * 0.15,
    });
    const holder = new THREE.Group();
    holder.add(av.group);
    const zLane = i % 2 === 0 ? -8.6 : -18.2;
    const dir = i % 2 === 0 ? 1 : -1;
    holder.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    holder.userData = { baseX: -22 + i * 11, z: zLane, speed: dir * (1.2 + rng() * 0.7), av, phase: i * 1.7 };
    holder.position.set(holder.userData.baseX, 0.22, zLane);
    extrasGroup.add(holder);
    extras.push(holder);
  }

  // --- multi-world zones (suburb, city, park, school, diner, floating, room, alley) ---
  const { zones, scalableBuildings } = buildWorldZones({ rng, theme, envOpts, cars, trees, flags });
  for (const z of Object.values(zones)) root.add(z);
  zones.plaza = plazaZone;
  scalableBuildings.push(...plazaBuildings);

  // --- custom story structures (built procedurally per script) ------------
  const structuresGroup = new THREE.Group();
  root.add(structuresGroup);
  const structures = {};
  const structureDefaults = {};
  if (Array.isArray(envOpts.structures)) {
    for (const spec of envOpts.structures) {
      if (!spec || !spec.name) continue;
      const g = buildCustomModel(spec);
      const sc = Number.isFinite(spec.scale) ? spec.scale : 1;
      g.position.set(spec.x || 0, spec.y || 0, spec.z || -4);
      if (Number.isFinite(spec.rotY)) g.rotation.y = spec.rotY;
      g.scale.setScalar(sc);
      g.visible = spec.visible !== false;
      structuresGroup.add(g);
      structures[spec.name] = g;
      structureDefaults[spec.name] = { p: g.position.clone(), r: g.rotation.clone(), s: g.scale.clone(), show: g.visible };
      if (!spec.fixed) scalableBuildings.push(g);
    }
  }

  // --- story props --------------------------------------------------------
  const props = createBuiltinProps(RH, envOpts.models || []);
  for (const obj of Object.values(props)) root.add(obj);

  const defaults = {};
  for (const [name, obj] of Object.entries(props)) {
    defaults[name] = {
      p: obj.position.clone(),
      r: obj.rotation.clone(),
      s: obj.scale.clone(),
      show: obj.visible,
    };
  }

  function resetProps() {
    for (const [name, obj] of Object.entries(props)) {
      obj.position.copy(defaults[name].p);
      obj.rotation.copy(defaults[name].r);
      obj.scale.copy(defaults[name].s);
      obj.visible = defaults[name].show;
    }
    for (const [name, obj] of Object.entries(structures)) {
      obj.position.copy(structureDefaults[name].p);
      obj.rotation.copy(structureDefaults[name].r);
      obj.scale.copy(structureDefaults[name].s);
      obj.visible = structureDefaults[name].show;
    }
  }

  let curGround = envOpts.groundMode || 'paving';
  let curLighting = envOpts.lighting || 'morning';
  let curPlace = envOpts.place || 'plaza';
  let curBuildingScale = 1;
  function setBuildingScale(s = 1) {
    const val = Number.isFinite(s) ? Math.max(0.05, Math.min(3.0, s)) : 1;
    if (Math.abs(val - curBuildingScale) < 1e-4) return;
    curBuildingScale = val;
    for (const b of scalableBuildings) b.scale.setScalar(val);
  }
  function applyGround(mode) {
    curGround = mode || 'paving';
    lavaOverlay.visible = curGround === 'lava';
    waterOverlay.visible = curGround === 'water';
    if (curGround === 'gold') {
      grassMat.color.set('#d4a72c');
      plazaMat.color.set('#ffd95e');
      plazaMat.map = null;
    } else if (curGround === 'void') {
      grassMat.color.set('#14192e');
      plazaMat.color.set('#222a4a');
      plazaMat.map = null;
    } else {
      grassMat.color.set(grassDefault);
      plazaMat.color.set('#ffffff');
      plazaMat.map = paving;
    }
    plazaMat.needsUpdate = true;
  }
  function applyPlace(place) {
    curPlace = zones[place] ? place : 'plaza';
    for (const [name, z] of Object.entries(zones)) {
      z.visible = name === curPlace;
    }
    const isIndoor = ['room', 'school', 'diner', 'alley', 'vault', 'precinct', 'prison', 'museum', 'courtroom'].includes(curPlace);
    const hasCars = curPlace === 'plaza' || curPlace === 'city' || curPlace === 'suburb';
    grass.visible = !isIndoor && curPlace !== 'floating' && curPlace !== 'cabin';
    outdoorDecor.visible = !isIndoor;
    carsGroup.visible = hasCars && curLighting !== 'space';
    carsGroup.position.z = curPlace === 'suburb' ? 4.5 : (curPlace === 'city' ? 2.5 : 0);
    extrasGroup.visible = (curPlace === 'plaza' || curPlace === 'city' || curPlace === 'suburb' || curPlace === 'park') && curLighting !== 'space';
  }
  const FOG_COL = {
    dawn: '#E8C9A8', morning: '#cfe8f5', noon: '#d8eef7', afternoon: '#f2ddba', dusk: '#e8a37e',
    night: '#141c38', space: '#0a0f24', redalert: '#7a2a1c',
  };
  // lighting/place-driven dressing: fog, lit windows, lamp pools, skyline tint
  function applyAtmosphere(lt, pl) {
    const isIndoor = ['room', 'school', 'diner', 'alley', 'vault', 'precinct', 'prison', 'museum', 'courtroom'].includes(pl);
    scene.fog = isIndoor || pl === 'floating' ? null : new THREE.Fog(FOG_COL[lt] || FOG_COL.morning, 48, 165);
    const litwarm = lt === 'night' || lt === 'dusk' || lt === 'dawn' || lt === 'space' || lt === 'redalert';
    for (const m of windowMats) {
      m.emissive.set(litwarm ? '#ffb45e' : '#1d4a63');
      m.emissiveIntensity = lt === 'night' ? 1.1 : lt === 'dusk' ? 0.7 : lt === 'dawn' ? 0.45 : litwarm ? 0.55 : 0.25;
    }
    const bulbI = lt === 'night' ? 2.4 : lt === 'dusk' ? 1.7 : lt === 'dawn' ? 1.1 : lt === 'redalert' ? 1.3 : lt === 'space' ? 0.9 : 0.5;
    for (const m of bulbMats) m.emissiveIntensity = bulbI;
    const glowO = lt === 'night' ? 0.5 : lt === 'dusk' ? 0.34 : lt === 'dawn' ? 0.18 : lt === 'redalert' ? 0.24 : lt === 'space' ? 0.14 : 0.04;
    for (const m of lampGlowMats) m.opacity = glowO;
    const poolI = lt === 'night' ? 26 : lt === 'dusk' ? 13 : lt === 'dawn' ? 4 : lt === 'redalert' ? 7 : lt === 'space' ? 4 : 0;
    for (const l of lampLights) l.intensity = isIndoor ? 0 : poolI;
    const skyCol = lt === 'night' ? '#5b6f9e' : lt === 'space' ? '#3c4a78' : lt === 'dusk' ? '#c99b7d' : lt === 'dawn' ? '#e8b48c' : lt === 'redalert' ? '#a86a58' : '#ffffff';
    for (const m of skylineMats) m.color.set(skyCol);
  }
  function setEnv(next = {}) {
    const gm = next.groundMode || envOpts.groundMode || 'paving';
    const lt = next.lighting || envOpts.lighting || 'morning';
    const pl = next.place || envOpts.place || 'plaza';
    const bs = Number.isFinite(next.buildingScale) ? next.buildingScale : 1;
    if (gm !== curGround) applyGround(gm);
    let atmosphereDirty = false;
    if (lt !== curLighting) {
      curLighting = lt;
      scene.background = pickSky(lt, theme);
      atmosphereDirty = true;
    }
    if (pl !== curPlace) { applyPlace(pl); atmosphereDirty = true; }
    if (atmosphereDirty) applyAtmosphere(curLighting, curPlace);
    setBuildingScale(bs);
  }
  applyGround(curGround);
  applyPlace(curPlace);
  applyAtmosphere(curLighting, curPlace);

  function update(t, camPos = null) {
    for (const c of clouds) {
      c.position.x = ((((c.userData.baseX + t * c.userData.speed + 50) % 100) + 100) % 100) - 50;
    }
    for (const c of cars) {
      const u = c.userData;
      c.position.x = ((((u.baseX + t * u.speed + 55) % 110) + 110) % 110) - 55;
    }
    for (const h of extras) {
      const u = h.userData;
      h.position.x = ((((u.baseX + t * u.speed + 40) % 80) + 80) % 80) - 40;
      // gait phase = distance travelled, matching the story actors
      u.av.update(t, 'walk', u.phase * 3 + t * Math.abs(u.speed), false, 1);
      if (camPos) u.av.faceCamera(camPos, h);
    }
    trees.forEach((g, i) => {
      g.rotation.z = Math.sin(t * 1.2 + i * 1.7) * 0.02;
      g.rotation.x = Math.cos(t * 0.9 + i * 2.3) * 0.012;
    });
    for (const f of flags) f.o.rotation.z = Math.sin(t * 2.3 + f.ph) * f.amp;
    for (const b of birds) {
      const u = b.userData;
      b.position.set(((((u.baseX + t * u.speed + 60) % 120) + 120) % 120) - 60, u.y + Math.sin(t * 0.7 + u.ph) * 0.5, u.z);
      const flap = 0.55 + Math.sin(t * 9 + u.ph) * 0.5;
      for (const w of u.wings) w.piv.rotation.z = w.s * flap;
    }
    if (lavaOverlay.visible) {
      lavaTex.offset.x = t * 0.04;
      lavaTex.offset.y = Math.sin(t * 0.5) * 0.02;
      lavaMat.emissiveIntensity = 0.8 + Math.sin(t * 4) * 0.25;
    }
    if (waterOverlay.visible) {
      waterOverlay.position.y = 0.08 + Math.sin(t * 2.4) * 0.025;
    }
  }

  const lampPoints = [[-5.2, 2.6], [5.2, 3.4], [-11.5, -7.5], [11.5, -7.5]].map(([x, z]) => ({ pos: [x + 0.8, 4.0, z], col: '#ffd9a0' }));
  return { root, props, structures, resetProps, update, setEnv, setBuildingScale, roof: RH, lampPoints };
}
