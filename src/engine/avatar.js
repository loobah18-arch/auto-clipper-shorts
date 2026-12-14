import * as THREE from 'three';
import { canvasTexture, fabricTexture, addOutline, box, rbox, lerp, clamp } from './util.js';

// Fast Lambert shading for CPU headless WebGL (SwiftShader / llvmpipe) — keeps outlines crisp at ~2x speed.
const std = (c, opts = {}) => new THREE.MeshLambertMaterial({
  color: opts.map ? 0xffffff : new THREE.Color(c),
  map: opts.map || null,
});

const SKIN_DEFAULT = '#f3c9a4';

function drawFace(expr, blink = false, talk = 0) {
  return canvasTexture(256, 256, (ctx, w) => {
    ctx.clearRect(0, 0, w, w);
    ctx.fillStyle = '#241a12';
    ctx.strokeStyle = '#241a12';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const eye = (x, y, rx, ry) => {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    const brow = (x1, y1, x2, y2) => {
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    if (blink) {
      ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(66, 120); ctx.quadraticCurveTo(84, 130, 102, 120); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(154, 120); ctx.quadraticCurveTo(172, 130, 190, 120); ctx.stroke();
    } else {
      // Soft cheek warmth + subtle iris ring & nose shadow so faces read richly in close-ups
      ctx.fillStyle = 'rgba(244, 114, 114, 0.30)';
      ctx.beginPath(); ctx.ellipse(54, 154, 19, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(202, 154, 19, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(130, 74, 48, 0.22)';
      ctx.beginPath(); ctx.ellipse(128, 152, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1d1612';
      eye(84, 120, 19, 25);
      eye(172, 120, 19, 25);
      ctx.strokeStyle = 'rgba(120, 175, 255, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(84, 122, 12, 16, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(172, 122, 12, 16, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(77, 109, 7, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(165, 109, 7, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(90, 129, 3.0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(178, 129, 3.0, 0, 7); ctx.fill();
      ctx.fillStyle = '#241a12';
    }

    if (expr === 'angry') {
      brow(58, 82, 108, 98);
      brow(198, 82, 148, 98);
    } else if (expr === 'smug' || expr === 'smirk') {
      brow(58, 92, 106, 86);
      brow(150, 96, 196, 94);
    } else if (expr === 'scared' || expr === 'sweat' || expr === 'shock') {
      brow(58, 92, 104, 78);
      brow(198, 92, 152, 78);
    } else if (expr === 'flat' || expr === 'deadpan') {
      brow(60, 94, 106, 94);
      brow(150, 94, 196, 94);
    } else {
      // Friendly arched brows so foreheads stay balanced in close-ups
      brow(60, 88, 104, 82);
      brow(196, 88, 152, 82);
    }
    if (expr === 'sweat') {
      ctx.fillStyle = '#60c7ff';
      ctx.beginPath();
      ctx.ellipse(208, 72, 10, 16, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#241a12';
    }

    if (talk > 0) {
      // open mouth, teeth on top: enough to read as talking at short-video size
      const h = 8 + talk * 18;
      ctx.beginPath();
      ctx.ellipse(128, 184, 30, h, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f7f3e8';
      ctx.beginPath();
      ctx.ellipse(128, 184 - h * 0.6, 22, 4 + talk * 3, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    switch (expr) {
      case 'angry':
        ctx.lineWidth = 13;
        ctx.beginPath(); ctx.arc(128, 196, 34, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
        break;
      case 'shock':
      case 'scared':
        ctx.beginPath(); ctx.ellipse(128, 196, 20, 26, 0, 0, 7); ctx.fill();
        break;
      case 'grin':
        ctx.beginPath();
        ctx.moveTo(88, 172);
        ctx.quadraticCurveTo(128, 232, 168, 172);
        ctx.quadraticCurveTo(128, 196, 88, 172);
        ctx.fill();
        break;
      case 'flat':
      case 'deadpan':
        ctx.lineWidth = 12;
        ctx.beginPath(); ctx.moveTo(100, 190); ctx.lineTo(156, 190); ctx.stroke();
        break;
      case 'sweat':
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(96, 194);
        ctx.quadraticCurveTo(112, 182, 128, 194);
        ctx.quadraticCurveTo(144, 204, 160, 190);
        ctx.stroke();
        break;
      case 'smug':
      case 'smirk':
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(96, 188);
        ctx.quadraticCurveTo(132, 214, 166, 180);
        ctx.stroke();
        break;
      default: // smile
        ctx.lineWidth = 13;
        ctx.beginPath(); ctx.arc(128, 168, 40, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke();
    }
  });
}

const HAIR = {
  spiky(g, color) {
    const m = std(color);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.7), m);
    top.position.y = 0.4;
    g.add(top);
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 4), m);
      s.position.set(-0.24 + i * 0.12, 0.58, i % 2 ? 0.12 : -0.1);
      s.rotation.z = (i - 2) * 0.18;
      g.add(s);
    }
  },
  cap(g, color) {
    const m = std(color);
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.39, 0.16, 16), m);
    dome.position.y = 0.32;
    g.add(dome);
    const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), m);
    topCap.scale.y = 0.42;
    topCap.position.y = 0.39;
    g.add(topCap);
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), std('#4b5563'));
    btn.position.y = 0.54;
    g.add(btn);
    const brim = rbox(0.58, 0.055, 0.34, color, 0, 0.26, 0.38, { material: m });
    brim.rotation.x = 0.08;
    g.add(brim);
  },
  beanie(g, color) {
    const m = std(color || '#e8574b');
    const cuff = rbox(0.72, 0.14, 0.72, color || '#e8574b', 0, 0.28, 0, { material: m });
    g.add(cuff);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), m);
    dome.scale.y = 0.7;
    dome.position.y = 0.42;
    g.add(dome);
  },
  headphones(g, color) {
    const m = std('#2b2f3a');
    const padMat = std(color || '#3b82f6');
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.04, 8, 20, Math.PI), m);
    band.position.y = 0.14;
    g.add(band);
    for (const sx of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 12), padMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sx * 0.38, 0.06, 0);
      g.add(cup);
    }
  },
  tophat(g, color) {
    const m = std(color);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 20), m);
    brim.position.y = 0.36;
    g.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 20), m);
    crown.position.y = 0.64;
    g.add(crown);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.33, 0.33, 0.09, 20),
      std('#c9a227')
    );
    band.position.y = 0.45;
    g.add(band);
  },
  bun(g, color) {
    const m = std(color);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.16, 0.71), m);
    top.position.y = 0.38;
    g.add(top);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), m);
    b.position.set(0, 0.5, -0.28);
    g.add(b);
  },
  bob(g, color) {
    const m = std(color);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.74), m);
    top.position.y = 0.39;
    g.add(top);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.7), m);
      side.position.set(s * 0.35, 0.22, 0);
      g.add(side);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.07), m);
    back.position.set(0, 0.22, -0.35);
    g.add(back);
  },
  mohawk(g, color) {
    const m = std(color);
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.13), m);
      s.position.set(0, 0.52, -0.26 + i * 0.13);
      s.rotation.x = (i - 2) * -0.16;
      g.add(s);
    }
  },
  hood(g, color) {
    const m = std(color);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.52, 0.1), m);
    back.position.set(0, 0.3, -0.32);
    g.add(back);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.66), m);
      side.position.set(sx * 0.33, 0.3, 0);
      g.add(side);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.1, 0.72), m);
    top.position.y = 0.54;
    g.add(top);
  },
  crown(g, color) {
    const m = std('#f2b632');
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.16, 16), m);
    base.position.y = 0.42;
    g.add(base);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 4), m);
      tip.position.set(Math.sin(ang) * 0.26, 0.58, Math.cos(ang) * 0.26);
      g.add(tip);
    }
  },
  baby_curl(g, color) {
    const m = std(color || '#e8b53a');
    const c = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.055, 8, 16, Math.PI * 1.4), m);
    c.position.set(0.04, 0.44, 0.08);
    c.rotation.y = Math.PI / 2;
    g.add(c);
  },
  headband(g, color) {
    const m = std(color || '#e8474b');
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.11, 0.7), m);
    band.position.y = 0.22;
    g.add(band);
  },
};

// A blocky, Roblox-proportioned character built from boxes.
export function makeAvatar(def = {}) {
  const s = clamp(Number(def.height) || 1, 0.35, 4.0);
  const shirt = def.shirt || '#3a6ea5';
  const pants = def.pants || '#2b2f3a';
  const skin = def.skin || SKIN_DEFAULT;
  const group = new THREE.Group();

  const limbMat = std(skin, { roughness: 0.72 });
  const shirtMat = std(shirt, { map: fabricTexture(shirt, 'shirt'), roughness: 0.86 });
  const pantsMat = std(pants, { map: fabricTexture(pants, 'pants'), roughness: 0.9 });

  const body = new THREE.Group();
  group.add(body);

  const shoeColor = def.shoeColor || (def.shirt || '#2563eb');
  const legs = [];
  const knees = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.19, 0.8, 0);
    const thigh = addOutline(rbox(0.32, 0.36, 0.34, pants, 0, -0.18, 0, { material: pantsMat }), 0.032);
    const knee = new THREE.Group();
    knee.position.set(0, -0.36, 0);
    const shin = addOutline(rbox(0.31, 0.36, 0.33, pants, 0, -0.18, 0, { material: pantsMat }), 0.032);
    const shoeUpper = addOutline(rbox(0.35, 0.13, 0.43, shoeColor, 0, -0.35, 0.03, { material: std(shoeColor) }), 0.032);
    const shoeSole = rbox(0.36, 0.06, 0.45, '#f8fafc', 0, -0.42, 0.03);
    const shoeToe = rbox(0.31, 0.07, 0.1, '#f8fafc', 0, -0.38, 0.22);
    knee.add(shin, shoeUpper, shoeSole, shoeToe);
    pivot.add(thigh, knee);
    body.add(pivot);
    legs.push(pivot);
    knees.push(knee);
  }

  const torso = addOutline(rbox(0.92, 0.95, 0.44, shirt, 0, 1.275, 0, { material: shirtMat }), 0.044);
  body.add(torso);
  const ropeCoils = new THREE.Group();
  const ropeMat = std('#c28b4e', { roughness: 0.92 });
  for (const ry of [1.08, 1.24, 1.40]) {
    ropeCoils.add(rbox(0.98, 0.075, 0.49, '#c28b4e', 0, ry, 0, { material: ropeMat }));
  }
  ropeCoils.visible = false;
  body.add(ropeCoils);
  const neck = rbox(0.26, 0.16, 0.26, skin, 0, 1.73, 0, { material: limbMat });
  body.add(neck);

  const topKind = def.topKind || (def.jacket ? 'suit' : (def.hairStyle === 'cap' || def.hairStyle === 'hood' ? 'hoodie' : 'tee'));
  if (def.jacket) {
    const jm = std(def.jacket);
    for (const side of [-1, 1]) {
      body.add(rbox(0.22, 0.9, 0.47, def.jacket, side * 0.35, 1.29, 0, { material: jm }));
    }
    body.add(box(0.11, 0.45, 0.03, '#c0392b', 0, 1.38, 0.235));
  } else if (topKind === 'hoodie') {
    body.add(rbox(0.54, 0.28, 0.06, shirt, 0, 1.0, 0.22));
    for (const sx of [-0.1, 0.1]) {
      body.add(box(0.03, 0.26, 0.03, '#f3f4f6', sx, 1.5, 0.235));
    }
  } else if (topKind === 'stripes') {
    const stripeCol = def.accent || '#ffffff';
    for (const sy of [1.05, 1.3, 1.55]) {
      body.add(box(0.94, 0.09, 0.46, stripeCol, 0, sy, 0));
    }
  } else if (topKind === 'vest') {
    for (const side of [-1, 1]) {
      body.add(rbox(0.24, 0.88, 0.47, def.accent || '#f59e0b', side * 0.32, 1.28, 0));
    }
    body.add(box(0.95, 0.08, 0.48, '#fef08a', 0, 1.15, 0));
  } else {
    body.add(box(0.36, 0.07, 0.03, '#f3f4f6', 0, 1.68, 0.22));
  }
  if (def.undershirt) {
    body.add(rbox(0.3, 0.6, 0.02, def.undershirt, 0, 1.3, 0.23));
  }
  if (def.accessory === 'cape') {
    const cm = std(def.capeColor || '#c0392b');
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.15, 0.07), cm);
    cape.position.set(0, 1.12, -0.28);
    cape.rotation.x = 0.12;
    cape.castShadow = true;
    body.add(cape);
  } else if (def.accessory === 'backpack') {
    const bm = std('#5c4033');
    body.add(rbox(0.66, 0.72, 0.28, '#5c4033', 0, 1.28, -0.34, { material: bm }));
    body.add(rbox(0.5, 0.26, 0.1, '#7a5846', 0, 1.14, -0.49));
  }

  const arms = [];
  const elbows = [];
  let handMount = null;
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.58, 1.66, 0);
    const upper = addOutline(rbox(0.27, 0.44, 0.31, shirt, 0, -0.22, 0, { material: shirtMat }), 0.032);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.44, 0);
    const cuff = rbox(0.29, 0.07, 0.33, '#f3f4f6', 0, -0.02, 0);
    const lower = addOutline(rbox(0.24, 0.42, 0.28, skin, 0, -0.24, 0, { material: limbMat }), 0.03);
    elbow.add(cuff, lower);
    if (side === 1) {
      handMount = new THREE.Group();
      handMount.position.set(0, -0.40, 0.16);
      elbow.add(handMount);
    }
    pivot.add(upper, elbow);
    body.add(pivot);
    arms.push(pivot);
    elbows.push(elbow);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.72, 0);
  const head = addOutline(rbox(0.66, 0.66, 0.66, skin, 0, 0.33, 0, { material: limbMat }), 0.04);
  headPivot.add(head);
  for (const sx of [-1, 1]) {
    headPivot.add(rbox(0.08, 0.18, 0.14, skin, sx * 0.34, 0.31, 0, { material: limbMat }));
  }
  const faces = {};
  const blinks = {};
  const talks = {};
  const exprList = ['smile', 'grin', 'angry', 'shock', 'flat', 'smug', 'sweat', 'scared', 'smirk', 'deadpan'];
  for (const e of exprList) {
    faces[e] = drawFace(e);
    blinks[e] = drawFace(e, true);
    talks[e] = [faces[e], drawFace(e, false, 0.3), drawFace(e, false, 0.65), drawFace(e, false, 1.0)];
  }
  const faceMat = new THREE.MeshLambertMaterial({
    map: faces[def.face || 'smile'],
    transparent: true,
    depthWrite: false,
  });
  const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.64), faceMat);
  faceMesh.position.set(0, 0.33, 0.331);
  headPivot.add(faceMesh);

  const hairGroup = new THREE.Group();
  hairGroup.position.y = 0.33;
  (HAIR[def.hairStyle] || HAIR.bob)(hairGroup, def.hair || '#3b2a1e');
  headPivot.add(hairGroup);
  if (def.accessory === 'glasses' || def.accessory === 'monocle') {
    const gm = std('#2a2a33');
    const ring = (x) => {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 8, 20), gm);
      r.position.set(x, 0.40, 0.36);
      headPivot.add(r);
      return r;
    };
    if (def.accessory === 'glasses') {
      ring(-0.15); ring(0.15);
      headPivot.add(box(0.13, 0.025, 0.02, '#2a2a33', 0, 0.43, 0.36, { material: gm }));
    } else {
      ring(0.17);
      const chain = box(0.02, 0.34, 0.02, '#2a2a33', 0.27, 0.18, 0.36, { material: gm });
      chain.rotation.z = 0.25;
      headPivot.add(chain);
    }
  }
  body.add(headPivot);

  const anchors = {
    head: new THREE.Object3D(),
    handR: new THREE.Object3D(),
  };
  anchors.head.position.set(0, 0.33, 0);
  headPivot.add(anchors.head);
  anchors.handR.position.set(0, -0.44, 0);
  elbows[1].add(anchors.handR);

  // Two-bone analytic IK helper for natural shoulder+elbow reach toward held/aimed target
  const _ikTmp = new THREE.Vector3();
  function solveArmIK(shoulder, elbow, targetWorld, upperLen = 0.44, lowerLen = 0.44) {
    if (!targetWorld || !group.parent) return;
    _ikTmp.copy(targetWorld);
    body.worldToLocal(_ikTmp);
    const rel = _ikTmp.sub(shoulder.position);
    const dist = clamp(rel.length(), 0.18, upperLen + lowerLen - 0.02);
    const cosElbow = clamp((upperLen * upperLen + lowerLen * lowerLen - dist * dist) / (2 * upperLen * lowerLen), -1, 1);
    const elbowBend = -(Math.PI - Math.acos(cosElbow));
    const pitchToTarget = -Math.atan2(rel.z, -rel.y) - (Math.acos(clamp((upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist), -1, 1)));
    shoulder.rotation.x = clamp(pitchToTarget, -2.5, 0.8);
    elbow.rotation.x = clamp(elbowBend, -2.1, -0.15);
  }

  // AnimationMixer pose tracks with crossFadeTo support for smooth multi-clip transitions
  const mixer = new THREE.AnimationMixer(body);
  const mixerState = { curMode: 'idle', curAction: null, lastTime: 0 };
  const poseClips = {};
  for (const mName of ['idle', 'walk', 'run', 'point', 'shrug', 'cower', 'wave', 'sneak', 'sit', 'cheer', 'clap', 'collapse', 'laugh', 'cry', 'eat', 'climb', 'float']) {
    const kTrack = new THREE.NumberKeyframeTrack('.userData.poseWeight', [0, 0.35], [0, 1]);
    poseClips[mName] = mixer.clipAction(new THREE.AnimationClip(mName, 0.35, [kTrack]));
  }
  mixerState.curAction = poseClips.idle;
  mixerState.curAction.play();

  group.scale.setScalar(s);
  const bounds = new THREE.Box3().setFromObject(group);

  const state = { face: def.face || 'smile' };

  // deterministic blink rhythm, so a character looks the same on every machine
  let seed = 0;
  for (const ch of String(def.skin || def.shirt || '')) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
  const blinkPeriod = 2.4 + (seed % 120) / 100;

  function update(t, mode = 'idle', phase = 0, talking = false, blend = 1, extras = {}) {
    const p = phase + t;
    if (poseClips[mode] && mixerState.curMode !== mode) {
      const nextAct = poseClips[mode];
      nextAct.reset().play();
      if (mixerState.curAction && mixerState.curAction !== nextAct) {
        mixerState.curAction.crossFadeTo(nextAct, 0.18, true);
      }
      mixerState.curMode = mode;
      mixerState.curAction = nextAct;
    }
    const dt = Math.max(0, Math.min(0.25, t - mixerState.lastTime));
    mixerState.lastTime = t;
    mixer.update(dt);

    const rawB = clamp(blend, 0, 1);
    const gaitModes = mode === 'walk' || mode === 'run' || mode === 'sneak' || mode === 'collapse' || mode === 'float';
    // Roblox/Potemer spring overshoot on snappy character poses
    const b = gaitModes ? rawB : (rawB < 1 ? 1 + Math.sin(rawB * Math.PI * 1.35) * 0.14 * (1 - rawB) - (1 - rawB) * (1 - rawB) : 1);
    const blinking = (t + (seed % 200) / 100) % blinkPeriod > blinkPeriod - 0.12;
    let map = blinking ? blinks[state.face] : faces[state.face];
    // Drive mouth openness directly from 30Hz audio RMS loudness (fallback to word progress)
    const loud = typeof extras.loudness === 'number' ? extras.loudness : null;
    const talkProg = typeof talking === 'number' ? talking : null;
    if ((talking || (loud !== null && loud > 0.08)) && !blinking) {
      const amp = loud !== null ? loud : (talkProg !== null ? Math.sin(talkProg * Math.PI) : ((Math.floor(p * 9) % 3) / 2));
      const idx = Math.min(3, Math.max(0, Math.round(clamp(amp, 0, 1) * 3)));
      map = talks[state.face][idx];
    }
    if (faceMat.map !== map) faceMat.map = map;

    const P = (o) => ({
      swing: o.swing || 0, armSwing: o.armSwing || 0, bounce: o.bounce || 0,
      lean: o.lean || 0, twist: o.twist || 0, headPitch: o.headPitch || 0,
      bodyPitch: o.bodyPitch || 0, armOut: o.armOut || [0, 0], armLift: o.armLift || [0, 0],
    });
    const idle = P({
      bounce: Math.sin(p * 1.8) * 0.012,
      armSwing: Math.sin(p * 1.4) * 0.06,
      armOut: [-0.04, 0.04],
    });
    let M = idle;
    let hairLag = 0;
    if (mode === 'idle' && talking) {
      const g = Math.sin(p * 6.5);
      if (state.face === 'angry') {
        M = P({ lean: 0.1, armLift: [-0.9 + g * 0.35, -1.1 - g * 0.35], armOut: [-0.15, 0.15], bounce: Math.abs(g) * 0.02 });
      } else if (state.face === 'shock' || state.face === 'scared') {
        M = P({ lean: -0.08, armLift: [-1.2 + g * 0.18, -1.2 - g * 0.18], armOut: [-0.35, 0.35], bounce: Math.abs(g) * 0.018 });
      } else if (state.face === 'smug' || state.face === 'smirk') {
        M = P({ lean: -0.04, armLift: [-0.45, -0.45], armOut: [-0.4, 0.4], twist: g * 0.08 });
      } else {
        M = P({ armLift: [-0.55 + g * 0.32, -0.75 - g * 0.38], armOut: [-0.18, 0.22], twist: g * 0.07, bounce: Math.abs(g) * 0.015 });
      }
    } else if (mode === 'walk') {
      const s = Math.sin(p * 6.4);
      M = P({ swing: s * 0.62, armSwing: Math.sin(p * 6.4 - 0.7) * 0.45, bounce: Math.abs(s) * 0.035, twist: s * 0.16 });
      hairLag = Math.cos(p * 6.4) * 0.055;
    } else if (mode === 'run') {
      const s = Math.sin(p * 10);
      M = P({ swing: s * 0.9, armSwing: Math.sin(p * 10 - 0.8) * 0.85, bounce: Math.abs(s) * 0.07, lean: 0.14, twist: s * 0.22 });
      hairLag = Math.cos(p * 10) * 0.07;
    } else if (mode === 'jump') {
      M = P({ swing: -0.5, armLift: [-0.9 + Math.sin(p * 5) * 0.15, -0.9 + Math.sin(p * 5 + 1) * 0.15] });
      hairLag = -0.16;
    } else if (mode === 'point') {
      M = P({ armSwing: Math.sin(p * 1.2) * 0.05, armLift: [0, -1.55 + Math.sin(p * 3.2) * 0.07], armOut: [0, 0.25] });
    } else if (mode === 'shrug') {
      const w = Math.sin(p * 2.4) * 0.06;
      M = P({ armOut: [-0.55 + w, 0.55 - w], armLift: [-0.35, -0.35] });
    } else if (mode === 'cheer') {
      const w1 = Math.sin(p * 7), w2 = Math.sin(p * 7 + 1.4);
      M = P({ armLift: [-2.5 + w1 * 0.3, -2.5 + w2 * 0.3], armOut: [-0.2 + w1 * 0.12, 0.2 + w2 * 0.12], bounce: Math.abs(Math.sin(p * 7)) * 0.06 });
      hairLag = Math.sin(p * 7 - 0.9) * 0.07;
    } else if (mode === 'cower') {
      M = P({ lean: 0.22 + Math.sin(p * 2.2) * 0.03, armLift: [-2.1, -2.1], swing: 0.15, bounce: Math.sin(p * 24) * 0.004 });
      hairLag = 0.1;
    } else if (mode === 'wave') {
      M = P({ armLift: [0, -2.4], armOut: [0, 0.35 + Math.sin(p * 9) * 0.32], bounce: Math.abs(Math.sin(p * 4.5)) * 0.03 });
    } else if (mode === 'laugh') {
      const b2 = Math.abs(Math.sin(p * 11));
      M = P({ headPitch: -0.28 + b2 * 0.08, lean: -0.1, bounce: b2 * 0.045, armLift: [-0.55, -0.55], armOut: [-0.2, 0.2] });
      hairLag = -0.09;
    } else if (mode === 'cry') {
      M = P({ headPitch: 0.24, lean: 0.16, armLift: [-2.15 + Math.sin(p * 14) * 0.06, -2.15 - Math.sin(p * 14) * 0.06], bounce: Math.sin(p * 18) * 0.01 });
    } else if (mode === 'eat') {
      const bite = Math.sin(p * 7.5);
      M = P({ armLift: [-0.15, -1.7 + bite * 0.28], armOut: [0, -0.35], headPitch: bite * 0.12 });
    } else if (mode === 'climb') {
      const s = Math.sin(p * 7.5);
      M = P({ swing: s * 0.7, armLift: [-1.8 + s * 0.65, -1.8 - s * 0.65], bounce: Math.abs(s) * 0.04 });
    } else if (mode === 'float') {
      M = P({ bounce: 0.28 + Math.sin(p * 2.6) * 0.14, armOut: [-0.65 + Math.sin(p * 3) * 0.1, 0.65 - Math.sin(p * 3) * 0.1], swing: Math.sin(p * 2.2) * 0.2, lean: 0.08 });
      hairLag = -0.12;
    } else if (mode === 'sit') {
      M = P({ bounce: -0.45, swing: -1.35, armLift: [-0.25, -0.25], lean: -0.05 });
    } else if (mode === 'collapse') {
      M = P({ bodyPitch: Math.PI * 0.48, bounce: 0.28, armOut: [-0.6, 0.6], swing: 0.12 });
    } else if (mode === 'clap') {
      const c = Math.abs(Math.sin(p * 9));
      M = P({ armLift: [-1.35, -1.35], armOut: [0.35 - c * 0.35, -0.35 + c * 0.35], bounce: c * 0.025 });
    } else if (mode === 'sneak') {
      const s = Math.sin(p * 4.5);
      M = P({ lean: 0.28, bounce: -0.08 + Math.abs(s) * 0.02, swing: s * 0.4, armLift: [-0.5, -0.5], armOut: [-0.25, 0.25] });
    }
    const swing = lerp(idle.swing, M.swing, b);
    const armSwing = lerp(idle.armSwing, M.armSwing, b);
    const bounce = lerp(idle.bounce, M.bounce, b);
    const lean = lerp(idle.lean, M.lean, b);
    const twist = lerp(idle.twist, M.twist, b);
    const headPitch = lerp(idle.headPitch, M.headPitch, b);
    const bodyPitch = lerp(idle.bodyPitch, M.bodyPitch, b);
    const armOut = [lerp(idle.armOut[0], M.armOut[0], b), lerp(idle.armOut[1], M.armOut[1], b)];
    const armLift = [lerp(idle.armLift[0], M.armLift[0], b), lerp(idle.armLift[1], M.armLift[1], b)];

    legs[0].rotation.x = swing;
    legs[1].rotation.x = mode === 'sit' ? swing : -swing;
    // Articulated knee & elbow flexion for natural silhouettes
    knees[0].rotation.x = mode === 'sit' ? 1.35 : Math.max(0, -swing * 0.65);
    knees[1].rotation.x = mode === 'sit' ? 1.35 : Math.max(0, swing * 0.65);
    arms[0].rotation.x = armSwing + armLift[0];
    arms[1].rotation.x = -armSwing + armLift[1];
    arms[0].rotation.z = armOut[0];
    arms[1].rotation.z = armOut[1];
    const baseElbowL = mode === 'cower' ? -1.4 : (mode === 'run' ? -0.95 : -0.35);
    const baseElbowR = (mode === 'point' || mode === 'wave') ? -0.22 : (mode === 'cower' ? -1.4 : (mode === 'run' ? -0.95 : -0.35));
    elbows[0].rotation.x = lerp(-0.2, baseElbowL, b);
    elbows[1].rotation.x = lerp(-0.2, baseElbowR, b);
    if (extras.ikTarget) {
      solveArmIK(arms[1], elbows[1], extras.ikTarget);
    }

    // Subtle chest breathing (±1.2%) + body pose + head look-at speaker/prop
    const breath = 1 + Math.sin(p * 2.3) * 0.012;
    torso.scale.set(1, breath, 1 + Math.sin(p * 2.3 + Math.PI) * 0.008);
    body.position.y = bounce;
    body.rotation.x = bodyPitch;
    torso.rotation.x = lean;
    torso.rotation.y = twist;
    headPivot.rotation.x = -lean * 0.5 + headPitch;
    const lookYaw = typeof extras.lookYaw === 'number' ? clamp(extras.lookYaw, -0.45, 0.45) : 0;
    headPivot.rotation.y = Math.sin(p * 0.9) * 0.05 - twist * 0.55 + lookYaw;
    // hair/hat trails the body's motion a beat behind (secondary motion)
    hairGroup.rotation.x = hairLag * b;
    hairGroup.rotation.z = Math.sin(p * 0.9 + 0.6) * 0.03;
    if (talking || (loud !== null && loud > 0.08)) {
      // a small nod matching speech intensity
      const pulse = loud !== null ? loud * 0.85 : (talkProg !== null ? Math.sin(talkProg * Math.PI) : Math.sin(p * 9));
      body.position.y += pulse * 0.02;
      headPivot.rotation.x += pulse * 0.05;
      hairGroup.rotation.x += pulse * 0.03 * b;
    }
  }


  return {
    group,
    height: bounds.max.y - bounds.min.y,
    parts: { body, torso, headPivot, arms, elbows, legs, knees, hairGroup, handMount },
    anchors: { ...anchors, hand: handMount },
    update,
    setFace(name) {
      // just remember it: update() picks the right mouth and blink on top
      state.face = faces[name] ? name : 'smile';
    },
    setBound(on) {
      ropeCoils.visible = !!on;
    },
  };
}
