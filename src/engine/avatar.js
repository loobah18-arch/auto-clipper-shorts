import * as THREE from 'three';
import { canvasTexture, fabricTexture, lerp, clamp } from './util.js';

const smoothMat = (c, opts = {}) => new THREE.MeshLambertMaterial({
  color: opts.map ? 0xffffff : new THREE.Color(c),
  map: opts.map || null,
});

const SKIN_DEFAULT = '#f0c4a0';

// Stylized semi-realistic expressive facial features inspired by @herytstory character animation
function drawStylizedFace(expr, skinHex = SKIN_DEFAULT, blink = false, talk = 0) {
  void skinHex;
  return canvasTexture(256, 256, (ctx, w) => {
    ctx.clearRect(0, 0, w, w);

    // Subtle soft cheek blush on transparent canvas (no square edges on round head)
    const blush = ctx.createRadialGradient(58, 152, 2, 58, 152, 24);
    blush.addColorStop(0, 'rgba(235, 118, 112, 0.28)');
    blush.addColorStop(1, 'rgba(235, 118, 112, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(58, 152, 24, 0, Math.PI * 2);
    ctx.fill();
    const blushR = ctx.createRadialGradient(198, 152, 2, 198, 152, 24);
    blushR.addColorStop(0, 'rgba(235, 118, 112, 0.28)');
    blushR.addColorStop(1, 'rgba(235, 118, 112, 0)');
    ctx.fillStyle = blushR;
    ctx.beginPath();
    ctx.arc(198, 152, 24, 0, Math.PI * 2);
    ctx.fill();

    const eyePair = (lx, rx, ey) => {
      if (blink) {
        ctx.strokeStyle = '#2d1e17';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        for (const cx of [lx, rx]) {
          ctx.beginPath();
          ctx.moveTo(cx - 20, ey);
          ctx.quadraticCurveTo(cx, ey + 9, cx + 20, ey);
          ctx.stroke();
        }
        return;
      }
      for (const cx of [lx, rx]) {
        // Almond sclera
        ctx.fillStyle = '#fdfdfd';
        ctx.beginPath();
        ctx.ellipse(cx, ey, 21, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        // Colored iris
        ctx.fillStyle = '#3b6b8f';
        ctx.beginPath();
        ctx.arc(cx, ey + 1, 10.5, 0, Math.PI * 2);
        ctx.fill();
        // Pupil + specular highlight
        ctx.fillStyle = '#141821';
        ctx.beginPath();
        ctx.arc(cx, ey + 1, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 4, ey - 3, 2.8, 0, Math.PI * 2);
        ctx.fill();
        // Upper eyelash arc
        ctx.strokeStyle = '#1f1612';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(cx, ey + 1, 21.5, 14.5, 0, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      }
    };

    eyePair(86, 170, 118);

    // Expressive sculpted eyebrows
    ctx.strokeStyle = '#3d281a';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    const brow = (x1, y1, x2, y2) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) * 0.5, Math.min(y1, y2) - 6, x2, y2);
      ctx.stroke();
    };
    if (expr === 'angry') {
      brow(62, 86, 108, 99); brow(194, 86, 148, 99);
    } else if (expr === 'smug' || expr === 'smirk') {
      brow(62, 92, 106, 85); brow(150, 95, 194, 93);
    } else if (expr === 'scared' || expr === 'sweat' || expr === 'shock') {
      brow(62, 92, 106, 78); brow(194, 92, 150, 78);
    } else {
      brow(62, 92, 106, 88); brow(194, 92, 150, 88);
    }

    // Subtle soft lip/mouth rendering driven by real speech loudness
    if (talk > 0.05) {
      const h = 5 + talk * 16;
      ctx.fillStyle = '#581c24';
      ctx.beginPath();
      ctx.ellipse(128, 190, 22, h, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(128, 190 - h * 0.55, 16, 3 + talk * 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b96763';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(128, 190, 23, h + 1, 0, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    ctx.strokeStyle = '#a85b58';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    if (expr === 'angry') {
      ctx.beginPath(); ctx.arc(128, 198, 22, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    } else if (expr === 'shock' || expr === 'scared') {
      ctx.fillStyle = '#581c24';
      ctx.beginPath(); ctx.ellipse(128, 192, 13, 16, 0, 0, Math.PI * 2); ctx.fill();
    } else if (expr === 'grin' || expr === 'smile') {
      ctx.beginPath();
      ctx.moveTo(104, 186);
      ctx.quadraticCurveTo(128, 204, 152, 186);
      ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(108, 190); ctx.lineTo(148, 190); ctx.stroke();
    }
  });
}

const HAIR_STYLES = {
  bun(g, color) {
    const m = smoothMat(color);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.305, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44), m);
    dome.position.set(0, -0.02, -0.04);
    dome.rotation.x = -0.22;
    dome.scale.set(1.03, 0.96, 1.05);
    g.add(dome);
    const topBun = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), m);
    topBun.position.set(0, 0.28, -0.15);
    g.add(topBun);
    for (const sx of [-1, 1]) {
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.14, 6, 10), m);
      bang.position.set(sx * 0.19, 0.08, 0.18);
      bang.rotation.z = sx * -0.55;
      g.add(bang);
    }
  },
  bob(g, color) {
    HAIR_STYLES.bun(g, color);
  },
  cap(g, color) {
    const m = smoothMat(color || '#1e3a8a');
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.31, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44), m);
    dome.position.set(0, 0.0, -0.02);
    dome.rotation.x = -0.14;
    g.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.03, 18, 1, false, -0.78, 1.56), m);
    brim.position.set(0, 0.09, 0.14);
    brim.rotation.x = 0.08;
    g.add(brim);
  },
  short(g, color) {
    const m = smoothMat(color);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.305, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), m);
    dome.position.set(0, -0.01, -0.04);
    dome.rotation.x = -0.24;
    dome.scale.set(1.03, 0.95, 1.05);
    g.add(dome);
    const crest = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.20, 6, 10), m);
    crest.rotation.x = Math.PI * 0.36;
    crest.position.set(0.04, 0.21, 0.07);
    g.add(crest);
    for (const sx of [-1, 1]) {
      const sideburn = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 4, 8), m);
      sideburn.position.set(sx * 0.26, -0.06, 0.02);
      g.add(sideburn);
    }
  },
  tophat(g, color) {
    HAIR_STYLES.short(g, color);
    const hatMat = smoothMat('#1f2937');
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.03, 18), hatMat);
    brim.position.set(0, 0.24, 0);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.20, 16), hatMat);
    crown.position.set(0, 0.35, 0);
    g.add(brim, crown);
  },
  beanie(g, color) {
    const m = smoothMat(color || '#475569');
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.31, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), m);
    dome.position.set(0, 0.0, -0.02);
    dome.rotation.x = -0.14;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.042, 8, 18), m);
    cuff.rotation.x = Math.PI * 0.5;
    cuff.position.set(0, 0.08, -0.01);
    g.add(dome, cuff);
  },
  hood(g, color) { HAIR_STYLES.short(g, color); },
  spiky(g, color) { HAIR_STYLES.short(g, color); },
  curly(g, color) { HAIR_STYLES.bun(g, color); },
  mohawk(g, color) { HAIR_STYLES.short(g, color); },
  headphones(g, color) { HAIR_STYLES.short(g, color); },
  headband(g, color) { HAIR_STYLES.bun(g, color); },
};

// Smooth sculpted stylized humanoid avatar matching Option C cinema aesthetic
export function makeAvatar(def = {}) {
  const s = clamp(Number(def.height) || 1, 0.4, 3.6);
  const shirt = def.shirt || '#f8fafc';
  const pants = def.pants || '#15803d';
  const skin = def.skin || SKIN_DEFAULT;
  const group = new THREE.Group();

  const skinMat = smoothMat(skin);
  const shirtMat = smoothMat(shirt, { map: fabricTexture(shirt, 'shirt') });
  const pantsMat = smoothMat(pants, { map: fabricTexture(pants, 'pants') });
  const blazerMat = smoothMat(def.jacket || '#374151');

  const body = new THREE.Group();
  group.add(body);

  const shoeColor = def.shoeColor || '#1e293b';
  const legs = [];
  const knees = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.14, 0.86, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.32, 8, 12), pantsMat);
    thigh.position.set(0, -0.21, 0);
    thigh.castShadow = true;
    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.32, 8, 12), pantsMat);
    shin.position.set(0, -0.21, 0);
    shin.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.18, 6, 10), smoothMat(shoeColor));
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.41, 0.06);
    knee.add(shin, shoe);
    pivot.add(thigh, knee);
    body.add(pivot);
    legs.push(pivot);
    knees.push(knee);
  }

  // Smooth contoured torso + fitted blazer coat over inner collar
  const hasSuit = def.topKind === 'suit' || !!def.jacket;
  const torsoMat = hasSuit ? blazerMat : shirtMat;
  const torso = new THREE.Group();
  torso.position.set(0, 1.28, 0);
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.24, 16), pantsMat);
  pelvis.position.set(0, -0.34, 0);
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.38, 16), torsoMat);
  waist.position.set(0, -0.06, 0);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.27, 0.34, 16), torsoMat);
  chest.position.set(0, 0.26, 0);
  chest.scale.set(1, 1, 0.72);
  torso.add(pelvis, waist, chest);
  chest.castShadow = true;
  waist.castShadow = true;

  if (hasSuit) {
    const vShirt = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 4), smoothMat(def.shirt || '#f8fafc'));
    vShirt.rotation.z = Math.PI;
    vShirt.rotation.y = Math.PI * 0.25;
    vShirt.scale.set(1.0, 1.0, 0.45);
    vShirt.position.set(0, 0.27, 0.205);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.03), smoothMat('#991b1b'));
    tie.position.set(0, 0.23, 0.23);
    torso.add(vShirt, tie);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.20, 12), skinMat);
  neck.position.set(0, 0.50, 0);
  torso.add(neck);
  body.add(torso);

  const ropeCoils = new THREE.Group();
  ropeCoils.visible = false;
  body.add(ropeCoils);

  const arms = [];
  const elbows = [];
  let handMount = null;
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.36, 1.66, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.30, 8, 12), def.topKind === 'suit' ? blazerMat : shirtMat);
    upper.position.set(0, -0.18, 0);
    upper.castShadow = true;
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.36, 0);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 8, 12), def.topKind === 'suit' ? blazerMat : skinMat);
    forearm.position.set(0, -0.17, 0);
    forearm.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), skinMat);
    hand.position.set(0, -0.35, 0.02);
    elbow.add(forearm, hand);
    if (side === 1) {
      handMount = new THREE.Group();
      handMount.position.set(0, -0.36, 0.12);
      elbow.add(handMount);
    }
    pivot.add(upper, elbow);
    body.add(pivot);
    arms.push(pivot);
    elbows.push(elbow);
  }

  // Sculpted humanoid head with textured expressive face plane blended smoothly into cranium
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.82, 0);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.30, 20, 16), skinMat);
  headMesh.position.set(0, 0.26, 0);
  headMesh.scale.set(0.92, 1.06, 0.96);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Sculpted nose bridge + ears
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 10), skinMat);
  nose.rotation.x = Math.PI * 0.45;
  nose.position.set(0, 0.23, 0.29);
  headPivot.add(nose);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), skinMat);
    ear.scale.set(0.55, 1, 0.75);
    ear.position.set(sx * 0.28, 0.24, -0.02);
    headPivot.add(ear);
  }

  const faces = {};
  const blinks = {};
  const talks = {};
  const exprList = ['smile', 'grin', 'angry', 'shock', 'flat', 'smug', 'sweat', 'scared', 'smirk', 'deadpan'];
  for (const e of exprList) {
    faces[e] = drawStylizedFace(e, skin, false, 0);
    blinks[e] = drawStylizedFace(e, skin, true, 0);
    talks[e] = [faces[e], drawStylizedFace(e, skin, false, 0.3), drawStylizedFace(e, skin, false, 0.65), drawStylizedFace(e, skin, false, 1.0)];
  }
  const faceMat = new THREE.MeshLambertMaterial({
    map: faces[def.face || 'smile'],
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const faceDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.304, 18, 14, Math.PI * 0.5 - 0.52, 1.04, Math.PI * 0.24, Math.PI * 0.52),
    faceMat
  );
  faceDome.position.set(0, 0.26, 0);
  faceDome.scale.set(0.92, 1.06, 0.96);
  headPivot.add(faceDome);

  const hairGroup = new THREE.Group();
  hairGroup.position.y = 0.34;
  (HAIR_STYLES[def.hairStyle] || HAIR_STYLES.short)(hairGroup, def.hair || '#2a1d17');
  headPivot.add(hairGroup);
  body.add(headPivot);

  const anchors = { head: new THREE.Object3D(), handR: new THREE.Object3D() };
  anchors.head.position.set(0, 0.26, 0);
  headPivot.add(anchors.head);
  anchors.handR.position.set(0, -0.36, 0);
  elbows[1].add(anchors.handR);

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
  let seed = 0;
  for (const ch of String(def.skin || def.shirt || '')) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
  const blinkPeriod = 2.6 + (seed % 110) / 100;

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
    mixer.update(Math.max(0, Math.min(0.25, t - mixerState.lastTime)));
    mixerState.lastTime = t;

    const b = clamp(blend, 0, 1);
    const blinking = (t + (seed % 200) / 100) % blinkPeriod > blinkPeriod - 0.12;
    let map = blinking ? blinks[state.face] : faces[state.face];
    const loud = typeof extras.loudness === 'number' ? extras.loudness : null;
    const talkProg = typeof talking === 'number' ? talking : null;
    if ((talking || (loud !== null && loud > 0.08)) && !blinking) {
      const amp = loud !== null ? loud : (talkProg !== null ? Math.sin(talkProg * Math.PI) : ((Math.floor(p * 9) % 3) / 2));
      const idx = Math.min(3, Math.max(0, Math.round(clamp(amp, 0, 1) * 3)));
      map = talks[state.face][idx];
    }
    if (faceMat.map !== map) faceMat.map = map;

    const sWalk = Math.sin(p * 6.2);
    const sRun = Math.sin(p * 9.8);
    let swing = 0, armSwing = Math.sin(p * 1.4) * 0.05, bounce = Math.sin(p * 1.8) * 0.01;
    let lean = 0, twist = 0, armLift = [-0.08, -0.08], armOut = [-0.06, 0.06];
    if (mode === 'walk') {
      swing = sWalk * 0.56; armSwing = Math.sin(p * 6.2 - 0.6) * 0.42; bounce = Math.abs(sWalk) * 0.03; twist = sWalk * 0.12;
    } else if (mode === 'run') {
      swing = sRun * 0.84; armSwing = Math.sin(p * 9.8 - 0.6) * 0.78; bounce = Math.abs(sRun) * 0.06; lean = 0.12; twist = sRun * 0.18;
    } else if (mode === 'point') {
      armLift = [-0.1, -1.35 + Math.sin(p * 3) * 0.08]; armOut = [-0.06, 0.18];
    } else if (mode === 'shrug') {
      armLift = [-0.45, -0.45]; armOut = [-0.38, 0.38];
    } else if (mode === 'cower') {
      lean = 0.16; armLift = [-1.45, -1.45];
    } else if (mode === 'wave') {
      armLift = [-0.1, -2.2]; armOut = [-0.06, 0.25 + Math.sin(p * 8) * 0.25];
    } else if (mode === 'sit') {
      bounce = -0.36; swing = -1.32; armLift = [-0.28, -0.28];
    }

    legs[0].rotation.x = swing * b;
    legs[1].rotation.x = (mode === 'sit' ? swing : -swing) * b;
    knees[0].rotation.x = (mode === 'sit' ? 1.32 : Math.max(0, -swing * 0.6)) * b;
    knees[1].rotation.x = (mode === 'sit' ? 1.32 : Math.max(0, swing * 0.6)) * b;
    arms[0].rotation.x = (armSwing + armLift[0]) * b;
    arms[1].rotation.x = (-armSwing + armLift[1]) * b;
    arms[0].rotation.z = armOut[0] * b;
    arms[1].rotation.z = armOut[1] * b;
    elbows[0].rotation.x = mode === 'cower' ? -1.2 : -0.35;
    elbows[1].rotation.x = mode === 'point' || mode === 'wave' ? -0.25 : (mode === 'cower' ? -1.2 : -0.4);

    const breath = 1 + Math.sin(p * 2.3) * 0.012;
    torso.scale.set(1, breath, 1);
    body.position.y = bounce;
    torso.rotation.x = lean;
    torso.rotation.y = twist;
    const lookYaw = typeof extras.lookYaw === 'number' ? clamp(extras.lookYaw, -0.45, 0.45) : 0;
    headPivot.rotation.y = Math.sin(p * 0.85) * 0.05 - twist * 0.45 + lookYaw;
    hairGroup.rotation.x = Math.cos(p * 6.2) * 0.02;
    if (talking || (loud !== null && loud > 0.08)) {
      const pulse = loud !== null ? loud * 0.7 : 0.3;
      headPivot.rotation.x = pulse * 0.05;
    } else {
      headPivot.rotation.x = -lean * 0.4;
    }
    void faceDome;
  }

  return {
    group,
    height: bounds.max.y - bounds.min.y,
    parts: { body, torso, headPivot, arms, elbows, legs, knees, hairGroup, handMount },
    anchors: { ...anchors, hand: handMount },
    update,
    setFace(name) { state.face = faces[name] ? name : 'smile'; },
    setBound(on) { ropeCoils.visible = !!on; },
  };
}
