// Scene: the whole picture for one frame — imperative town world (verbatim
// builders), painted cast cards, physics-driven props/particles, locked
// light post. Everything is a pure function of t (plus one-time world build),
// so shard renders starting mid-film stay frame-identical.
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { setFrame, setLook } from './draw';
import { buildTown } from './world/town.js';
import { discTexture } from './world/util.js';
import { computeCamera } from './camera.js';
import { Char, specFor, handWorld, actorScaleOf } from './cast';
import { setCardLights, LightPost } from './lightkit';
import { presetOf, sunDirOf, apertureOf, clamp, lerp, type V3 } from './cues';
import { smootherstep, jumpArc, fallY, fallTiming, springDecay, dragParticle, bounceY, easeOutCubic } from '../../src/engine/physics.js';

export const shotK = (shot: any, t: number) => clamp((t - shot.start) / shot.duration, 0, 1);

export function shotAt(timeline: any, t: number) {
  const shots = timeline.shots;
  for (let i = shots.length - 1; i >= 0; i--) if (t >= shots[i].start) return shots[i];
  return shots[0];
}

export function captionAt(shot: any, t: number) {
  const caps = shot.captions || [];
  for (let i = caps.length - 1; i >= 0; i--) {
    if (t >= caps[i].start) {
      if (t < caps[i].end) return caps[i];
      break;
    }
  }
  return null;
}

const lerpAngle = (a: number, b: number, t: number) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

// Actor vertical move under Drive stillness rules: rises ease out, descents
// accelerate and stop dead on landing (no bounce) at 92% of the shot.
function verticalStill(k: number, yFrom: number, yTo: number, duration: number) {
  if (Math.abs(yTo - yFrom) < 1e-4) return yTo;
  if (yTo > yFrom) return lerp(yFrom, yTo, easeOutCubic(k));
  const drop = yFrom - yTo;
  const s = k * duration;
  const tHit = duration * 0.92;
  if (s >= tHit) return yTo;
  const g = (2 * drop) / (tHit * tHit);
  return yFrom - 0.5 * g * s * s;
}

function hashSeed(name: string) {
  let ph = 0;
  for (const ch of name) ph = (ph * 31 + ch.charCodeAt(0)) % 997;
  return { seed: ph * 7 + 13, phaseOff: (ph % 100) / 10 };
}

type ActorEntry = {
  id: string; name: string; def: any; spec: any; pos: V3; groundY: number;
  scale: number; yaw: number;
};

function computeActors(payload: any, shot: any, t: number, camPos: V3): ActorEntry[] {
  const { story } = payload;
  const k = shotK(shot, t);
  const e = smootherstep(k);
  const cap = captionAt(shot, t);
  const names = Object.keys(shot.cast || {});
  const speaker = names.includes(shot.cam?.a) ? shot.cam.a : names[0];
  const activeWord = cap?.words.find((w: any) => t >= w.start - 0.05 && t <= w.end + 0.08);
  const talkProg = activeWord ? clamp((t - activeWord.start) / Math.max(0.01, activeWord.end - activeWord.start), 0, 1) : false;
  const poseBlend = smootherstep(clamp((t - shot.start) / 0.18, 0, 1));
  const out: ActorEntry[] = [];
  for (const [name, s] of Object.entries<any>(shot.cast || {})) {
    const def = story.cast?.[name];
    if (!def) continue;
    const x = lerp(s.from[0], s.to[0], e);
    const z = lerp(s.from[1], s.to[1], e);
    const dist = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
    const yFromRaw = s.yFrom ?? (s.y0 || 0);
    const yToRaw = s.y0 || 0;
    const groundY = verticalStill(k, yFromRaw, yToRaw, shot.duration);
    const y0 = groundY + (s.jump ? jumpArc(k, 0.85) : 0);
    const scale = lerp(s.scaleFrom ?? 1, s.scale ?? 1, e);
    const yaw = lerpAngle(s.yawFrom ?? 0, s.yawTo ?? 0, e);
    const { seed, phaseOff } = hashSeed(name);
    let mode = s.anim || (dist > 0.15 ? 'walk' : 'idle');
    if (s.anim === 'auto') mode = dist > 0.15 ? 'walk' : 'idle';
    const camYaw = Math.atan2(camPos[0] - x, camPos[2] - z);
    const facingDot = (Math.sin(yaw) * (camPos[0] - x) + Math.cos(yaw) * (camPos[2] - z)) / (Math.hypot(camPos[0] - x, camPos[2] - z) || 1);
    const spec = specFor(def, {
      t, mode,
      phase: dist > 0.15 ? e * dist : phaseOff,
      talking: name === speaker ? talkProg : false,
      blend: poseBlend,
      face: s.face || def.face || 'smile',
      seed,
      back: facingDot < -0.6,
      turn: clamp(Math.sin(yaw - camYaw), -1, 1) * 0.7,
    });
    out.push({ id: name, name, def, spec, pos: [x, y0, z], groundY, scale, yaw });
  }
  return out;
}

const FLOOR_PROPS = new Set(['tile', 'chest', 'clock', 'cage', 'mansion', 'shack', 'tower_block', 'car', 'police_car', 'vault_door', 'caution_tape', 'spotlight', 'cctv', 'tv', 'balloon', 'portal', 'money_stack', 'robot', 'rocket', 'arcade']);

function applyProps(payload: any, shot: any, t: number, town: any, actors: ActorEntry[], camPos: V3) {
  town.resetProps();
  const k = shotK(shot, t);
  const names = Object.keys(shot.cast || {});
  const speakerName = names.includes(shot.cam?.a) ? shot.cam.a : names[0];
  const spk = actors.find((a) => a.name === speakerName);
  for (const [name, p] of Object.entries<any>(shot.props || {})) {
    const obj = town.props[name];
    if (!obj) continue;
    obj.visible = p.show !== false;
    const distXZ = Math.hypot(p.from[0] - p.to[0], p.from[2] - p.to[2]);
    const shouldHold = !p.fall && distXZ < 0.25 && spk && !FLOOR_PROPS.has(name);
    if (shouldHold && spk) {
      const hp = handWorld(spk.spec, spk.pos, actorScaleOf(spk.def, spk.scale), camPos);
      obj.position.set(hp[0], hp[1], hp[2]);
      obj.scale.multiplyScalar(lerp(p.scaleFrom ?? 0.65, p.scale ?? 0.65, smootherstep(k)));
      obj.rotation.set(0, spk.yaw, 0);
    } else if (p.fall) {
      const tau = t - shot.start;
      const fy = fallY(tau, p.from[1], p.to[1], shot.duration);
      obj.position.set(lerp(p.from[0], p.to[0], fy.progress), fy.y, lerp(p.from[2], p.to[2], fy.progress));
      obj.scale.multiplyScalar(lerp(p.scaleFrom ?? 1, p.scale ?? 1, fy.progress));
      const lt = tau - fy.impactTau;
      if (lt > 0) {
        const sd = springDecay(lt);
        obj.scale.y *= 1 - 0.08 * sd;
        obj.scale.x *= 1 + 0.04 * sd;
        obj.scale.z *= 1 + 0.04 * sd;
      }
      if (p.spin) {
        const wob = lt > 0 ? Math.sin(lt * 18) * 0.05 * Math.exp(-lt * 4) : 0;
        obj.rotation.set(fy.progress * p.spin * 3 + wob, fy.progress * p.spin * 2, fy.progress * p.spin * 5 + wob * 0.6);
      } else if (p.rot) obj.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    } else {
      const tt = smootherstep(k);
      obj.position.set(lerp(p.from[0], p.to[0], tt), lerp(p.from[1], p.to[1], tt), lerp(p.from[2], p.to[2], tt));
      obj.scale.multiplyScalar(lerp(p.scaleFrom ?? 1, p.scale ?? 1, tt));
      if (p.spin) obj.rotation.set(k * p.spin * 3, k * p.spin * 2, k * p.spin * 5);
      else if (p.rot) obj.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    }
  }
}

// --- particle bursts (deterministic functions of t, as in the old engine) --
const FX_MAX = 1500;
const hash01 = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const CONFETTI_COLS = [[0.95, 0.29, 0.35], [1.0, 0.62, 0.16], [1.0, 0.88, 0.24], [0.35, 0.85, 0.29], [0.24, 0.78, 1.0], [0.49, 0.48, 1.0], [0.96, 0.33, 0.82]];

function collectBursts(timeline: any) {
  const out: any[] = [];
  for (const shot of timeline.shots || []) {
    const names = Object.keys(shot.cast || {});
    const primary = shot.cast?.[shot.cam?.a] || shot.cast?.[names[0]];
    for (const p of Object.values<any>(shot.props || {})) {
      if (p.fall && p.to) {
        const fromY = p.from ? p.from[1] : p.to[1];
        const t0 = shot.start + fallTiming(fromY - p.to[1], shot.duration).impactTau;
        out.push({ type: 'dust', t0, x: p.to[0], y: Math.max(0.12, (p.to[1] || 0) + 0.1), z: p.to[2] });
      }
    }
    if (/\b(glow|pulse|flash|magic|power|revers|portal|blast|light)\b/i.test(shot.line || '') && primary) {
      const to = primary.to || primary.at || [0, 0];
      out.push({ type: 'beam', t0: shot.start + 0.12, x: to[0], y: (primary.y0 || 0) + 0.1, z: to[1], col: '#60a5fa' });
      out.push({ type: 'confetti', t0: shot.start + 0.15, x: to[0], y: (primary.y0 || 0) + 1.8, z: to[1] });
    }
    for (const s of Object.values<any>(shot.cast || {})) {
      const to = s.to || s.at;
      if (!to) continue;
      if (s.anim === 'cheer' || s.anim === 'clap') out.push({ type: 'confetti', t0: shot.start + 0.2, x: to[0], y: (s.y0 || 0) + 2.1, z: to[1] });
      if ((s.anim === 'cower' || s.anim === 'collapse') && shot.cam?.shake) out.push({ type: 'ring', t0: shot.start + shot.duration * 0.5, x: to[0], y: (s.y0 || 0) + 0.06, z: to[1] });
    }
  }
  return out;
}

const FX: React.FC<{ bursts: any[]; t: number }> = ({ bursts, t }) => {
  const fx = useMemo(() => {
    const group = new THREE.Group();
    const pos = new Float32Array(FX_MAX * 3).fill(-50);
    const col = new Float32Array(FX_MAX * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const blob = discTexture();
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.14, map: blob, transparent: true, depthWrite: false, vertexColors: true, sizeAttenuation: true }));
    points.frustumCulled = false;
    group.add(points);
    const rings = bursts.filter((b) => b.type === 'ring').map((b) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshBasicMaterial({ color: '#fff2cc', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(b.x, b.y, b.z);
      m.visible = false;
      group.add(m);
      return { mesh: m, burst: b };
    });
    const beams = bursts.filter((b) => b.type === 'beam').map((b) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.72, 12, 16, 1, true), new THREE.MeshBasicMaterial({ color: b.col || '#7dd3fc', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      m.position.set(b.x, 6, b.z);
      m.visible = false;
      group.add(m);
      return { mesh: m, burst: b };
    });
    return { group, pos, col, geo, rings, beams };
  }, [bursts]);

  let n = 0;
  for (let bi = 0; bi < bursts.length; bi++) {
    const b = bursts[bi];
    if (b.type === 'ring') continue;
    const life = b.type === 'confetti' ? 1.5 : 0.75;
    const tau = t - b.t0;
    if (tau < 0 || tau > life) continue;
    const count = b.type === 'confetti' ? 70 : 26;
    for (let i = 0; i < count && n < FX_MAX; i++) {
      const r1 = hash01(bi * 997 + i * 3 + 1), r2 = hash01(bi * 997 + i * 3 + 2), r3 = hash01(bi * 997 + i * 3 + 3);
      let x = 0, y = 0, z = 0, c: number[] = [1, 1, 1];
      if (b.type === 'dust') {
        const ang = r1 * Math.PI * 2, sp = 0.5 + r2 * 1.3;
        [x, y, z] = dragParticle([b.x, b.y, b.z], [Math.cos(ang) * sp, 0.25 + r3 * 0.7, Math.sin(ang) * sp], tau, { drag: 1.9, gravity: 1.15, floorY: 0.04 });
        c = [0.84, 0.75, 0.6];
      } else {
        const ang = r1 * Math.PI * 2, sp = 0.4 + r2 * 1.1;
        const f = (1 - Math.exp(-0.6 * tau)) / 0.6;
        x = b.x + Math.cos(ang) * sp * f;
        z = b.z + Math.sin(ang) * sp * f;
        y = Math.max(0.04, bounceY(tau, b.y, 1.1 + r3 * 1.5, 4.8, 0.05, 0.25) + Math.sin(tau * 9 + i) * 0.04);
        c = CONFETTI_COLS[Math.floor(r3 * CONFETTI_COLS.length) % CONFETTI_COLS.length];
      }
      fx.pos[n * 3] = x; fx.pos[n * 3 + 1] = y; fx.pos[n * 3 + 2] = z;
      fx.col[n * 3] = c[0]; fx.col[n * 3 + 1] = c[1]; fx.col[n * 3 + 2] = c[2];
      n++;
    }
  }
  fx.geo.setDrawRange(0, n);
  fx.geo.attributes.position.needsUpdate = true;
  fx.geo.attributes.color.needsUpdate = true;
  for (const { mesh, burst } of fx.rings) {
    const tau = t - burst.t0;
    if (tau < 0 || tau > 0.8) { mesh.visible = false; continue; }
    mesh.visible = true;
    const sc = 0.4 + tau * 4.5;
    mesh.scale.set(sc, sc, sc);
    (mesh.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - tau / 0.8);
  }
  for (const { mesh, burst } of fx.beams) {
    const tau = t - burst.t0;
    if (tau < 0 || tau > 1.1) { mesh.visible = false; continue; }
    mesh.visible = true;
    const pulse = Math.sin(Math.min(1, tau / 1.1) * Math.PI);
    mesh.scale.set(0.7 + pulse * 0.9, 1, 0.7 + pulse * 0.9);
    (mesh.material as THREE.MeshBasicMaterial).opacity = 0.34 * pulse;
  }
  return <primitive object={fx.group} />;
};

export const Scene: React.FC<{ t: number; frame: number; payload: any }> = ({ t, frame, payload }) => {
  const { story, timeline } = payload;
  const shot = shotAt(timeline, t);
  const activeEnv = shot.env || story.env || {};
  const k = shotK(shot, t);
  const bScale = shot.buildingScale ? lerp(shot.buildingScale.from, shot.buildingScale.to, smootherstep(k)) : (activeEnv.buildingScale ?? 1);
  const lightingName = activeEnv.lighting || story.env?.lighting || 'morning';
  const preset = presetOf(lightingName);
  const sunDir = sunDirOf(preset);

  setFrame(frame);
  setLook('locked', ['night', 'dusk', 'space', 'redalert'].includes(lightingName));

  const { scene, camera, gl } = useThree();
  useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.15;
    return null;
  }, [gl, scene]);

  const town = useMemo(() => buildTown(scene, story.seed || 7, story.env?.theme || 'plaza', {}, {
    groundMode: story.env?.groundMode || 'paving',
    lighting: story.env?.lighting || 'morning',
    place: story.env?.place || 'plaza',
    palette: story.env?.palette || '',
    signText: story.env?.signText || 'IN THIS TOWN',
    models: story.models || [],
    structures: story.structures || [],
  }), [scene, story]);

  const bursts = useMemo(() => collectBursts(timeline), [timeline]);
  const poolTex = useMemo(() => discTexture(), []);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);

  town.setEnv({ ...activeEnv, buildingScale: bScale });

  const actors = computeActors(payload, shot, t, [0, 0, 0]); // positions first (cam-independent parts)
  const snapshot: Record<string, any> = {};
  for (const a of actors) snapshot[a.name] = { x: a.pos[0], z: a.pos[2], y0: a.groundY, h: 2.4 * (Number(a.def.height) || 1) * a.scale, yaw: a.yaw };
  const cam = computeCamera(shot.cam, snapshot, k, t);
  const camPos = cam.pos as V3;
  // back/turn need the real camera: recompute specs with it
  for (const a of actors) {
    const camYaw = Math.atan2(camPos[0] - a.pos[0], camPos[2] - a.pos[2]);
    const dot = (Math.sin(a.yaw) * (camPos[0] - a.pos[0]) + Math.cos(a.yaw) * (camPos[2] - a.pos[2])) / (Math.hypot(camPos[0] - a.pos[0], camPos[2] - a.pos[2]) || 1);
    a.spec.back = dot < -0.6 || undefined;
    a.spec.turn = clamp(Math.sin(a.yaw - camYaw), -1, 1) * 0.7;
  }

  const persp = camera as THREE.PerspectiveCamera;
  persp.position.set(camPos[0], camPos[1], camPos[2]);
  persp.lookAt(cam.target[0], cam.target[1], cam.target[2]);
  if (cam.roll) persp.rotateZ(cam.roll);
  persp.fov = cam.fov;
  persp.near = 0.08;
  persp.far = 400;
  persp.updateProjectionMatrix();
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = preset.expo;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;

  town.update(t, persp.position);
  applyProps(payload, shot, t, town, actors, camPos);

  const lead = actors[0];
  const lampPool: Record<string, number> = { night: 26, dusk: 13, redalert: 7, space: 4 };
  let nearestLamp: any = null;
  let bestD = Infinity;
  for (const lp of town.lampPoints || []) {
    const d = Math.hypot(lp.pos[0] - cam.target[0], lp.pos[2] - cam.target[2]);
    if (d < bestD) { bestD = d; nearestLamp = lp; }
  }
  const cardLights: any[] = [{ dir: sunDir, col: preset.sun, i: preset.sunI * 1.12, rim: preset.rim }];
  if (nearestLamp && (lampPool[lightingName] || 0) > 0) {
    // card rim/fill uses a gentler intensity than the world light pool:
    // at full pool intensity the rim crescent blows out white on noodle limbs
    cardLights.push({ pos: nearestLamp.pos, col: '#ffd9a0', i: Math.min(lampPool[lightingName], 10), rim: 1.1 });
  }
  setCardLights(cardLights, { amb: '#7A78FF', ambI: 0.055 * preset.hemiI + 0.02, at: lead ? lead.pos : cam.target, level: preset.cardLevel / preset.expo });

  const dist = Math.hypot(camPos[0] - cam.target[0], camPos[1] - cam.target[1], camPos[2] - cam.target[2]);
  const halfView = Math.tan(((cam.fov * Math.PI) / 180) / 2) * Math.min(dist, 120);
  const sc = clamp(halfView * 1.7 + 4, 6, 160);
  const sunPos: V3 = [cam.target[0] + sunDir[0] * 120, cam.target[1] + sunDir[1] * 120, cam.target[2] + sunDir[2] * 120];

  return (
    <>
      <hemisphereLight args={[preset.hemiSky, preset.hemiGround, preset.hemiI]} />
      <ambientLight intensity={preset.ambI} />
      <primitive object={sunTarget} position={cam.target} />
      <directionalLight
        target={sunTarget}
        position={sunPos}
        intensity={preset.sunI}
        color={preset.sun}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-sc}
        shadow-camera-right={sc}
        shadow-camera-top={sc}
        shadow-camera-bottom={-sc}
        shadow-camera-near={1}
        shadow-camera-far={260}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={2.5}
      />
      {actors.map((a) => (
        <Char key={a.id} id={a.id} def={a.def} spec={a.spec} pos={a.pos} scale={a.scale} cam={camPos} />
      ))}
      {actors.map((a) => {
        const s = actorScaleOf(a.def, a.scale);
        return (
          <mesh key={'pool-' + a.id} position={[a.pos[0], a.groundY + 0.02, a.pos[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
            <planeGeometry args={[0.72 * s, 0.4 * s]} />
            <meshBasicMaterial map={poolTex} color="#1A0E38" transparent opacity={0.55} depthWrite={false} />
          </mesh>
        );
      })}
      <FX bursts={bursts} t={t} />
      <LightPost fd={cam.focus} ap={apertureOf(shot.cam?.type)} bloom={preset.bloom} expo={preset.expo} metal={1.2} />
    </>
  );
};
