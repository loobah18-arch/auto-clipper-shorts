// Cast: autoclipper pose numbers (walk/cheer/cower/...) translated to Drive
// CharSpec, rendered as lit cards. Motion follows the Drive lock: stillness
// between accents (no idle sway/bob, breathing <= ~1px), plain smootherstep
// blends (no spring overshoot), distance-driven gait (feet never slide).
import React from 'react';
import { charTexture, CW, CH, PX, FEET, type CharSpec } from './draw';
import { LitCard } from './lightkit';
import { lightSide } from './rimcard';
import { moodFor, outfitFor, hatFor, headShapeFor } from './mapping';
import { clamp, lerp, type V3 } from './cues';
import { smootherstep, stridePhase } from '../../src/engine/physics.js';

export type PoseInput = {
  t: number; mode: string; phase: number; talking: number | false; blend: number;
  face: string; seed: number; back: boolean; turn: number;
};

const PX_PER_WORLD = 167; // Drive rig: ~400 body px over a 2.4-unit actor

export function specFor(def: any, pose: PoseInput): CharSpec {
  const { t, mode, talking, blend, face, seed } = pose;
  const gaitModes = mode === 'walk' || mode === 'run' || mode === 'sneak' || mode === 'collapse' || mode === 'float';
  const b = smootherstep(clamp(blend, 0, 1)); // critically-damped feel: no overshoot, no wobble
  const p = t + (gaitModes ? 0 : pose.phase);
  const gait = mode === 'run' ? stridePhase(pose.phase, 1.9) : mode === 'sneak' ? stridePhase(pose.phase, 1.1) : stridePhase(pose.phase, 1.5);
  const blinkPeriod = 2.4 + (seed % 120) / 100;
  const blinking = ((t + (seed % 200) / 100) % blinkPeriod) > blinkPeriod - 0.12;
  const talkProg = typeof talking === 'number' ? talking : null;
  const mood = moodFor(face);

  const P = (o: any) => ({
    swing: o.swing || 0, armSwing: o.armSwing || 0, bounce: o.bounce || 0,
    lean: o.lean || 0, twist: o.twist || 0, headPitch: o.headPitch || 0,
    armOut: o.armOut || [0, 0], armLift: o.armLift || [0, 0],
    bend: o.bend || [0.45, 0.45], knee: o.knee || [0.14, 0.14],
    sit: o.sit || 0, collapseAmt: o.collapseAmt || 0,
  });
  // LOCKED stillness: idle has no sway or bob at all (breathing is added as a
  // <=1px head drift below, per the Drive motion rules).
  const idle = P({ armOut: [-0.04, 0.04] });
  let M = idle;
  let hairLag = 0;
  if (mode === 'idle' && talking) {
    const g = Math.sin(p * 6.5);
    if (face === 'angry') {
      M = P({ lean: 0.1, armLift: [-0.9 + g * 0.35, -1.1 - g * 0.35], armOut: [-0.15, 0.15], bend: [0.8, 0.8] });
    } else if (face === 'shock' || face === 'scared') {
      M = P({ lean: -0.06, armLift: [-1.2 + g * 0.18, -1.2 - g * 0.18], armOut: [-0.35, 0.35], bend: [1.1, 1.1] });
    } else if (face === 'smug' || face === 'smirk') {
      M = P({ lean: -0.04, armLift: [-0.45, -0.45], armOut: [-0.4, 0.4], twist: g * 0.08 });
    } else {
      M = P({ armLift: [-0.55 + g * 0.32, -0.75 - g * 0.38], armOut: [-0.18, 0.22], twist: g * 0.07 });
    }
  } else if (mode === 'walk') {
    const sn = Math.sin(gait);
    M = P({ swing: sn * 0.62, armSwing: Math.sin(gait - 0.7) * 0.45, bounce: Math.abs(sn) * 0.03, twist: sn * 0.14, knee: [0.16, 0.16] });
    hairLag = Math.cos(gait) * 0.05;
  } else if (mode === 'run') {
    const sn = Math.sin(gait);
    M = P({ swing: sn * 0.9, armSwing: Math.sin(gait - 0.8) * 0.85, bounce: Math.abs(sn) * 0.06, lean: 0.14, twist: sn * 0.2, knee: [0.4, 0.4] });
    hairLag = Math.cos(gait) * 0.07;
  } else if (mode === 'jump') {
    M = P({ swing: -0.35, armLift: [-0.9 + Math.sin(p * 5) * 0.15, -0.9 + Math.sin(p * 5 + 1) * 0.15], knee: [0.45, 0.45] });
    hairLag = -0.14;
  } else if (mode === 'point') {
    M = P({ armLift: [0, -1.55 + Math.sin(p * 3.2) * 0.07], armOut: [0, 0.25], bend: [0.45, 0.08] });
  } else if (mode === 'shrug') {
    const w = Math.sin(p * 2.4) * 0.06;
    M = P({ armOut: [-0.55 + w, 0.55 - w], armLift: [-0.35, -0.35], bend: [0.7, 0.7] });
  } else if (mode === 'cheer') {
    const w1 = Math.sin(p * 7), w2 = Math.sin(p * 7 + 1.4);
    M = P({ armLift: [-2.5 + w1 * 0.3, -2.5 + w2 * 0.3], armOut: [-0.2 + w1 * 0.12, 0.2 + w2 * 0.12], bounce: Math.abs(Math.sin(p * 7)) * 0.05, bend: [0.9, 0.9] });
    hairLag = Math.sin(p * 7 - 0.9) * 0.07;
  } else if (mode === 'cower') {
    M = P({ lean: 0.22 + Math.sin(p * 2.2) * 0.03, armLift: [-2.1, -2.1], swing: 0.15, bend: [1.6, 1.6] });
    hairLag = 0.1;
  } else if (mode === 'wave') {
    M = P({ armLift: [0, -2.4], armOut: [0, 0.35 + Math.sin(p * 9) * 0.32], bend: [0.45, -0.15] });
  } else if (mode === 'laugh') {
    const b2 = Math.abs(Math.sin(p * 11));
    M = P({ headPitch: -0.28 + b2 * 0.08, lean: -0.08, bounce: b2 * 0.04, armLift: [-0.55, -0.55], armOut: [-0.2, 0.2], bend: [0.9, 0.9] });
    hairLag = -0.09;
  } else if (mode === 'cry') {
    M = P({ headPitch: 0.24, lean: 0.16, armLift: [-2.15 + Math.sin(p * 14) * 0.06, -2.15 - Math.sin(p * 14) * 0.06], bend: [1.5, 1.5] });
  } else if (mode === 'eat') {
    const bite = Math.sin(p * 7.5);
    M = P({ armLift: [-0.15, -1.7 + bite * 0.28], armOut: [0, -0.35], headPitch: bite * 0.12, bend: [0.45, 1.15] });
  } else if (mode === 'climb') {
    const sn = Math.sin(p * 7.5);
    M = P({ swing: sn * 0.7, armLift: [-1.8 + sn * 0.65, -1.8 - sn * 0.65], bounce: Math.abs(sn) * 0.03, knee: [0.2 + 0.45 * Math.max(0, sn), 0.2 + 0.45 * Math.max(0, -sn)] });
  } else if (mode === 'float') {
    M = P({ bounce: 0.26 + Math.sin(p * 2.6) * 0.12, armOut: [-0.65 + Math.sin(p * 3) * 0.1, 0.65 - Math.sin(p * 3) * 0.1], swing: Math.sin(p * 2.2) * 0.2, lean: 0.08, knee: [0.3, 0.3] });
    hairLag = -0.12;
  } else if (mode === 'sit') {
    M = P({ bounce: -0.45, armLift: [-0.25, -0.25], lean: -0.05, sit: 1, knee: [0.8, 0.8] });
  } else if (mode === 'collapse') {
    M = P({ lean: 1.05, bounce: -0.12, armOut: [-0.6, 0.6], swing: 0.3, collapseAmt: 1, knee: [0.35, 0.35] });
  } else if (mode === 'clap') {
    const c = Math.abs(Math.sin(p * 9));
    M = P({ armLift: [-1.35, -1.35], armOut: [0.35 - c * 0.35, -0.35 + c * 0.35], bend: [0.85, 0.85] });
  } else if (mode === 'sneak') {
    const sn = Math.sin(gait);
    M = P({ lean: 0.28, bounce: -0.06 + Math.abs(sn) * 0.015, swing: sn * 0.4, armLift: [-0.5, -0.5], armOut: [-0.25, 0.25], knee: [0.25, 0.25] });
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
  const kneeMax = Math.max(lerp(idle.knee[0], M.knee[0], b), lerp(idle.knee[1], M.knee[1], b));
  const sitAmt = lerp(idle.sit, M.sit, b);

  // canvas arm angle: 0 = down, + = toward canvas right. Drive armL is the
  // mirror of the left canvas angle (their limb() takes -armL).
  const armAngle = (i: number) => {
    const side = i === 0 ? -1 : 1;
    const raised = Math.max(0, -armLift[i]);
    const u = side * (0.14 + raised * 0.78) + armOut[i] * 0.9 + (i === 0 ? armSwing * 0.3 : -armSwing * 0.3);
    return u;
  };
  const uL = armAngle(0), uR = armAngle(1);
  const bendPx = (v: number) => clamp(v * 44, 3, 72);

  const nod = talking ? (talkProg !== null ? Math.sin(talkProg * Math.PI) : Math.sin(p * 9)) : 0;
  const breathing = mode === 'idle' && !talking ? Math.sin(t * 2.1 + seed) * 1 : 0;
  const outfit = outfitFor(def);
  const hat = hatFor(def);

  let mouth = mood.mouth;
  if (talking) {
    const lvl = talkProg !== null ? talkProg : (Math.floor(p * 9) % 3) / 2;
    // Drive 'teeth' reads as a grimace at this size; open mouth reads as speech
    if (lvl > 0.33) mouth = 'open';
    else if (mood.mouth === 'o') mouth = 'o';
  }

  const spec: CharSpec = {
    coat: def.jacket || def.shirt || '#3a6ea5',
    trousers: def.pants || '#2b2f3a',
    accent: def.accent || (outfit === 'suit' ? '#8C2F39' : '#F2EDE2'),
    skin: def.skin || undefined,
    hat: hat.hat as CharSpec['hat'],
    hatCol: def.hair || '#3b2a1e',
    hairStyle: hat.hairStyle as CharSpec['hairStyle'],
    hairCol: def.hair || '#3b2a1e',
    outfit: outfit as CharSpec['outfit'],
    tie: outfit === 'suit' ? (def.tie || '#B03A2E') : undefined,
    headShape: headShapeFor(def) as CharSpec['headShape'],
    bodyShape: (Number(def.height) || 1) >= 1.8 ? 'barrel' : 'bean',
    headTilt: ((seed % 7) - 3) * 0.02,
    pack: def.accessory === 'backpack' ? '#5C4033' : undefined,
    specs: def.accessory === 'glasses' || undefined,
    bigEars: ['short', 'spiky', 'cap', 'bun'].includes(def.hairStyle || '') || undefined,
    blush: true,
    nose: true,
    eyes: (blinking ? 'shut' : mood.eyes) as CharSpec['eyes'],
    mouth: mouth as CharSpec['mouth'],
    brow: mood.brow,
    look: mood.look ?? (mode === 'point' ? 0.8 : talking ? 0.4 : 0),
    sweat: mood.sweat || undefined,
    tearDrops: mood.tearDrops,
    armL: -uL,
    armR: uR,
    bendL: bendPx(bend[0]),
    bendR: bendPx(bend[1]),
    legL: -0.07 + swingVal * (mode === 'run' ? 0.44 : 0.34) + (sitAmt ? -0.4 * sitAmt : 0),
    legR: 0.07 - swingVal * (mode === 'run' ? 0.44 : 0.34) + (sitAmt ? 0.4 * sitAmt : 0),
    legBend: 7 + kneeMax * 42 + sitAmt * 40,
    lean: clamp(twist * 0.7 + lean3d * 0.55, -0.45, 1.15),
    bodyX: twist * 14,
    bodyY: clamp(-bounce * PX_PER_WORLD + lean3d * 24 - nod * 6, -110, 110),
    sq: 0,
    headRot: (mood.headRot || 0) + headPitch * 0.7 - lean3d * 0.25 + hairLag * 0.6 * b + nod * 0.04,
    headDX: -twist * 8,
    headDY: (mood.headDY || 0) + lean3d * 26 + nod * 8 + breathing,
    turn: pose.turn,
    back: pose.back || undefined,
  };
  return spec;
}

// World position of the right mitten, from the same limb maths as draw.ts
// (shoulder 166,220, limb length 80, body transform about the hips).
export function handWorld(spec: CharSpec, pos: V3, s: number, cam: V3): V3 {
  const hx = 166 + Math.sin(spec.armR) * 80;
  const hy = 220 + Math.cos(spec.armR) * 80;
  const lean = spec.lean ?? 0, bx = spec.bodyX ?? 0, by0 = spec.bodyY ?? 0;
  const lx = hx - 128, ly = hy - 300;
  const wx = 128 + bx + lx * Math.cos(lean) - ly * Math.sin(lean);
  const wy = 300 + by0 + lx * Math.sin(lean) + ly * Math.cos(lean);
  const right = ((wx - 128) / PX) * s;
  const up = ((FEET - wy) / PX) * s;
  const yaw = Math.atan2(cam[0] - pos[0], cam[2] - pos[2]);
  const fwd = 0.05 * s;
  return [
    pos[0] + Math.cos(yaw) * right + Math.sin(yaw) * fwd,
    pos[1] + up,
    pos[2] - Math.sin(yaw) * right + Math.cos(yaw) * fwd,
  ];
}

export const actorScaleOf = (def: any, scale: number) =>
  2.4 * (Number(def?.height) || 1) * scale / (CH / PX);

export const Char: React.FC<{
  id: string; def: any; spec: CharSpec; pos: V3; scale: number; cam: V3;
}> = ({ id, def, spec, pos, scale, cam }) => {
  const s = actorScaleOf(def, scale);
  const side = lightSide(pos, cam, 1.4 * s);
  const tex = charTexture(side ? { ...spec, shadeSide: (side > 0 ? -1 : 1) as 1 | -1 } : spec);
  const w = (CW / PX) * s;
  const h = (CH / PX) * s;
  const feet = ((CH - (112 + FEET)) / PX) * s;
  const pitch = Math.atan2(cam[1] - (pos[1] + 0.9), Math.hypot(cam[0] - pos[0], cam[2] - pos[2]));
  const tilt = clamp((pitch - 0.25) * 0.75, 0, 0.06);
  return <LitCard id={id} tex={tex} base={pos} w={w} h={h} yOff={-feet} pivot={s} roll={0} cam={cam} shadow texPx={[CW, CH]} tilt={tilt} />;
};
