import * as THREE from 'three';
import { charTexture, normalizeSpec, posePoints, CW, CH, FEET_Y } from './cartoon.js';
import { clamp, lerp } from './util.js';
import { stridePhase } from './physics.js';

const SKIN_DEFAULT = '#f3c9a4';
const FEET_FRAC = (CH - FEET_Y) / CH;

// Painted cartoon-card character (midwest locked look) on a camera-facing
// sprite. The public interface is unchanged from the old blocky avatar:
// makeAvatar(def) -> { group, height, parts, anchors, update, setFace },
// plus optional setSquash / setBackView / setTint hooks used by main.js.
// update(t, mode, phase, talking, blend): for gait modes (walk/run/sneak)
// `phase` is DISTANCE TRAVELLED in world units — the cycle is derived from
// it via stridePhase(), so feet never slide. Other modes run on t + phase.
export function makeAvatar(def = {}) {
  const s = clamp(Number(def.height) || 1, 0.35, 4.0);
  const topKind = def.topKind || (def.jacket ? 'suit' : (def.hairStyle === 'cap' || def.hairStyle === 'hood' ? 'hoodie' : 'tee'));
  const shoeColor = def.shoeColor || (def.shirt || '#2563eb');
  const hs = s < 0.75 ? 1.18 : s < 1.4 ? 1.08 : s < 2.2 ? 1.0 : 0.92;

  const group = new THREE.Group();
  const material = new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.04, depthWrite: true });
  const sprite = new THREE.Sprite(material);
  sprite.center.set(0.5, FEET_FRAC);
  const heightWorld = 2.4 * s; // matches the old blocky bounds, so framing is unchanged
  sprite.scale.set((heightWorld * CW) / CH, heightWorld, 1);
  group.add(sprite);

  const anchors = { head: new THREE.Object3D(), handR: new THREE.Object3D() };
  group.add(anchors.head, anchors.handR);

  const state = { face: def.face || 'smile', squash: 0, back: false };
  let seed = 0;
  for (const ch of String(def.skin || def.shirt || '')) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
  const blinkPeriod = 2.4 + (seed % 120) / 100;

  function update(t, mode = 'idle', phase = 0, talking = false, blend = 1) {
    const p = t + phase; // performance clock for non-gait modes
    const rawB = clamp(blend, 0, 1);
    const gaitModes = mode === 'walk' || mode === 'run' || mode === 'sneak' || mode === 'collapse' || mode === 'float';
    const b = gaitModes ? rawB : (rawB < 1 ? 1 + Math.sin(rawB * Math.PI * 1.35) * 0.14 * (1 - rawB) - (1 - rawB) * (1 - rawB) : 1);
    const blinking = (t + (seed % 200) / 100) % blinkPeriod > blinkPeriod - 0.12;
    const talkProg = typeof talking === 'number' ? talking : null;

    // Gait cycles from distance travelled, not time (no foot sliding).
    const gait = mode === 'run' ? stridePhase(phase, 1.9) : mode === 'sneak' ? stridePhase(phase, 1.1) : stridePhase(phase, 1.5);

    const P = (o) => ({
      swing: o.swing || 0, armSwing: o.armSwing || 0, bounce: o.bounce || 0,
      lean: o.lean || 0, twist: o.twist || 0, headPitch: o.headPitch || 0,
      bodyPitch: o.bodyPitch || 0, armOut: o.armOut || [0, 0], armLift: o.armLift || [0, 0],
      bend: o.bend || [0.45, 0.45], knee: o.knee || [0.14, 0.14],
      sit: o.sit || 0, collapseAmt: o.collapseAmt || 0,
    });
    const idle = P({ bounce: Math.sin(p * 1.8) * 0.012, armSwing: Math.sin(p * 1.4) * 0.06, armOut: [-0.04, 0.04] });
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
      const sn = Math.sin(gait);
      M = P({ swing: sn * 0.62, armSwing: Math.sin(gait - 0.7) * 0.45, bounce: Math.abs(sn) * 0.035, twist: sn * 0.16, knee: [0.16, 0.16] });
      hairLag = Math.cos(gait) * 0.055;
    } else if (mode === 'run') {
      const sn = Math.sin(gait);
      M = P({ swing: sn * 0.9, armSwing: Math.sin(gait - 0.8) * 0.85, bounce: Math.abs(sn) * 0.07, lean: 0.14, twist: sn * 0.22, knee: [0.4, 0.4] });
      hairLag = Math.cos(gait) * 0.07;
    } else if (mode === 'jump') {
      M = P({ swing: -0.5, armLift: [-0.9 + Math.sin(p * 5) * 0.15, -0.9 + Math.sin(p * 5 + 1) * 0.15], knee: [0.5, 0.5] });
      hairLag = -0.16;
    } else if (mode === 'point') {
      M = P({ armSwing: Math.sin(p * 1.2) * 0.05, armLift: [0, -1.55 + Math.sin(p * 3.2) * 0.07], armOut: [0, 0.25], bend: [0.45, 0.05] });
    } else if (mode === 'shrug') {
      const w = Math.sin(p * 2.4) * 0.06;
      M = P({ armOut: [-0.55 + w, 0.55 - w], armLift: [-0.35, -0.35] });
    } else if (mode === 'cheer') {
      const w1 = Math.sin(p * 7), w2 = Math.sin(p * 7 + 1.4);
      M = P({ armLift: [-2.5 + w1 * 0.3, -2.5 + w2 * 0.3], armOut: [-0.2 + w1 * 0.12, 0.2 + w2 * 0.12], bounce: Math.abs(Math.sin(p * 7)) * 0.06 });
      hairLag = Math.sin(p * 7 - 0.9) * 0.07;
    } else if (mode === 'cower') {
      M = P({ lean: 0.22 + Math.sin(p * 2.2) * 0.03, armLift: [-2.1, -2.1], swing: 0.15, bounce: Math.sin(p * 24) * 0.004, bend: [4.4, 4.4] });
      hairLag = 0.1;
    } else if (mode === 'wave') {
      M = P({ armLift: [0, -2.4], armOut: [0, 0.35 + Math.sin(p * 9) * 0.32], bounce: Math.abs(Math.sin(p * 4.5)) * 0.03, bend: [0.45, -0.5] });
    } else if (mode === 'laugh') {
      const b2 = Math.abs(Math.sin(p * 11));
      M = P({ headPitch: -0.28 + b2 * 0.08, lean: -0.1, bounce: b2 * 0.045, armLift: [-0.55, -0.55], armOut: [-0.2, 0.2] });
      hairLag = -0.09;
    } else if (mode === 'cry') {
      M = P({ headPitch: 0.24, lean: 0.16, armLift: [-2.15 + Math.sin(p * 14) * 0.06, -2.15 - Math.sin(p * 14) * 0.06], bounce: Math.sin(p * 18) * 0.01, bend: [3.6, 3.6] });
    } else if (mode === 'eat') {
      const bite = Math.sin(p * 7.5);
      M = P({ armLift: [-0.15, -1.7 + bite * 0.28], armOut: [0, -0.35], headPitch: bite * 0.12, bend: [0.45, 2.7] });
    } else if (mode === 'climb') {
      const sn = Math.sin(p * 7.5);
      M = P({ swing: sn * 0.7, armLift: [-1.8 + sn * 0.65, -1.8 - sn * 0.65], bounce: Math.abs(sn) * 0.04, knee: [0.2 + 0.5 * Math.max(0, sn), 0.2 + 0.5 * Math.max(0, -sn)] });
    } else if (mode === 'float') {
      M = P({ bounce: 0.28 + Math.sin(p * 2.6) * 0.14, armOut: [-0.65 + Math.sin(p * 3) * 0.1, 0.65 - Math.sin(p * 3) * 0.1], swing: Math.sin(p * 2.2) * 0.2, lean: 0.08 });
      hairLag = -0.12;
    } else if (mode === 'sit') {
      M = P({ bounce: -0.45, swing: -1.35, armLift: [-0.25, -0.25], lean: -0.05, sit: 1 });
    } else if (mode === 'collapse') {
      M = P({ bodyPitch: Math.PI * 0.48, bounce: 0.28, armOut: [-0.6, 0.6], swing: 0.12, collapseAmt: 1 });
    } else if (mode === 'clap') {
      const c = Math.abs(Math.sin(p * 9));
      M = P({ armLift: [-1.35, -1.35], armOut: [0.35 - c * 0.35, -0.35 + c * 0.35], bounce: c * 0.025 });
    } else if (mode === 'sneak') {
      const sn = Math.sin(gait);
      M = P({ lean: 0.28, bounce: -0.08 + Math.abs(sn) * 0.02, swing: sn * 0.4, armLift: [-0.5, -0.5], armOut: [-0.25, 0.25], knee: [0.25, 0.25] });
    }

    const swingVal = lerp(idle.swing, M.swing, b);
    const armSwing = lerp(idle.armSwing, M.armSwing, b);
    const bounce = lerp(idle.bounce, M.bounce, b);
    const lean3d = lerp(idle.lean, M.lean, b);
    const twist = lerp(idle.twist, M.twist, b);
    const headPitch = lerp(idle.headPitch, M.headPitch, b);
    const armOut = [lerp(idle.armOut[0], M.armOut[0], b), lerp(idle.armOut[1], M.armOut[1], b)];
    const armLift = [lerp(idle.armLift[0], M.armLift[0], b), lerp(idle.armLift[1], M.armLift[1], b)];
    const bend = [lerp(idle.bend[0], M.bend[0], b), lerp(idle.bend[1], M.bend[1], b)];
    const knee = [lerp(idle.knee[0], M.knee[0], b), lerp(idle.knee[1], M.knee[1], b)];
    const sitAmt = lerp(idle.sit, M.sit, b);
    const collapseAmt = lerp(idle.collapseAmt, M.collapseAmt, b);

    // 3D pose numbers -> 2D card angles (canvas convention: 0 = limb down,
    // positive rotates toward canvas +x/right).
    const armAngle = (i) => {
      const side = i === 0 ? -1 : 1;
      const raised = Math.max(0, -armLift[i]);
      const u = side * (0.14 + raised * 0.78) + armOut[i] * 0.9 + (i === 0 ? armSwing * 0.3 : -armSwing * 0.3);
      return { u, f: u - side * bend[i] };
    };
    const aL = armAngle(0);
    const aR = armAngle(1);

    let nod = 0;
    if (talking) nod = talkProg !== null ? Math.sin(talkProg * Math.PI) : Math.sin(p * 9);
    let sq = state.squash;
    if (mode === 'walk' || mode === 'run' || mode === 'sneak') sq -= 0.05 * Math.abs(Math.sin(gait)) ** 2;
    if (mode === 'jump') sq += 0.1 * b;

    const raw = {
      skin: def.skin || SKIN_DEFAULT,
      shirt: def.shirt || '#3a6ea5',
      pants: def.pants || '#2b2f3a',
      jacket: def.jacket || '',
      accent: def.accent || '',
      tie: def.jacket || topKind === 'suit' ? '#c0392b' : '',
      topKind,
      undershirt: def.undershirt || '',
      hairStyle: def.hairStyle || 'bob',
      hair: def.hair || '#3b2a1e',
      accessory: def.accessory || '',
      capeColor: def.capeColor || '#c0392b',
      shoe: shoeColor,
      face: state.face,
      blink: blinking,
      talk: talking ? (talkProg !== null ? talkProg : (Math.floor(p * 9) % 3) / 2) : 0,
      back: state.back,
      armLU: aL.u, armLF: aL.f, armRU: aR.u, armRF: aR.f,
      legL: -0.07 + swingVal * 0.44,
      legR: 0.07 - swingVal * 0.44,
      kneeL: knee[0], kneeR: knee[1],
      lean: clamp(twist * 0.85 + lean3d * 0.25, -0.4, 0.4),
      bodyX: twist * 26,
      bodyY: clamp(-bounce * 150 + lean3d * 14 - nod * 4, -90, 95),
      sq: clamp(sq, -0.28, 0.3),
      headRot: headPitch * 0.7 - lean3d * 0.25 + hairLag * 0.6 * b + nod * 0.04,
      headDX: -twist * 12,
      headDY: lean3d * 16 + nod * 5,
      look: mode === 'point' ? 0.8 : talking ? 0.4 : 0,
      sit: sitAmt,
      hs,
    };
    const spec = normalizeSpec(raw);
    material.map = charTexture(spec);
    material.rotation = -1.25 * collapseAmt + ((mode === 'walk' || mode === 'run') ? Math.sin(gait) * 0.02 * b : 0);

    const pts = posePoints(spec);
    const k = heightWorld / CH;
    anchors.handR.position.set((pts.armR.ha.x - CW / 2) * k, (FEET_Y - pts.armR.ha.y) * k, 0.06);
    anchors.head.position.set((pts.head.x - CW / 2) * k, (FEET_Y - pts.head.y) * k, 0.02);
  }

  return {
    group,
    height: heightWorld,
    isCard: true,
    parts: { body: group, torso: sprite, headPivot: sprite, arms: [], legs: [], hairGroup: sprite, handMount: anchors.handR },
    anchors: { ...anchors, hand: anchors.handR },
    update,
    setFace(name) { state.face = name || 'smile'; },
    setSquash(v) { state.squash = clamp(Number(v) || 0, -0.28, 0.3); },
    setBackView(v) { state.back = !!v; },
    setTint(color) { if (color) material.color.copy(color); },
  };
}
