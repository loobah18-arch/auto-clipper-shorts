import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildTown } from './town.js';
import { makeAvatar } from './avatar.js';
import { loadRocketboxClipSets, makeRocketboxAvatar } from './rocketbox_avatar.js';
import { buildRealisticPropsMap } from './realistic_props.js';
import { resolvePropTargetSize, inferPropHoldMode, clampHeldScaleFactor } from './prop_policy.mjs';
import { computeCamera } from './camera.js';
import { Captions } from './captions.js';
import { DocHud } from './doc_hud.js';
import { clamp, lerp, smooth, discTexture } from './util.js';

const S = {};

window.studio = {
  async init({ story, timeline }) {
    S.story = story;
    S.tl = timeline;
    const W = (S.W = timeline.width);
    const H = (S.H = timeline.height);
    const q = story.quality || {};

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.shadowMap.enabled = q.shadows !== false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);
    S.renderer = renderer;
    S._rawBuf = new Uint8Array(W * H * 4);

    const scene = new THREE.Scene();
    S.scene = scene;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    } catch (e) {
      console.warn('RoomEnvironment failed', e?.message);
    }
    const camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 400);
    S.camera = camera;

    const sun = new THREE.DirectionalLight('#fff8ec', 1.9);
    sun.position.set(10, 18, 12);
    sun.castShadow = renderer.shadowMap.enabled;
    const sm = 1024;
    sun.shadow.mapSize.set(sm, sm);
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 70;
    sun.shadow.bias = -0.0007;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);
    scene.add(sun.target);
    sun.target.position.set(0, 0, 0);

    const hemi = new THREE.HemisphereLight('#cdeaff', '#cdbf9b', 1.0);
    scene.add(hemi);
    const amb = new THREE.AmbientLight('#ffffff', 0.28);
    scene.add(amb);
    const rim = new THREE.DirectionalLight('#b4d8ff', 0.72);
    rim.position.set(-11, 10, -14);
    scene.add(rim);

    const lightPresets = {
      morning:   { sun: '#fff4e0', sunI: 1.55, sunPos: [9, 14, 10], hemi: 0.56, amb: 0.16, fog: '#dce8f4', fogD: 0.011 },
      noon:      { sun: '#ffffff', sunI: 1.65, sunPos: [6, 22, 8], hemi: 0.62, amb: 0.18, fog: '#e2ebf5', fogD: 0.009 },
      afternoon: { sun: '#ffe8c8', sunI: 1.48, sunPos: [14, 15, 10], hemi: 0.52, amb: 0.15, fog: '#e7ddd0', fogD: 0.013 },
      dusk:      { sun: '#ffbf8a', sunI: 1.32, sunPos: [16, 10, 11], hemi: 0.44, amb: 0.13, fog: '#5b4b63', fogD: 0.017 },
      night:     { sun: '#b8d4ff', sunI: 1.12, sunPos: [-10, 14, 9], hemi: 0.34, amb: 0.12, fog: '#162032', fogD: 0.020 },
      space:     { sun: '#dbe8ff', sunI: 1.20, sunPos: [12, 18, 10], hemi: 0.28, amb: 0.10, fog: '#05070f', fogD: 0.006 },
      redalert:  { sun: '#ff7a4d', sunI: 1.45, sunPos: [10, 14, 10], hemi: 0.38, amb: 0.14, fog: '#3b1515', fogD: 0.018 },
    };
    const applyLighting = (name) => {
      const lp = lightPresets[name] || lightPresets.morning;
      sun.color.set(lp.sun); sun.intensity = lp.sunI; sun.position.set(...lp.sunPos);
      hemi.intensity = lp.hemi; amb.intensity = lp.amb;
      scene.fog = new THREE.FogExp2(lp.fog || '#dce8f4', lp.fogD ?? 0.010);
    };
    S.applyLighting = applyLighting;
    applyLighting(story.env?.lighting);
    S.town = buildTown(scene, story.seed || 7, story.env?.theme || 'plaza', lightPresets[story.env?.lighting] || {}, {
      groundMode: story.env?.groundMode || 'paving',
      lighting: story.env?.lighting || 'morning',
      place: story.env?.place || 'plaza',
      palette: story.env?.palette || '',
      signText: story.env?.signText || 'IN THIS TOWN',
      models: story.models || [],
      structures: story.structures || [],
    });

    S.actors = {};
    const blob = discTexture();
    const rb = story.rocketboxAssets;
    let clipSets = null;
    if (rb?.baseUrl && rb?.anims) {
      try {
        clipSets = await loadRocketboxClipSets(rb.baseUrl, rb.anims);
      } catch (e) {
        console.warn('rocketbox clips load failed', e?.message);
      }
    }
    for (const [name, def] of Object.entries(story.cast || {})) {
      let av = null;
      const rbEntry = rb?.avatars?.[name];
      if (rbEntry && rb?.baseUrl && clipSets) {
        try {
          av = await makeRocketboxAvatar(def, rbEntry, clipSets, rb.baseUrl);
        } catch (e) {
          console.warn(`rocketbox avatar failed for ${name}`, e?.message);
        }
      }
      if (!av) av = makeAvatar(def);
      const holder = new THREE.Group();
      holder.add(av.group);
      holder.visible = false;
      scene.add(holder);
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.55 })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.visible = false;
      scene.add(shadow);
      let ph = 0;
      for (const ch of name) ph = (ph * 31 + ch.charCodeAt(0)) % 997;
      S.actors[name] = {
        ...av,
        headFrac: av.headFrac || 0.7,
        holder,
        shadow,
        baseH: av.height,
        h: av.height,
        y0: 0,
        yaw: 0,
        x: 0,
        z: 0,
        phaseOff: (ph % 100) / 10,
      };
    }

    // one-shot particle bursts (dust / confetti / shock rings), pixelfx-style
    // patterns rebuilt as deterministic 3D points: every particle is a pure
    // function of time, seeded per burst, so frames stay reproducible
    S.bursts = collectBursts(timeline, story);
    S.fxPos = new Float32Array(FX_MAX * 3).fill(-50);
    S.fxCol = new Float32Array(FX_MAX * 3);
    const fxGeo = new THREE.BufferGeometry();
    fxGeo.setAttribute('position', new THREE.BufferAttribute(S.fxPos, 3));
    fxGeo.setAttribute('color', new THREE.BufferAttribute(S.fxCol, 3));
    S.fxPoints = new THREE.Points(fxGeo, new THREE.PointsMaterial({
      size: 0.14, map: blob, transparent: true, depthWrite: false, vertexColors: true, sizeAttenuation: true,
    }));
    S.fxPoints.frustumCulled = false;
    scene.add(S.fxPoints);
    S.rings = S.bursts.filter((b) => b.type === 'ring').map((b) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40),
        new THREE.MeshBasicMaterial({ color: '#fff2cc', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(b.x, b.y, b.z);
      m.visible = false;
      scene.add(m);
      return { mesh: m, burst: b };
    });
    S.beams = S.bursts.filter((b) => b.type === 'beam').map((b) => {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.72, 12, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: b.col || '#7dd3fc', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
      );
      m.position.set(b.x, 6, b.z);
      m.visible = false;
      scene.add(m);
      return { mesh: m, burst: b };
    });

    S.captions = new Captions(W, H);
    S.hud = new DocHud(W, H, story, timeline);

    if (story.scultaCutaways && Object.keys(story.scultaCutaways).length) {
      const scultaImgs = await loadScultaCutawayImages(story.scultaCutaways);
      S.hud.setScultaImages(scultaImgs);
    }

    if (story.realPhotos && Object.keys(story.realPhotos).length) {
      const realImgs = await loadRealPhotoImages(story.realPhotos);
      S.hud.setRealPhotoImages(realImgs);
    }

    if (story.scultaAssets && Object.keys(story.scultaAssets).length) {
      await loadScultaProps(S.town, story.scultaAssets);
    }

    // Override core hero props with detailed canvas-textured PBR models (no Roblox blocky bricks)
    for (const [pName, mesh] of Object.entries(buildRealisticPropsMap())) {
      mesh.visible = false;
      const b3 = new THREE.Box3().setFromObject(mesh);
      const sz = new THREE.Vector3();
      b3.getSize(sz);
      const maxDim = Math.max(0.01, sz.x, sz.y, sz.z);
      const existing = S.town.props[pName];
      if (existing) {
        while (existing.children.length) existing.remove(existing.children[0]);
        existing.add(mesh);
        mesh.visible = true;
        existing.userData.holdMode = mesh.userData.holdMode || inferPropHoldMode(pName);
        existing.userData.isRealistic = true;
        existing.userData.scultaTarget = 0;
        existing.userData.rawMaxDim = maxDim;
        existing.userData.groundOffsetY = Number.isFinite(b3.min.y) ? -b3.min.y : 0;
      } else {
        mesh.userData.holdMode = mesh.userData.holdMode || inferPropHoldMode(pName);
        mesh.userData.isRealistic = true;
        mesh.userData.rawMaxDim = maxDim;
        mesh.userData.groundOffsetY = Number.isFinite(b3.min.y) ? -b3.min.y : 0;
        S.town.props[pName] = mesh;
        S.town.root.add(mesh);
      }
    }

    S.whip = makeWhipPost(W, H);

    // wait for the caption font
    try {
      const face = new FontFace('Anton', 'url(/assets/Anton-Regular.ttf)');
      await face.load();
      document.fonts.add(face);
    } catch (e) {
      console.warn('font failed', e);
    }
    S.captions.key = '';

    this.frame(0);
    return true;
  },

  renderComposite(t) {
    const { actors, scene, camera, renderer, captions, W, H } = S;
    const shot = shotAt(t);
    const baseEnv = S.story.env || {};
    const shotEnv = shot.env || {};
    const nextPlace = shotEnv.place || baseEnv.place || 'plaza';
    const activeEnv = {
      ...baseEnv,
      ...shotEnv,
      place: nextPlace,
      groundMode: shotEnv.groundMode || (nextPlace === baseEnv.place ? (baseEnv.groundMode || 'paving') : 'paving'),
    };
    const k = shotK(shot, t);
    const bScale = shot.buildingScale
      ? lerp(shot.buildingScale.from, shot.buildingScale.to, smooth(k))
      : (activeEnv.buildingScale ?? 1);
    S.town.setEnv({ ...activeEnv, buildingScale: bScale });
    S.applyLighting(activeEnv.lighting || S.story.env?.lighting || 'morning');
    if (scene.fog) scene.fog.color.copy(scene.background instanceof THREE.Color ? scene.background : new THREE.Color('#101726'));
    applyShot(shot, t, actors);
    S.town.update(t);
    updateFX(t);

    const hasVisibleProp = Object.values(shot.props || {}).some((p) => p && p.show !== false && p.hold);
    const camSpec = shot.cam?.type === 'insert' && !hasVisibleProp ? { ...shot.cam, type: 'medium' } : shot.cam;
    const cam = computeCamera(camSpec, snapshot(actors, shot), shotK(shot, t), t, activeEnv.place || S.story.env?.place || '');
    camera.fov = cam.fov;
    camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
    camera.lookAt(cam.target[0], cam.target[1], cam.target[2]);
    if (cam.roll) camera.rotateZ(cam.roll);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    // Project every visible actor's head to normalized screen coordinates so HUD pills/props never cover faces.
    const faceZones = [];
    const projV = new THREE.Vector3();
    for (const [aName, sDef] of Object.entries(shot.cast || {})) {
      const act = actors[aName];
      if (!act?.anchors?.head) continue;
      act.holder.updateMatrixWorld(true);
      act.anchors.head.getWorldPosition(projV);
      projV.project(camera);
      if (projV.z >= -1 && projV.z <= 1) {
        faceZones.push({ name: aName, nx: (projV.x + 1) * 0.5, ny: (1 - projV.y) * 0.5, sDef });
      }
    }

    const cap = captionAt(shot, t);
    const pop = cap ? 1 + 0.16 * Math.exp(-(t - cap.start) * 18) : 1;
    let words = [];
    if (cap) {
      let active = 0;
      for (let i = 0; i < cap.words.length; i++) if (t >= cap.words[i].start) active = i;
      words = cap.words.map((w, i) => ({ text: w.text, active: i === active }));
    }

    renderer.setRenderTarget(null);
    renderer.clear();
    if (S.whip && cam.whipBlur > 0.08) {
      S.whip.uniforms.strength.value = cam.whipBlur * 0.022;
      renderer.setRenderTarget(S.whip.rt);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(S.whip.scene, S.whip.camera);
    } else {
      renderer.render(scene, camera);
    }

    captions.draw(words, pop);
    S.hud?.draw(t, shot, activeEnv, faceZones);
    renderer.autoClear = false;
    if (S.hud) renderer.render(S.hud.scene, S.hud.camera);
    renderer.render(captions.scene, captions.camera);
    renderer.autoClear = true;
    void W;
    void H;
  },

  async streamFrame(t) {
    this.renderComposite(t);
    const gl = S.renderer.getContext();
    gl.readPixels(0, 0, S.W, S.H, gl.RGBA, gl.UNSIGNED_BYTE, S._rawBuf);
    const res = await fetch('/frame', { method: 'POST', body: S._rawBuf });
    if (!res.ok) throw new Error(`frame post failed: ${res.status}`);
    return true;
  },

  frame(t, format = 'png') {
    this.renderComposite(t);
    return format === 'jpeg'
      ? S.renderer.domElement.toDataURL('image/jpeg', 0.94)
      : S.renderer.domElement.toDataURL('image/png');
  },
};


const FX_MAX = 1500;
const FX_TAU = Math.PI * 2;
const hash01 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const CONFETTI_COLS = [[0.95, 0.29, 0.35], [1.0, 0.62, 0.16], [1.0, 0.88, 0.24], [0.35, 0.85, 0.29], [0.24, 0.78, 1.0], [0.49, 0.48, 1.0], [0.96, 0.33, 0.82]];

function collectBursts(tl, story = {}) {
  const out = [];
  const seriousCase = Boolean(story.caseInfo) || story.mood === 'suspense' || story.mood === 'sneaky';
  for (const shot of tl.shots || []) {
    const names = Object.keys(shot.cast || {});
    const primary = shot.cast?.[shot.cam?.a] || shot.cast?.[names[0]];
    for (const p of Object.values(shot.props || {})) {
      if (p.fall && p.at) out.push({ type: 'dust', t0: shot.start + shot.duration * 0.72, x: p.at[0], y: Math.max(0.12, (p.at[1] || 0) + 0.1), z: p.at[2] });
    }
    if (!seriousCase && /\b(glow|pulse|flash|magic|power|revers|portal|blast|light)\b/i.test(shot.line || '') && primary) {
      const to = primary.to || primary.at || [0, 0];
      out.push({ type: 'beam', t0: shot.start + 0.12, x: to[0], y: (primary.y0 || 0) + 0.1, z: to[1], col: '#60a5fa' });
      out.push({ type: 'confetti', t0: shot.start + 0.15, x: to[0], y: (primary.y0 || 0) + 1.8, z: to[1] });
    }
    for (const s of Object.values(shot.cast || {})) {
      const to = s.to || s.at;
      if (!to) continue;
      if (s.anim === 'run' && s.from) {
        out.push({ type: 'dust', t0: shot.start + shot.duration * 0.2, x: s.from[0], y: 0.08, z: s.from[1] });
        out.push({ type: 'dust', t0: shot.start + shot.duration * 0.65, x: to[0], y: 0.08, z: to[1] });
      }
      if (!seriousCase && (s.anim === 'cheer' || s.anim === 'clap')) out.push({ type: 'confetti', t0: shot.start + 0.2, x: to[0], y: (s.y0 || 0) + 2.1, z: to[1] });
      if ((s.anim === 'cower' || s.anim === 'collapse') && shot.cam?.shake) out.push({ type: 'ring', t0: shot.start + shot.duration * 0.5, x: to[0], y: (s.y0 || 0) + 0.06, z: to[1] });
    }
  }
  return out;
}

function updateFX(t) {
  if (!S.fxPoints) return;
  let n = 0;
  for (let bi = 0; bi < S.bursts.length; bi++) {
    const b = S.bursts[bi];
    if (b.type === 'ring') continue;
    const life = b.type === 'confetti' ? 1.5 : 0.75;
    const tau = t - b.t0;
    if (tau < 0 || tau > life) continue;
    const count = b.type === 'confetti' ? 70 : 26;
    for (let i = 0; i < count && n < FX_MAX; i++) {
      const r1 = hash01(bi * 997 + i * 3 + 1), r2 = hash01(bi * 997 + i * 3 + 2), r3 = hash01(bi * 997 + i * 3 + 3);
      let x, y, z, col;
      if (b.type === 'dust') {
        const ang = r1 * FX_TAU, sp = 0.5 + r2 * 1.3;
        const rad = sp * tau * (1 - 0.45 * (tau / life));
        x = b.x + Math.cos(ang) * rad;
        z = b.z + Math.sin(ang) * rad;
        y = Math.max(0.04, b.y + (0.25 + r3 * 0.7) * tau - 1.15 * tau * tau);
        col = [0.84, 0.75, 0.6];
      } else {
        const ang = r1 * FX_TAU, sp = 0.4 + r2 * 1.1;
        x = b.x + Math.cos(ang) * sp * tau;
        z = b.z + Math.sin(ang) * sp * tau;
        y = Math.max(0.05, b.y + (1.1 + r3 * 1.5) * tau - 2.4 * tau * tau + Math.sin(tau * 9 + i) * 0.05);
        col = CONFETTI_COLS[Math.floor(r3 * CONFETTI_COLS.length) % CONFETTI_COLS.length];
      }
      S.fxPos[n * 3] = x; S.fxPos[n * 3 + 1] = y; S.fxPos[n * 3 + 2] = z;
      S.fxCol[n * 3] = col[0]; S.fxCol[n * 3 + 1] = col[1]; S.fxCol[n * 3 + 2] = col[2];
      n++;
    }
  }
  S.fxPoints.geometry.setDrawRange(0, n);
  S.fxPoints.geometry.attributes.position.needsUpdate = true;
  S.fxPoints.geometry.attributes.color.needsUpdate = true;
  for (const { mesh, burst } of S.rings) {
    const tau = t - burst.t0;
    if (tau < 0 || tau > 0.8) { mesh.visible = false; continue; }
    mesh.visible = true;
    const sc = 0.4 + tau * 4.5;
    mesh.scale.set(sc, sc, sc);
    mesh.material.opacity = 0.75 * (1 - tau / 0.8);
  }
  for (const { mesh, burst } of (S.beams || [])) {
    const tau = t - burst.t0;
    if (tau < 0 || tau > 1.1) { mesh.visible = false; continue; }
    mesh.visible = true;
    const pulse = Math.sin(Math.min(1, tau / 1.1) * Math.PI);
    mesh.scale.set(0.7 + pulse * 0.9, 1, 0.7 + pulse * 0.9);
    mesh.material.opacity = 0.34 * pulse;
  }
}

function shotAt(t) {
  const shots = S.tl.shots;
  for (let i = shots.length - 1; i >= 0; i--) {
    if (t >= shots[i].start) return shots[i];
  }
  return shots[0];
}

function shotK(shot, t) {
  return clamp((t - shot.start) / shot.duration, 0, 1);
}

function applyShot(shot, t, actors) {
  for (const a of Object.values(actors)) {
    a.holder.visible = false;
    a.shadow.visible = false;
  }
  const k = shotK(shot, t);
  const e = smooth(k);

  // 1st-person POV narrator is strictly `hero` — secondary/opposite-gender bystanders NEVER lip-sync to hero's voice
  const cap = captionAt(shot, t);
  const names = Object.keys(shot.cast || {});
  const focusActor = names.includes(shot.cam?.a) ? shot.cam.a : names[0];
  const narratorName = 'hero';
  const activeWord = cap?.words.find((w) => t >= w.start - 0.05 && t <= w.end + 0.08);
  const talkProg = activeWord ? clamp((t - activeWord.start) / Math.max(0.01, activeWord.end - activeWord.start), 0, 1) : false;
  const poseBlend = smooth(clamp((t - shot.start) / 0.18, 0, 1));

  const partnerPos = {};
  for (const [n2, s2] of Object.entries(shot.cast || {})) {
    partnerPos[n2] = { x: lerp(s2.from[0], s2.to[0], e), z: lerp(s2.from[1], s2.to[1], e) };
  }
  const spkPos = partnerPos[focusActor];

  for (const [name, s] of Object.entries(shot.cast || {})) {
    const a = actors[name];
    if (!a) continue;
    a.holder.visible = true;
    const x = lerp(s.from[0], s.to[0], e);
    const z = lerp(s.from[1], s.to[1], e);
    const dist = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
    const jump = s.jump ? Math.sin(k * Math.PI) * 0.85 : 0;
    const y0 = lerp(s.yFrom ?? (s.y0 || 0), s.y0 || 0, e) + jump;
    const sc = lerp(s.scaleFrom ?? 1, s.scale ?? 1, e);
    a.holder.scale.setScalar(sc);
    a.h = a.baseH * sc;
    a.holder.position.set(x, y0, z);
    let yaw = lerpAngle(s.yawFrom, s.yawTo, e);
    if (dist <= 0.15 && name !== focusActor && spkPos && (shot.cam?.b === name || shot.cam?.type === 'over' || shot.cam?.type === 'two')) {
      yaw = Math.atan2(spkPos.x - x, spkPos.z - z);
    }
    a.holder.rotation.y = yaw;

    a.shadow.visible = true;
    a.shadow.position.set(x, y0 + 0.035, z);
    a.shadow.scale.setScalar(a.h * 0.55);

    let mode = s.anim || (dist > 0.15 ? 'walk' : 'idle');
    if (s.anim === 'auto') mode = dist > 0.15 ? 'walk' : 'idle';
    if (s.face && a.setFace) a.setFace(s.face);
    if (a.setBound) a.setBound(!!s.bound);
    const isNarrator = name === narratorName;
    const voiceIdx = shot.voice ?? shot.index;
    const loudArr = S.tl?.voiceLoudness?.[voiceIdx];
    const relFrame = Math.max(0, Math.round((t - ((shot.lineStart ?? shot.start) + (S.tl?.lead || 0))) * (S.tl?.fps || 30)));
    const frameLoudness = isNarrator && Array.isArray(loudArr) && relFrame < loudArr.length ? loudArr[relFrame] : null;
    let lookYaw = 0;
    const firstProp = Object.values(shot.props || {}).find((p) => p && p.show !== false);
    if (firstProp?.to && name === focusActor) {
      lookYaw = clamp(Math.atan2(firstProp.to[0] - x, Math.max(0.4, firstProp.to[2] - z)) * 0.45, -0.4, 0.4);
    } else if (name !== focusActor && actors[focusActor]) {
      lookYaw = clamp(Math.atan2(actors[focusActor].x - x, Math.max(0.4, actors[focusActor].z - z)) * 0.4, -0.4, 0.4);
    }
    a.update(t, mode, dist > 0.15 ? e * dist * 1.9 : (a.phaseOff || 0), isNarrator ? talkProg : false, poseBlend, {
      ...(frameLoudness !== null ? { loudness: frameLoudness } : {}),
      lookYaw,
    });

    a.x = x;
    a.z = z;
    a.y0 = y0;
    a.yaw = yaw;
  }

  S.town.resetProps();
  const FLOOR_PROPS = new Set(['tile', 'chest', 'clock', 'cage', 'mansion', 'shack', 'tower_block', 'car', 'van', 'police_car', 'vault_door', 'caution_tape', 'spotlight', 'cctv', 'tv', 'balloon', 'portal', 'money_stack', 'robot', 'rocket', 'arcade', 'rope', 'painting', 'uniform']);
  const FLOOR_NAME_RE = /\b(car|van|truck|plane|jet|helicopter|boat|raft|ship|table|desk|cabinet|safe|vault|statue|altar|pedestal|door|wall|gate|rack|machine|urn)\b/i;
  const spk = actors[focusActor];
  if (spk) spk.holder.updateMatrixWorld(true);
  // Allow only ONE hand-held prop per shot (prefer tools over flat paper notes) so props never stack.
  const propEntries = Object.entries(shot.props || {});
  const holdCandidate = propEntries
    .filter(([name, p]) => {
      if (!p || p.show === false || p.fall || !spk?.anchors?.hand) return false;
      const obj = S.town.props[name];
      if (!obj) return false;
      const dist = Math.hypot(p.from[0] - p.to[0], p.from[2] - p.to[2]);
      const isFloorOnly = FLOOR_PROPS.has(name) || FLOOR_NAME_RE.test(name) || (obj.userData?.scultaTarget > 1.3);
      return dist < 0.25 && (p.hold || !isFloorOnly);
    })
    .sort(([aName, a], [bName, b]) => {
      const aTool = aName !== 'note' && aName !== 'evidence_file' ? 1 : 0;
      const bTool = bName !== 'note' && bName !== 'evidence_file' ? 1 : 0;
      return (bTool - aTool) || (Number(Boolean(b.hold)) - Number(Boolean(a.hold)));
    })[0]?.[0] || '';
  for (const [name, p] of propEntries) {
    const obj = S.town.props[name];
    if (!obj) continue;
    const dist = Math.hypot(p.from[0] - p.to[0], p.from[2] - p.to[2]);
    const shouldHold = name === holdCandidate && dist < 0.25 && Boolean(spk?.anchors?.hand);
    // One hero prop per beat (cinematic-film rule): hide extra handheld props rather than dropping them behind feet.
    if (holdCandidate && name !== holdCandidate && !FLOOR_PROPS.has(name) && !FLOOR_NAME_RE.test(name)) {
      obj.visible = false;
      continue;
    }
    obj.visible = p.show !== false;
    if (shouldHold) {
      const hp = new THREE.Vector3();
      spk.anchors.hand.getWorldPosition(hp);
      obj.position.copy(hp);
      const hm = obj.userData?.holdMode || inferPropHoldMode(name) || 'tool';
      const rawDim = obj.userData?.rawMaxDim || obj.userData?.scultaTarget || 0.34;
      const reqScale = lerp(p.scaleFrom ?? 1.0, p.scale ?? 1.0, smooth(k));
      const safeScale = clampHeldScaleFactor(rawDim, hm, reqScale);
      if (hm === 'carry') {
        // Briefcase / parachute pack hangs cleanly from grip handle at side
        obj.scale.multiplyScalar(safeScale);
        obj.rotation.set(0, (spk.yaw || 0) + Math.PI * 0.5, Math.sin(t * 2.4) * 0.04);
      } else if (hm === 'paper') {
        // Note/ticket/folder/phone/cash held cleanly readable at lower-chest height without blocking face
        obj.position.x += Math.sin(spk.yaw || 0) * 0.14;
        obj.position.y += 0.10;
        obj.position.z += Math.cos(spk.yaw || 0) * 0.14;
        obj.scale.multiplyScalar(safeScale);
        obj.rotation.set(-0.18, (spk.yaw || 0) + 0.18, Math.sin(t * 3) * 0.03);
      } else if (name === 'flashlight') {
        obj.position.y -= 0.02;
        obj.scale.multiplyScalar(safeScale);
        obj.rotation.set(-0.25, spk.yaw || 0, Math.sin(t * 4) * 0.06);
      } else {
        // Tools (handcuffs, walkie-talkie, badge, key) stay glued right at the real hand anchor — never floating in mid-air
        obj.scale.multiplyScalar(safeScale);
        obj.rotation.set(-0.1, spk.yaw || 0, Math.sin(t * 4) * 0.04);
      }
    } else {
      const tt = p.fall ? k * k : smooth(k);
      const groundLift = p.from[1] <= 0.02 && p.to[1] <= 0.02 ? (obj.userData?.groundOffsetY || 0) : 0;
      obj.position.set(
        lerp(p.from[0], p.to[0], tt),
        lerp(p.from[1], p.to[1], tt) + groundLift,
        lerp(p.from[2], p.to[2], tt)
      );
      const ps = lerp(p.scaleFrom ?? 1, p.scale ?? 1, tt);
      obj.scale.multiplyScalar(ps);
      if (p.spin) obj.rotation.set(k * p.spin * 3, k * p.spin * 2, k * p.spin * 5);
      else if (p.rot) obj.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    }
  }
}

function snapshot(actors, shot) {
  const out = {};
  for (const name of Object.keys(shot.cast || {})) {
    const a = actors[name];
    if (a) out[name] = { x: a.x, z: a.z, y0: a.y0, h: a.h, yaw: a.yaw, headFrac: a.headFrac || 0.7 };
  }
  return out;
}

function makeWhipPost(W, H) {
  const rt = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const uniforms = { tDiffuse: { value: rt.texture }, strength: { value: 0.015 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform float strength;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv) * 0.30;
        c += texture2D(tDiffuse, vUv + vec2(strength, 0.0)) * 0.22;
        c += texture2D(tDiffuse, vUv - vec2(strength, 0.0)) * 0.22;
        c += texture2D(tDiffuse, vUv + vec2(strength * 2.0, 0.0)) * 0.13;
        c += texture2D(tDiffuse, vUv - vec2(strength * 2.0, 0.0)) * 0.13;
        gl_FragColor = c;
      }
    `,
    toneMapped: false,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  return { rt, scene, camera, uniforms };
}

function captionAt(shot, t) {
  const caps = shot.captions || [];
  for (let i = caps.length - 1; i >= 0; i--) {
    if (t >= caps[i].start) {
      if (t < caps[i].end) return caps[i];
      break;
    }
  }
  return null;
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function stripStudioWhiteBg(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return img;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  const idx = (x, y) => (y * w + x) * 4;
  const isBg = (p) => {
    const r = d[p], g = d[p + 1], b = d[p + 2], a = d[p + 3];
    if (a < 20) return true;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    return mx > 212 && mx - mn < 20;
  };
  // Only strip if image corners are actually a flat bright studio backdrop
  if (!isBg(idx(2, 2)) && !isBg(idx(w - 3, 2))) return img;
  // Clear tiny corner "ISO" label region first on bright studio backdrops
  const lw = Math.round(w * 0.22), lh = Math.round(h * 0.11);
  for (let y = 0; y < lh; y++) {
    for (let x = 0; x < lw; x++) d[idx(x, y) + 3] = 0;
  }
  // Flood-fill neutral bright studio background from outer borders inward
  const seen = new Uint8Array(w * h);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const pos = y * w + x;
    if (seen[pos]) return;
    const p = pos * 4;
    if (!isBg(p)) return;
    seen[pos] = 1;
    stack.push(pos);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const pos = stack.pop();
    d[pos * 4 + 3] = 0;
    const x = pos % w;
    const y = (pos - x) / w;
    push(x - 1, y); push(x + 1, y); push(x, y - 1); push(x, y + 1);
  }
  ctx.putImageData(id, 0, 0);
  return c;
}

async function loadScultaCutawayImages(cutawaysMap = {}) {
  const out = {};
  await Promise.all(
    Object.entries(cutawaysMap).map(async ([name, b64]) => {
      if (!b64) return;
      try {
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = `data:image/png;base64,${b64}`;
        });
        out[name] = stripStudioWhiteBg(img);
      } catch (err) {
        console.warn(`[sculta] cutaway image failed for ${name}: ${err?.message || err}`);
      }
    })
  );
  return out;
}

async function loadRealPhotoImages(realPhotos = {}) {
  const out = {};
  await Promise.all(
    Object.entries(realPhotos).map(async ([id, meta]) => {
      if (!meta?.dataUrl) return;
      try {
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = meta.dataUrl;
        });
        if (meta.depthGrid?.data && meta.depthGrid?.w && meta.depthGrid?.h) {
          const bin = atob(meta.depthGrid.data);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          img._depthBytes = bytes;
          img._depthW = meta.depthGrid.w;
          img._depthH = meta.depthGrid.h;
        }
        out[id] = img;
      } catch (err) {
        console.warn(`[photos] image load failed for ${id}: ${err?.message || err}`);
      }
    })
  );
  return out;
}

async function loadScultaProps(town, scultaAssets) {
  const propsMap = town.props;
  const loader = new GLTFLoader();
  for (const [name, b64] of Object.entries(scultaAssets)) {
    try {
      // Never let a Sculta fallback overwrite a built-in realistic PBR prop.
      if (propsMap[name]?.userData?.isRealistic) continue;
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const gltf = await loader.parseAsync(bin.buffer, '');
      const model = gltf.scene;
      const target = resolvePropTargetSize(name, 1);
      const castShadows = target >= 0.25;
      model.traverse((node) => {
        if (node.isMesh) {
          node.castShadow = castShadows;
          node.receiveShadow = true;
        }
      });
      const box3 = new THREE.Box3().setFromObject(model);
      const sz = new THREE.Vector3();
      const ctr = new THREE.Vector3();
      box3.getSize(sz);
      box3.getCenter(ctr);
      const maxDim = Math.max(0.01, sz.x, sz.y, sz.z);

      if (name === '__arch_sign' && town.archBoard && town.archBoard.parent) {
        const sc = resolvePropTargetSize('__arch_sign', maxDim) / maxDim;
        model.position.set(-ctr.x * sc, -ctr.y * sc, -ctr.z * sc);
        model.scale.setScalar(sc);
        const plaqueWrap = new THREE.Group();
        plaqueWrap.position.copy(town.archBoard.position);
        plaqueWrap.add(model);
        town.archBoard.visible = false;
        town.archBoard.parent.add(plaqueWrap);
        continue;
      }

      if (name.startsWith('__struct__')) {
        const sName = name.slice('__struct__'.length);
        const structHolder = town.structures?.[sName];
        if (structHolder) {
          const origBox = new THREE.Box3().setFromObject(structHolder);
          const origSz = new THREE.Vector3();
          origBox.getSize(origSz);
          const origMax = Math.max(origSz.x, origSz.y, origSz.z);
          const structTarget = Math.max(2.0, Math.min(12.0, origMax > 0 ? origMax : 4.0));
          const sc = structTarget / maxDim;
          model.position.set(-ctr.x * sc, -box3.min.y * sc, -ctr.z * sc);
          model.scale.setScalar(sc);
          while (structHolder.children.length) structHolder.remove(structHolder.children[0]);
          structHolder.add(model);
        }
        continue;
      }

      const sizedTarget = resolvePropTargetSize(name, maxDim);
      const sc = sizedTarget / maxDim;
      const wrapper = new THREE.Group();
      model.position.set(-ctr.x * sc, -box3.min.y * sc, -ctr.z * sc);
      model.scale.setScalar(sc);
      wrapper.add(model);

      let holder = propsMap[name];
      if (holder) {
        while (holder.children.length) holder.remove(holder.children[0]);
      } else {
        holder = new THREE.Group();
        holder.visible = false;
        propsMap[name] = holder;
        town.root.add(holder);
      }
      holder.userData.scultaTarget = sizedTarget;
      holder.userData.rawMaxDim = sizedTarget;
      holder.userData.holdMode = inferPropHoldMode(name);
      holder.userData.groundOffsetY = 0;
      holder.add(wrapper);
    } catch (e) {
      console.warn('sculta glb load failed', name, e?.message);
    }
  }
}

// --- depth of field post pass ------------------------------------------------
function makePost(W, H) {
  const rt = new THREE.WebGLRenderTarget(W, H, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType),
  });
  rt.depthTexture.format = THREE.DepthFormat;

  const postScene = new THREE.Scene();
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  const uniforms = {
    tDiffuse: { value: rt.texture },
    tDepth: { value: rt.depthTexture },
    texel: { value: new THREE.Vector2(1 / W, 1 / H) },
    focusDist: { value: 6 },
    focusSpan: { value: 6 },
    camNear: { value: 0.1 },
    camFar: { value: 400 },
    blurMax: { value: 3.0 },
    time: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform sampler2D tDepth;
      uniform vec2 texel;
      uniform float focusDist, focusSpan, camNear, camFar, blurMax, time;

      float linearDepth(vec2 uv){
        float z = texture2D(tDepth, uv).x;
        float ndc = z * 2.0 - 1.0;
        return (2.0 * camNear * camFar) / (camFar + camNear - ndc * (camFar - camNear));
      }
      float coc(vec2 uv){
        float d = linearDepth(uv);
        // in front of the focus plane falls off faster than behind it
        float s = d < focusDist ? (focusDist - d) / (focusSpan * 0.5) : (d - focusDist) / (focusSpan * 1.7);
        return clamp(s, 0.0, 1.0);
      }
      vec3 toSRGB(vec3 c){
        return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), c));
      }
      // everything below happens in display space, where these numbers look right
      vec3 grade(vec3 col, vec2 uv){
        float blur = coc(uv);
        vec3 c = toSRGB(col);
        // Combine lightweight optical depth-of-field bokeh with highlight bloom
        vec2 o = texel * mix(2.2, blurMax * 1.4, blur);
        vec3 s1 = toSRGB(texture2D(tDiffuse, uv + vec2(o.x, o.y)).rgb);
        vec3 s2 = toSRGB(texture2D(tDiffuse, uv + vec2(-o.x, o.y)).rgb);
        vec3 s3 = toSRGB(texture2D(tDiffuse, uv + vec2(o.x, -o.y)).rgb);
        vec3 s4 = toSRGB(texture2D(tDiffuse, uv + vec2(-o.x, -o.y)).rgb);
        vec3 avg = (s1 + s2 + s3 + s4) * 0.25;
        c = mix(c, avg, blur * 0.45);
        vec3 bloom = max(vec3(0.0), avg - vec3(0.72));
        c += bloom * 0.38;
        c = (c - 0.5) * 1.09 + 0.5;
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(luma), c, 1.06);
        float vig = 1.0 - smoothstep(0.30, 0.94, length(uv - 0.5));
        c *= mix(0.80, 1.0, vig);
        float grain = fract(sin(dot(uv * vec2(1024.0, 768.0) + time, vec2(12.9898, 78.233))) * 43758.5453);
        c += (grain - 0.5) * 0.015;
        return clamp(c, 0.0, 1.0);
      }
      void main(){
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        gl_FragColor = vec4(grade(col, vUv), 1.0);
      }
    `,
  });
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));

  return {
    rt,
    scene: postScene,
    camera: postCamera,
    uniforms,
    set focus(v) { uniforms.focusDist.value = v; uniforms.focusSpan.value = Math.max(3, v * 0.6); },
    set near(v) { uniforms.camNear.value = v; },
    set far(v) { uniforms.camFar.value = v; },
    set time(v) { uniforms.time.value = v; },
  };
}
