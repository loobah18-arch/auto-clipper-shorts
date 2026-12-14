import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { clamp } from './util.js';

const CLIP_RIG_LEG_LENGTHS = { female: 0.8344, male: 0.8023 };
const UP = new THREE.Vector3(0, 1, 0);

function boneKey(name) {
  return String(name || '')
    .replace(/^.*[|:]/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ');
}

const PELVIS = boneKey('Bip01 Pelvis');
const FOOT = boneKey('Bip01 L Foot');
const TOE = boneKey('Bip01 L Toe0');

async function getMeshoptLoader() {
  if (MeshoptDecoder && MeshoptDecoder.ready) {
    await MeshoptDecoder.ready;
  }
  const loader = new GLTFLoader();
  if (MeshoptDecoder) loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

function measureAvatar(root) {
  let found = null;
  root.traverse((obj) => {
    if (found || !obj.isSkinnedMesh || !obj.skeleton) return;
    const map = new Map();
    obj.skeleton.bones.forEach((b, i) => {
      const k = boneKey(b.name);
      if (!map.has(k)) map.set(k, obj.skeleton.boneInverses[i]);
    });
    const pelvis = map.get(PELVIS);
    const foot = map.get(FOOT);
    const toe = map.get(TOE);
    if (!pelvis || !foot || !toe) return;
    const inPelvis = (inv) =>
      new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(pelvis).multiply(new THREE.Matrix4().copy(inv).invert()));
    const rot = new THREE.Quaternion();
    new THREE.Matrix4().copy(pelvis).invert().decompose(new THREE.Vector3(), rot, new THREE.Vector3());
    const upLocal = UP.clone().applyQuaternion(rot.clone().invert());
    found = {
      legLength: inPelvis(foot).length(),
      hipHeight: -inPelvis(toe).dot(upLocal),
    };
  });
  return found;
}

function measureClipNodeRig(root) {
  const nodes = new Map();
  root.traverse((o) => {
    const k = boneKey(o.name);
    if (!nodes.has(k)) nodes.set(k, o);
  });
  const pelvis = nodes.get(PELVIS);
  const foot = nodes.get(FOOT);
  const toe = nodes.get(TOE);
  if (!pelvis || !foot || !toe) return null;
  root.updateWorldMatrix(true, true);
  const inPelvis = (o) => pelvis.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const upLocal = UP.clone().applyQuaternion(pelvis.getWorldQuaternion(new THREE.Quaternion()).invert());
  return {
    legLength: inPelvis(foot).length(),
    hipHeight: -inPelvis(toe).dot(upLocal),
  };
}

function retargetClipForAvatar(clip, targetBoneMap, scale = 1, inPlace = true) {
  const tracks = [];
  for (const track of clip.tracks) {
    const parsed = THREE.PropertyBinding.parseTrackName(track.name);
    const key = boneKey(parsed.nodeName);
    const targetNode = targetBoneMap.get(key);
    if (!targetNode) continue;

    const isPos = parsed.propertyName === 'position';
    if (isPos && key !== PELVIS && key !== 'bip01') continue;

    const trackName = `${targetNode.name}.${parsed.propertyName}`;
    let values = track.values;
    if (isPos) {
      values = new Float32Array(track.values.length);
      for (let i = 0; i < track.values.length; i += 3) {
        const vx = track.values[i] * scale;
        const vy = track.values[i + 1] * scale;
        const vz = track.values[i + 2] * scale;
        values[i] = inPlace && key === PELVIS ? 0 : vx;
        values[i + 1] = vy;
        values[i + 2] = inPlace && key === PELVIS ? 0 : vz;
      }
    }
    const TrackCtor = track.constructor;
    tracks.push(new TrackCtor(trackName, track.times, values, track.getInterpolation()));
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks, clip.blendMode);
}

function applyHairCards(scene) {
  scene.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.frustumCulled = false;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const hasAlpha = mats.some((m) => m && m.transparent);
    if (hasAlpha) obj.renderOrder = 1;
    for (const m of mats) {
      if (!m) continue;
      if (m.transparent) {
        m.alphaTest = 0.03;
        m.needsUpdate = true;
      }
    }
  });
}

function mapAnimMode(mode) {
  switch (mode) {
    case 'walk': return { clip: 'walk', speed: 1.05, inPlace: true };
    case 'run': return { clip: 'walk', speed: 1.65, inPlace: true };
    case 'sneak': return { clip: 'stroll', speed: 0.78, inPlace: true };
    case 'sit': return { clip: 'sit_chair_idle', speed: 1.0, inPlace: false };
    case 'wave':
    case 'cheer':
    case 'clap': return { clip: 'wave', speed: 1.05, inPlace: true };
    case 'point':
    case 'shrug':
    case 'talk': return { clip: 'talk', speed: 1.0, inPlace: true };
    case 'cower':
    case 'scared':
    case 'listen': return { clip: 'listen', speed: 1.0, inPlace: true };
    case 'knock': return { clip: 'knock_door', speed: 1.0, inPlace: true };
    default: return { clip: 'idle_breathe', speed: 1.0, inPlace: true };
  }
}

export async function loadRocketboxClipSets(baseUrl, animFiles) {
  if (!animFiles?.female || !animFiles?.male) return null;
  const loader = await getMeshoptLoader();
  const loadOne = async (file) => {
    const gltf = await loader.loadAsync(`${baseUrl}/${file}`);
    const rest = measureClipNodeRig(gltf.scene);
    const clips = new Map();
    for (const c of gltf.animations || []) clips.set(c.name, c);
    return { clips, rest };
  };
  const [female, male] = await Promise.all([loadOne(animFiles.female), loadOne(animFiles.male)]);
  return { female, male };
}

export async function makeRocketboxAvatar(def = {}, rbEntry, clipSets, baseUrl) {
  const loader = await getMeshoptLoader();
  const gltf = await loader.loadAsync(`${baseUrl}/${rbEntry.file}`);
  const root = cloneSkinned(gltf.scene);
  applyHairCards(root);

  const bones = new Map();
  const morphs = new Map();
  root.traverse((obj) => {
    if (obj.isBone) {
      const k = boneKey(obj.name);
      if (!bones.has(k)) bones.set(k, obj);
    }
    if (obj.isSkinnedMesh) {
      obj.frustumCulled = false;
    }
    if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
      for (const [mName, idx] of Object.entries(obj.morphTargetDictionary)) {
        const list = morphs.get(mName) || [];
        list.push({ mesh: obj, index: idx });
        morphs.set(mName, list);
      }
    }
  });

  const setMorph = (name, val) => {
    const targets = morphs.get(name);
    if (!targets) return;
    const v = clamp(val, 0, 1);
    for (const { mesh, index } of targets) mesh.morphTargetInfluences[index] = v;
  };
  const resetMorphs = () => {
    for (const targets of morphs.values()) {
      for (const { mesh, index } of targets) mesh.morphTargetInfluences[index] = 0;
    }
  };

  const group = new THREE.Group();
  const visualScale = 1.22 * clamp(Number(def.height) || 1, 0.55, 2.5);
  root.scale.setScalar(visualScale);
  group.add(root);

  const bounds = new THREE.Box3().setFromObject(group);
  const totalHeight = Math.max(1.2, bounds.max.y - bounds.min.y);

  const rHandBone = bones.get(boneKey('Bip01 R Hand')) || bones.get(boneKey('Bip01 R Forearm'));
  const headBone = bones.get(boneKey('Bip01 Head')) || bones.get(boneKey('Bip01 Neck'));
  const handMount = new THREE.Object3D();
  handMount.position.set(0.06, -0.02, 0.04);
  if (rHandBone) rHandBone.add(handMount);
  else group.add(handMount);

  const headAnchor = new THREE.Object3D();
  headAnchor.position.set(0, 0.08, 0);
  if (headBone) headBone.add(headAnchor);
  else {
    headAnchor.position.set(0, totalHeight * 0.88, 0);
    group.add(headAnchor);
  }

  // Pick skeleton rig matching avatar's actual leg length (or fallback to gender)
  const avMeasures = measureAvatar(root);
  let skelKey = rbEntry.gender === 'female' ? 'female' : 'male';
  if (avMeasures?.legLength) {
    const df = Math.abs(avMeasures.legLength / CLIP_RIG_LEG_LENGTHS.female - 1);
    const dm = Math.abs(avMeasures.legLength / CLIP_RIG_LEG_LENGTHS.male - 1);
    skelKey = df <= dm ? 'female' : 'male';
  }
  const set = clipSets?.[skelKey] || clipSets?.female || clipSets?.male;
  const hipRatio = avMeasures?.hipHeight && set?.rest?.hipHeight ? avMeasures.hipHeight / set.rest.hipHeight : 1;

  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map();
  const bindAction = (clipName, inPlace) => {
    const key = `${clipName}:${inPlace ? 1 : 0}`;
    if (actions.has(key)) return actions.get(key);
    const src = set?.clips?.get(clipName) || set?.clips?.get('idle_breathe') || set?.clips?.get('idle');
    if (!src) return null;
    const fitted = retargetClipForAvatar(src, bones, hipRatio, inPlace);
    const act = mixer.clipAction(fitted);
    actions.set(key, act);
    return act;
  };

  let curKey = '';
  let curAction = null;
  let lastT = null;
  const state = { face: def.face || 'smile' };
  let seed = 0;
  for (const ch of String(rbEntry.id || '')) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
  const blinkPeriod = 2.7 + (seed % 110) / 100;

  function update(t, mode = 'idle', phase = 0, talking = false, blend = 1, extras = {}) {
    void blend;
    const loud = typeof extras.loudness === 'number' ? extras.loudness : null;
    const isSpeaking = Boolean(talking || (loud !== null && loud > 0.08));
    const effectiveMode = mode === 'idle' && isSpeaking ? 'talk' : mode;
    const mapped = mapAnimMode(effectiveMode);
    const nextKey = `${mapped.clip}:${mapped.inPlace ? 1 : 0}`;
    const nextAct = bindAction(mapped.clip, mapped.inPlace);

    if (nextAct && nextKey !== curKey) {
      nextAct.reset();
      nextAct.setEffectiveTimeScale(mapped.speed);
      nextAct.setEffectiveWeight(1);
      nextAct.play();
      if (curAction && curAction !== nextAct) {
        curAction.crossFadeTo(nextAct, 0.22, true);
      }
      curAction = nextAct;
      curKey = nextKey;
    }

    if (lastT === null) {
      // Deterministic starting time when a render shard jumps straight to frame N
      mixer.setTime(((t + phase * 0.25) % 4.0) * mapped.speed);
    } else {
      const dt = clamp(t - lastT, 0, 0.25);
      mixer.update(dt);
    }
    lastT = t;

    // Gentle procedural gaze turn on head bone toward target/speaker
    if (headBone && typeof extras.lookYaw === 'number') {
      headBone.rotation.y += clamp(extras.lookYaw, -0.4, 0.4) * 0.65;
    }

    // ARKit 52 facial expression, eye blink, and voice-driven jaw lip-sync
    resetMorphs();
    const blinking = (t + (seed % 200) / 100) % blinkPeriod > blinkPeriod - 0.13;
    if (blinking) {
      setMorph('AK_09_EyeBlinkLeft', 1.0);
      setMorph('AK_10_EyeBlinkRight', 1.0);
    }

    const expr = state.face;
    if (expr === 'shock' || expr === 'scared') {
      setMorph('AK_21_EyeWideLeft', 0.72);
      setMorph('AK_22_EyeWideRight', 0.72);
      setMorph('AK_03_BrowInnerUp', 0.65);
      setMorph('AK_04_BrowOuterUpLeft', 0.55);
      setMorph('AK_05_BrowOuterUpRight', 0.55);
    } else if (expr === 'angry') {
      setMorph('AK_01_BrowDownLeft', 0.8);
      setMorph('AK_02_BrowDownRight', 0.8);
      setMorph('AK_50_NoseSneerLeft', 0.45);
      setMorph('AK_51_NoseSneerRight', 0.45);
      setMorph('AK_30_MouthFrownLeft', 0.5);
      setMorph('AK_31_MouthFrownRight', 0.5);
    } else if (expr === 'grin' || expr === 'smile') {
      setMorph('AK_44_MouthSmileLeft', expr === 'grin' ? 0.65 : 0.42);
      setMorph('AK_45_MouthSmileRight', expr === 'grin' ? 0.65 : 0.42);
      setMorph('AK_07_CheekSquintLeft', 0.3);
      setMorph('AK_08_CheekSquintRight', 0.3);
    } else if (expr === 'smirk' || expr === 'smug') {
      setMorph('AK_44_MouthSmileLeft', 0.48);
      setMorph('AK_04_BrowOuterUpLeft', 0.45);
    }

    if (isSpeaking) {
      const amp = loud !== null ? clamp(loud, 0, 1) : 0.45 + 0.35 * Math.sin(t * 14);
      setMorph('AK_25_JawOpen', 0.15 + amp * 0.58);
      setMorph('AK_32_MouthFunnel', amp * 0.25);
      setMorph('AK_42_MouthShrugLower', amp * 0.22);
      setMorph('AK_28_MouthDimpleLeft', 0.18);
      setMorph('AK_29_MouthDimpleRight', 0.18);
    } else if (expr === 'shock' || expr === 'scared') {
      setMorph('AK_25_JawOpen', 0.28);
    }
  }

  return {
    group,
    height: totalHeight,
    headFrac: 0.88,
    parts: { root, headBone, rHandBone, handMount },
    anchors: { head: headAnchor, hand: handMount },
    update,
    setFace(name) { state.face = name || 'smile'; },
    setBound() {},
  };
}
