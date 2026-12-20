import * as THREE from 'three';
import { buildTown } from './town.js';
import { makeAvatar } from './avatar.js';
import { computeCamera } from './camera.js';
import { Captions } from './captions.js';
import { clamp, lerp, smooth, discTexture } from './util.js';
import { smootherstep, jumpArc, jumpSquash, fallY, fallTiming, verticalMove, springDecay, dragParticle, bounceY } from './physics.js';

const S = {};

window.studio = {
  async init({ story, timeline }) {
    S.story = story;
    S.tl = timeline;
    const W = (S.W = timeline.width);
    const H = (S.H = timeline.height);
    const q = story.quality || {};

    const renderer = new THREE.WebGLRenderer({
      antialias: q.msaa !== false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = q.shadows !== false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);
    S.renderer = renderer;

    const scene = new THREE.Scene();
    S.scene = scene;
    const camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 400);
    S.camera = camera;

    const sun = new THREE.DirectionalLight('#fff4dc', 2.15);
    sun.position.set(14, 22, 11);
    sun.castShadow = renderer.shadowMap.enabled;
    const sm = 1024;
    sun.shadow.mapSize.set(sm, sm);
    sun.shadow.camera.left = -26;
    sun.shadow.camera.right = 26;
    sun.shadow.camera.top = 26;
    sun.shadow.camera.bottom = -26;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 90;
    sun.shadow.bias = -0.0009;
    sun.shadow.normalBias = 0.05;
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
      morning:   { sun: '#fff1d6', sunI: 2.0, sunPos: [10, 16, 12], hemi: 1.0, amb: 0.28 },
      noon:      { sun: '#fff6e0', sunI: 2.3, sunPos: [6, 26, 8], hemi: 1.05, amb: 0.3 },
      afternoon: { sun: '#ffecca', sunI: 2.05, sunPos: [16, 18, 10], hemi: 0.95, amb: 0.26 },
      dusk:      { sun: '#ffb37a', sunI: 1.55, sunPos: [18, 8, 12], hemi: 0.75, amb: 0.2 },
      night:     { sun: '#9cb8ff', sunI: 1.05, sunPos: [-10, 16, 10], hemi: 0.55, amb: 0.28 },
      space:     { sun: '#dbe8ff', sunI: 1.35, sunPos: [12, 20, 10], hemi: 0.5, amb: 0.25 },
      redalert:  { sun: '#ff8a5b', sunI: 1.8, sunPos: [10, 14, 10], hemi: 0.7, amb: 0.3 },
    };
    // Painted cards are unlit sprites, so the shot's light grade is baked
    // onto them as a tint (dim blue at night, warm at dusk, ...).
    const LIGHT_TINT = {
      morning: ['#ffffff', 1], noon: ['#fff6e8', 1], afternoon: ['#ffedd6', 0.97],
      dusk: ['#ffb98a', 0.92], night: ['#8fb0e8', 0.62], space: ['#a8c4f0', 0.7], redalert: ['#ff9a72', 0.85],
    };
    const applyLighting = (name) => {
      const lp = lightPresets[name] || lightPresets.morning;
      sun.color.set(lp.sun); sun.intensity = lp.sunI; sun.position.set(...lp.sunPos);
      hemi.intensity = lp.hemi; amb.intensity = lp.amb;
      if (S._tintName !== name) {
        S._tintName = name;
        const [hex, v] = LIGHT_TINT[name] || LIGHT_TINT.morning;
        const col = new THREE.Color(hex).multiplyScalar(v);
        for (const a of Object.values(S.actors || {})) a.setTint?.(col);
      }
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
    for (const [name, def] of Object.entries(story.cast || {})) {
      const av = makeAvatar(def);
      const holder = new THREE.Group();
      holder.add(av.group);
      holder.visible = false;
      scene.add(holder);
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.9 })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.visible = false;
      scene.add(shadow);
      let ph = 0;
      for (const ch of name) ph = (ph * 31 + ch.charCodeAt(0)) % 997;
      S.actors[name] = { ...av, holder, shadow, baseH: av.height, h: av.height, y0: 0, yaw: 0, x: 0, z: 0, phaseOff: (ph % 100) / 10 };
    }

    // one-shot particle bursts (dust / confetti / shock rings), pixelfx-style
    // patterns rebuilt as deterministic 3D points: every particle is a pure
    // function of time, seeded per burst, so frames stay reproducible
    S.bursts = collectBursts(timeline);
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

    if (q.dof !== false) S.post = makePost(W, H);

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

  frame(t, format = 'png') {
    const { tl, actors, scene, camera, renderer, captions } = S;
    const shot = shotAt(t);
    const activeEnv = shot.env || S.story.env || {};
    const k = shotK(shot, t);
    const bScale = shot.buildingScale
      ? lerp(shot.buildingScale.from, shot.buildingScale.to, smooth(k))
      : (activeEnv.buildingScale ?? 1);
    S.town.setEnv({ ...activeEnv, buildingScale: bScale });
    S.applyLighting(activeEnv.lighting || S.story.env?.lighting || 'morning');
    applyShot(shot, t, actors);
    updateFX(t);

    const cam = computeCamera(shot.cam, snapshot(actors, shot), shotK(shot, t), t);
    camera.fov = cam.fov;
    camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
    camera.lookAt(cam.target[0], cam.target[1], cam.target[2]);
    if (cam.roll) camera.rotateZ(cam.roll);
    camera.updateProjectionMatrix();

    S.town.update(t, camera.position);
    // painted cards show the back of the head when the camera is behind the
    // actor (over-shoulder / follow shots), front otherwise
    for (const a of Object.values(actors)) {
      if (!a.holder.visible || !a.setBackView) continue;
      const dx = camera.position.x - a.x, dz = camera.position.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const back = (Math.sin(a.yaw) * dx + Math.cos(a.yaw) * dz) / len < -0.25;
      if (a._back !== back) { a._back = back; a.setBackView(back); }
    }

    const cap = captionAt(shot, t);
    const pop = cap ? 1 + 0.16 * Math.exp(-(t - cap.start) * 18) : 1;
    let words = [];
    if (cap) {
      let active = 0;
      for (let i = 0; i < cap.words.length; i++) if (t >= cap.words[i].start) active = i;
      words = cap.words.map((w, i) => ({ text: w.text, active: i === active }));
    }

    if (S.post) {
      S.post.focus = cam.focus;
      S.post.near = camera.near;
      S.post.far = camera.far;
      S.post.time = t;
      renderer.setRenderTarget(S.post.rt);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(S.post.scene, S.post.camera);
    } else {
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(scene, camera);
    }

    captions.draw(words, pop);
    renderer.autoClear = false;
    renderer.render(captions.scene, captions.camera);
    renderer.autoClear = true;

    void tl;
    return format === 'jpeg'
      ? renderer.domElement.toDataURL('image/jpeg', 0.94)
      : renderer.domElement.toDataURL('image/png');
  },
};


const FX_MAX = 1500;
const FX_TAU = Math.PI * 2;
const hash01 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const CONFETTI_COLS = [[0.95, 0.29, 0.35], [1.0, 0.62, 0.16], [1.0, 0.88, 0.24], [0.35, 0.85, 0.29], [0.24, 0.78, 1.0], [0.49, 0.48, 1.0], [0.96, 0.33, 0.82]];

function collectBursts(tl) {
  const out = [];
  for (const shot of tl.shots || []) {
    const names = Object.keys(shot.cast || {});
    const primary = shot.cast?.[shot.cam?.a] || shot.cast?.[names[0]];
    for (const p of Object.values(shot.props || {})) {
      if (p.fall && p.at) {
        // dust puffs at the real first-impact time of the ballistic fall
        const fromY = p.from ? p.from[1] : p.at[1];
        const t0 = shot.start + fallTiming(fromY - p.at[1], shot.duration).impactTau;
        out.push({ type: 'dust', t0, x: p.at[0], y: Math.max(0.12, (p.at[1] || 0) + 0.1), z: p.at[2] });
      }
    }
    if (/\b(glow|pulse|flash|magic|power|revers|portal|blast|light)\b/i.test(shot.line || '') && primary) {
      const to = primary.to || primary.at || [0, 0];
      out.push({ type: 'beam', t0: shot.start + 0.12, x: to[0], y: (primary.y0 || 0) + 0.1, z: to[1], col: '#60a5fa' });
      out.push({ type: 'confetti', t0: shot.start + 0.15, x: to[0], y: (primary.y0 || 0) + 1.8, z: to[1] });
    }
    for (const s of Object.values(shot.cast || {})) {
      const to = s.to || s.at;
      if (!to) continue;
      if (s.anim === 'cheer' || s.anim === 'clap') out.push({ type: 'confetti', t0: shot.start + 0.2, x: to[0], y: (s.y0 || 0) + 2.1, z: to[1] });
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
        // draggy dust kicked outward: rises a touch, stalls, settles to the floor
        const ang = r1 * FX_TAU, sp = 0.5 + r2 * 1.3;
        [x, y, z] = dragParticle(
          [b.x, b.y, b.z],
          [Math.cos(ang) * sp, 0.25 + r3 * 0.7, Math.sin(ang) * sp],
          tau, { drag: 1.9, gravity: 1.15, floorY: 0.04 }
        );
        col = [0.84, 0.75, 0.6];
      } else {
        // confetti: projectile launch, light air drag, small floor bounces
        const ang = r1 * FX_TAU, sp = 0.4 + r2 * 1.1;
        const f = (1 - Math.exp(-0.6 * tau)) / 0.6;
        x = b.x + Math.cos(ang) * sp * f;
        z = b.z + Math.sin(ang) * sp * f;
        y = Math.max(0.04, bounceY(tau, b.y, 1.1 + r3 * 1.5, 4.8, 0.05, 0.25) + Math.sin(tau * 9 + i) * 0.04);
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
  const e = smootherstep(k);

  // whoever the camera points at is the one saying the line
  const cap = captionAt(shot, t);
  const names = Object.keys(shot.cast || {});
  const speaker = names.includes(shot.cam?.a) ? shot.cam.a : names[0];
  const activeWord = cap?.words.find((w) => t >= w.start - 0.05 && t <= w.end + 0.08);
  const talkProg = activeWord ? clamp((t - activeWord.start) / Math.max(0.01, activeWord.end - activeWord.start), 0, 1) : false;
  const poseBlend = smooth(clamp((t - shot.start) / 0.18, 0, 1));

  for (const [name, s] of Object.entries(shot.cast || {})) {
    const a = actors[name];
    if (!a) continue;
    a.holder.visible = true;
    const x = lerp(s.from[0], s.to[0], e);
    const z = lerp(s.from[1], s.to[1], e);
    const dist = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
    // vertical physics: jumps follow a projectile arc, rises ease out
    // (float-up), descents accelerate and land with a bounce + squash
    const yFromRaw = s.yFrom ?? (s.y0 || 0);
    const yToRaw = s.y0 || 0;
    const vm = verticalMove(k, yFromRaw, yToRaw, shot.duration);
    let y0 = vm.y;
    let squash = 0;
    if (s.jump) {
      y0 += jumpArc(k, 0.85);
      squash = jumpSquash(k, shot.duration, 0.85);
    }
    if (vm.impactTau !== null) {
      const lt = (t - shot.start) - vm.impactTau;
      if (lt >= 0) squash += -0.16 * springDecay(lt);
    }
    a.setSquash?.(squash);
    const sc = lerp(s.scaleFrom ?? 1, s.scale ?? 1, e);
    a.holder.scale.setScalar(sc);
    a.h = a.baseH * sc;
    a.holder.position.set(x, y0, z);
    const yaw = lerpAngle(s.yawFrom, s.yawTo, e);
    a.holder.rotation.y = yaw;

    a.shadow.visible = true;
    a.shadow.position.set(x, y0 + 0.035, z);
    a.shadow.scale.setScalar(a.h * 0.55);

    let mode = s.anim || (dist > 0.15 ? 'walk' : 'idle');
    if (s.anim === 'auto') mode = dist > 0.15 ? 'walk' : 'idle';
    if (s.face && a.setFace) a.setFace(s.face);
    // gait phase is distance travelled (e*dist), so footsteps track the body
    a.update(t, mode, dist > 0.15 ? e * dist : (a.phaseOff || 0), name === speaker ? talkProg : false, poseBlend);

    a.x = x;
    a.z = z;
    a.y0 = y0;
    a.yaw = yaw;
  }

  S.town.resetProps();
  const FLOOR_PROPS = new Set(['tile', 'chest', 'clock', 'cage', 'mansion', 'shack', 'tower_block', 'car', 'police_car', 'vault_door', 'caution_tape', 'spotlight', 'cctv', 'tv', 'balloon', 'portal', 'money_stack', 'robot', 'rocket', 'arcade']);
  const spk = actors[speaker];
  if (spk) spk.holder.updateMatrixWorld(true);
  for (const [name, p] of Object.entries(shot.props || {})) {
    const obj = S.town.props[name];
    if (!obj) continue;
    obj.visible = p.show !== false;
    const dist = Math.hypot(p.from[0] - p.to[0], p.from[2] - p.to[2]);
    const shouldHold = !p.fall && dist < 0.25 && spk?.anchors?.hand && (p.hold || !FLOOR_PROPS.has(name));
    if (shouldHold) {
      const hp = new THREE.Vector3();
      spk.anchors.hand.getWorldPosition(hp);
      obj.position.copy(hp);
      obj.scale.multiplyScalar(lerp(p.scaleFrom ?? 0.65, p.scale ?? 0.65, smooth(k)));
      obj.rotation.set(0, spk.yaw || 0, Math.sin(t * 5) * 0.12);
    } else if (p.fall) {
      // ballistic fall: wind-up, gravity, impact, decaying bounces
      const tau = t - shot.start;
      const fy = fallY(tau, p.from[1], p.to[1], shot.duration);
      obj.position.set(
        lerp(p.from[0], p.to[0], fy.progress),
        fy.y,
        lerp(p.from[2], p.to[2], fy.progress)
      );
      const ps = lerp(p.scaleFrom ?? 1, p.scale ?? 1, fy.progress);
      obj.scale.multiplyScalar(ps);
      const lt = tau - fy.impactTau;
      if (lt > 0) { // landing squash rings down after impact
        const sd = springDecay(lt);
        obj.scale.y *= 1 - 0.16 * sd;
        obj.scale.x *= 1 + 0.09 * sd;
        obj.scale.z *= 1 + 0.09 * sd;
      }
      if (p.spin) {
        const wob = lt > 0 ? Math.sin(lt * 18) * 0.07 * Math.exp(-lt * 4) : 0;
        obj.rotation.set(fy.progress * p.spin * 3 + wob, fy.progress * p.spin * 2, fy.progress * p.spin * 5 + wob * 0.6);
      } else if (p.rot) obj.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    } else {
      const tt = smooth(k);
      obj.position.set(
        lerp(p.from[0], p.to[0], tt),
        lerp(p.from[1], p.to[1], tt),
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
    if (a) out[name] = { x: a.x, z: a.z, y0: a.y0, h: a.h, yaw: a.yaw };
  }
  return out;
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
        vec3 c = toSRGB(col);
        // Fast 4-tap highlight halo so streetlamps, screens, lava, and magic beams glow
        vec2 o = texel * 5.0;
        vec3 s1 = toSRGB(texture2D(tDiffuse, uv + vec2(o.x, o.y)).rgb);
        vec3 s2 = toSRGB(texture2D(tDiffuse, uv + vec2(-o.x, o.y)).rgb);
        vec3 s3 = toSRGB(texture2D(tDiffuse, uv + vec2(o.x, -o.y)).rgb);
        vec3 s4 = toSRGB(texture2D(tDiffuse, uv + vec2(-o.x, -o.y)).rgb);
        vec3 bloom = max(vec3(0.0), (s1 + s2 + s3 + s4) * 0.25 - vec3(0.72));
        c += bloom * 0.35;
        c = (c - 0.5) * 1.07 + 0.5;
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(luma), c, 1.09);
        float vig = 1.0 - smoothstep(0.32, 0.96, length(uv - 0.5));
        c *= mix(0.84, 1.0, vig);
        float grain = fract(sin(dot(uv * vec2(1024.0, 768.0) + time, vec2(12.9898, 78.233))) * 43758.5453);
        c += (grain - 0.5) * 0.012;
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
