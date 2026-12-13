import {
  HERO_LOOK,
  VALID_CAMS,
  VALID_ANIMS,
  VALID_FACES,
  VALID_HAIR,
  VALID_ACCESSORIES,
  VALID_THEMES,
  VALID_LIGHTING,
  VALID_GROUND,
  VALID_PLACES,
  VALID_PALETTES,
  VALID_TOP_KINDS,
  BUILTIN_PROPS,
  generateStory,
} from './storygen.mjs';
import { pickDailyTrend, saveStoryHistory, loadRecentHistory } from './trends.mjs';

const VOICES = [
  'en-US-BrianMultilingualNeural',
  'en-US-GuyNeural',
  'en-US-EricNeural',
  'en-US-ChristopherNeural',
  'en-US-AndrewMultilingualNeural',
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const clamp = (v, a, b) => Math.min(b, Math.max(a, Number.isFinite(Number(v)) ? Number(v) : a));
const cleanColor = (c, fallback) => (typeof c === 'string' && HEX_RE.test(c.trim()) ? c.trim() : fallback);
const vec2 = (v, fallback = [0, 0]) =>
  Array.isArray(v) && v.length >= 2
    ? [clamp(v[0], -12, 12), clamp(v[1], -12, 12)]
    : fallback.slice();
const vec3 = (v, fallback = [0, 0, 0]) =>
  Array.isArray(v) && v.length >= 3
    ? [clamp(v[0], -14, 14), clamp(v[1], 0, 16), clamp(v[2], -14, 14)]
    : fallback.slice();

function sanitizeModels(models) {
  if (!Array.isArray(models)) return [];
  const out = [];
  for (const m of models.slice(0, 4)) {
    if (!m || typeof m.name !== 'string') continue;
    const name = m.name.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '');
    if (!name || BUILTIN_PROPS.includes(name)) continue;
    const parts = [];
    for (const p of (Array.isArray(m.parts) ? m.parts : []).slice(0, 16)) {
      if (!p || typeof p !== 'object') continue;
      const type = ['box', 'cylinder', 'sphere', 'cone', 'sign'].includes(p.type) ? p.type : 'box';
      const sz = Array.isArray(p.size) && p.size.length >= 3
        ? [clamp(p.size[0], 0.08, 6), clamp(p.size[1], 0.08, 6), clamp(p.size[2], 0.08, 6)]
        : [0.8, 0.8, 0.8];
      const at = Array.isArray(p.at) && p.at.length >= 3
        ? [clamp(p.at[0], -4, 4), clamp(p.at[1], -2, 6), clamp(p.at[2], -4, 4)]
        : [0, sz[1] / 2, 0];
      parts.push({
        type,
        size: sz,
        at,
        rot: Array.isArray(p.rot) && p.rot.length >= 3
          ? [clamp(p.rot[0], -6.3, 6.3), clamp(p.rot[1], -6.3, 6.3), clamp(p.rot[2], -6.3, 6.3)]
          : undefined,
        color: cleanColor(p.color, '#f2b632'),
        glow: !!p.glow,
        ...(type === 'sign' ? { label: String(p.label || '!').slice(0, 14) } : {}),
      });
    }
    if (parts.length === 1) {
      const p0 = parts[0];
      parts.push(
        { type: 'cylinder', size: [p0.size[0] * 0.45, p0.size[1] * 0.6, p0.size[0] * 0.45], at: [0, p0.at[1] + p0.size[1] * 0.6, 0], color: '#1e293b', glow: false },
        { type: 'sphere', size: [0.22, 0.22, 0.22], at: [0, p0.at[1] + p0.size[1] + 0.18, 0], color: '#38bdf8', glow: true }
      );
    }
    if (parts.length) out.push({ name, parts });
  }
  return out;
}

const WARM_SKINS = ['#f6c9a0', '#e0a97c', '#b98159', '#8d5a3b', '#f1c27d', '#c68642'];
function cleanSkin(c, name, idx) {
  const raw = cleanColor(c, WARM_SKINS[idx % WARM_SKINS.length]);
  if (/alien|zombie|slime|monster|ghost|robot/i.test(name)) return raw;
  const r = parseInt(raw.slice(1, 3), 16);
  const g = parseInt(raw.slice(3, 5), 16);
  const b = parseInt(raw.slice(5, 7), 16);
  // Reject unnatural green/blue/purple tints for ordinary town characters.
  if (g > r + 8 || b > r) return WARM_SKINS[idx % WARM_SKINS.length];
  return raw;
}

function sanitizeStructures(structures) {
  if (!Array.isArray(structures)) return [];
  const out = [];
  for (const s of structures.slice(0, 4)) {
    if (!s || typeof s !== 'object') continue;
    const name = String(s.name || `struct_${out.length + 1}`).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    const parts = [];
    for (const p of (Array.isArray(s.parts) ? s.parts : []).slice(0, 18)) {
      if (!p || typeof p !== 'object') continue;
      const type = ['box', 'cylinder', 'sphere', 'cone', 'sign'].includes(p.type) ? p.type : 'box';
      const sz = Array.isArray(p.size) && p.size.length >= 3
        ? [clamp(p.size[0], 0.2, 16), clamp(p.size[1], 0.2, 18), clamp(p.size[2], 0.2, 16)]
        : [2, 3, 2];
      const at = Array.isArray(p.at) && p.at.length >= 3
        ? [clamp(p.at[0], -10, 10), clamp(p.at[1], 0, 18), clamp(p.at[2], -10, 10)]
        : [0, sz[1] / 2, 0];
      parts.push({
        type,
        size: sz,
        at,
        color: cleanColor(p.color, '#cbd5e1'),
        glow: !!p.glow,
        ...(type === 'sign' ? { label: String(p.label || '!').slice(0, 14) } : {}),
      });
    }
    if (parts.length === 1) {
      const p0 = parts[0];
      parts.push(
        { type: 'box', size: [p0.size[0] + 0.3, 0.35, p0.size[2] + 0.3], at: [p0.at[0], p0.at[1] + p0.size[1] * 0.5 + 0.15, p0.at[2]], color: '#475569', glow: false },
        { type: 'box', size: [p0.size[0] * 0.5, p0.size[1] * 0.25, 0.1], at: [p0.at[0], p0.at[1] + 0.2, p0.at[2] + p0.size[2] * 0.5 + 0.05], color: '#7dd3fc', glow: true }
      );
    }
    if (parts.length) {
      let sx = clamp(s.x ?? 0, -14, 14);
      let sz = clamp(s.z ?? -9, -16, 4);
      // Never place tall background structures right inside the front acting arena.
      if (Math.abs(sx) < 6.5 && sz > -7.5) sz = -8.5;
      out.push({
        name,
        x: sx,
        y: clamp(s.y ?? 0, 0, 10),
        z: sz,
        ...(Number.isFinite(Number(s.scale)) ? { scale: clamp(s.scale, 0.3, 3) } : {}),
        parts,
      });
    }
  }
  return out;
}

function pickLiveAnim(face, idx) {
  if (face === 'shock' || face === 'scared') return idx % 2 === 0 ? 'cower' : 'jump';
  if (face === 'angry') return idx % 2 === 0 ? 'point' : 'shrug';
  if (face === 'grin' || face === 'smug') return ['laugh', 'point', 'clap', 'cheer'][idx % 4];
  if (face === 'sweat') return 'shrug';
  return ['point', 'wave', 'shrug', 'clap'][idx % 4];
}

function separateActors(shotCast) {
  const keys = Object.keys(shotCast);
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = shotCast[keys[i]];
      const b = shotCast[keys[j]];
      if (Math.abs((a.y0 || 0) - (b.y0 || 0)) > 1.2) continue;
      const dx = b.at[0] - a.at[0];
      const dz = b.at[1] - a.at[1];
      const d = Math.hypot(dx, dz);
      if (d < 1.55) {
        const nx = d > 0.05 ? dx / d : 1;
        const nz = d > 0.05 ? dz / d : 0.2;
        const push = (1.6 - d) * 0.55;
        a.at[0] = clamp(a.at[0] - nx * push, -4.8, 4.8);
        a.at[1] = clamp(a.at[1] - nz * push, -3.8, 3.8);
        b.at[0] = clamp(b.at[0] + nx * push, -4.8, 4.8);
        b.at[1] = clamp(b.at[1] + nz * push, -3.8, 3.8);
      }
    }
  }
}

export function validateAndRepairStory(raw, seed = 7) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.shots) || raw.shots.length < 8) {
    throw new Error('AI story missing enough shots');
  }

  const models = sanitizeModels(raw.models);
  const structures = sanitizeStructures(raw.structures);
  const customPropNames = new Set(models.map((m) => m.name));
  const validProp = (n) => BUILTIN_PROPS.includes(n) || customPropNames.has(n);

  const cast = {
    hero: { ...HERO_LOOK, topKind: 'hoodie', face: 'grin' },
  };
  const rawCast = raw.cast && typeof raw.cast === 'object' ? raw.cast : {};
  for (const [key, def] of Object.entries(rawCast)) {
    const name = String(key).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    if (!name || name === 'hero' || !def || typeof def !== 'object') continue;
    if (Object.keys(cast).length >= 6) break;
    cast[name] = {
      skin: cleanSkin(def.skin, name, Object.keys(cast).length),
      shirt: cleanColor(def.shirt, '#c0392b'),
      topKind: VALID_TOP_KINDS.includes(def.topKind) ? def.topKind : (name === 'keeper' ? 'suit' : 'hoodie'),
      pants: cleanColor(def.pants, '#2b2f3a'),
      hair: cleanColor(def.hair, '#1f1a17'),
      hairStyle: VALID_HAIR.includes(def.hairStyle) ? def.hairStyle : 'short',
      face: VALID_FACES.includes(def.face) ? def.face : 'smile',
      height: clamp(def.height ?? 1.0, 0.45, 3.2),
      ...(def.jacket ? { jacket: cleanColor(def.jacket, '#ffcf3f') } : {}),
      ...(def.undershirt ? { undershirt: cleanColor(def.undershirt, '#f7f3e8') } : {}),
      ...(VALID_ACCESSORIES.includes(def.accessory) ? { accessory: def.accessory } : {}),
    };
  }
  if (!cast.keeper && Object.keys(cast).length < 2) {
    cast.keeper = {
      skin: '#f3d5b5',
      shirt: '#2a2a33',
      topKind: 'suit',
      pants: '#2a2a33',
      hair: '#1f1a17',
      hairStyle: 'tophat',
      face: 'smug',
      height: 1.1,
      jacket: '#ffcf3f',
      undershirt: '#f7f3e8',
    };
  }

  const castNames = Object.keys(cast);
  const defaultSpots = {
    hero: [1.2, 3.0],
    keeper: [-1.5, -1.6],
    crowd1: [-2.4, 1.2],
    crowd2: [0.2, 1.6],
    crowd3: [2.8, 1.0],
  };
  const start = {};
  castNames.forEach((n, idx) => {
    start[n] = vec2(raw.start?.[n], defaultSpots[n] || [(idx - 1) * 1.8, 1.4]);
  });

  const env = {
    theme: VALID_THEMES.includes(raw.env?.theme) ? raw.env.theme : 'plaza',
    lighting: VALID_LIGHTING.includes(raw.env?.lighting) ? raw.env.lighting : 'morning',
    groundMode: VALID_GROUND.includes(raw.env?.groundMode) ? raw.env.groundMode : 'paving',
    place: VALID_PLACES.includes(raw.env?.place) ? raw.env.place : 'city',
    ...(VALID_PALETTES.includes(raw.env?.palette) ? { palette: raw.env.palette } : {}),
    ...(raw.env?.buildingScale !== undefined ? { buildingScale: clamp(raw.env.buildingScale, 0.1, 2.5) } : {}),
    signText: String(raw.env?.signText || raw.title || 'IN THIS TOWN').replace(/[^a-zA-Z0-9 !?'-]/g, '').trim().slice(0, 18) || 'IN THIS TOWN',
  };

  const camKey = (c) => [c.type, c.a || '', (c.at || []).join()].join('|');
  const sidePool = [-32, -18, 20, 34, -26, 26];
  const shots = [];
  const rawShots = raw.shots.slice(0, 28);

  for (let i = 0; i < rawShots.length; i++) {
    const s = rawShots[i] || {};
    let line = String(s.line || '').replace(/[{}"]/g, '').trim();
    if (!line) continue;
    line = line
      .replace(/\bcrowd1\b/gi, 'Maya')
      .replace(/\bcrowd2\b/gi, 'Leo')
      .replace(/\bcrowd3\b/gi, 'Sam')
      .replace(/\bcustom[_ ]gadget\b/gi, 'glowing gadget');
    const words = line.split(/\s+/);
    if (words.length > 16) line = words.slice(0, 16).join(' ');
    if (i === 0 && !/^in this town,/i.test(line)) {
      line = `In this town, ${line.charAt(0).toLowerCase()}${line.slice(1)}`;
    } else if (i > 0 && /^in this town,?\s+/i.test(line)) {
      line = line.replace(/^in this town,?\s+/i, '');
      line = line.charAt(0).toUpperCase() + line.slice(1);
    }
    if (i === rawShots.length - 1 && !/[.!?]$/.test(line)) line += '.';

    const shotCast = {};
    for (const [k, spec] of Object.entries(s.cast || {})) {
      const name = String(k).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
      if (!cast[name] || !spec || typeof spec !== 'object') continue;
      shotCast[name] = {
        at: vec2(spec.at, start[name]),
        ...(spec.from ? { from: vec2(spec.from, start[name]) } : {}),
        yaw: Number.isFinite(Number(spec.yaw)) ? Number(spec.yaw) : 0,
        ...(spec.y0 !== undefined ? { y0: clamp(spec.y0, 0, 12) } : {}),
        ...(spec.yFrom !== undefined ? { yFrom: clamp(spec.yFrom, 0, 12) } : {}),
        ...(spec.scale !== undefined ? { scale: clamp(spec.scale, 0.35, 3.5) } : {}),
        ...(spec.scaleFrom !== undefined ? { scaleFrom: clamp(spec.scaleFrom, 0.35, 3.5) } : {}),
        anim: VALID_ANIMS.includes(spec.anim) ? spec.anim : (i === 0 ? 'run' : 'idle'),
        face: VALID_FACES.includes(spec.face) ? spec.face : cast[name].face,
        ...(spec.jump ? { jump: true } : {}),
      };
    }
    if (Object.keys(shotCast).length === 0) {
      const who = castNames[i % castNames.length];
      shotCast[who] = { at: start[who], yaw: 0, anim: i === 0 ? 'run' : pickLiveAnim(cast[who].face, i), face: cast[who].face };
    }
    const freezeLine = /\b(froze|frozen|statue|still|never moved)\b/i.test(line);
    for (const [name, cSpec] of Object.entries(shotCast)) {
      if (cSpec.anim === 'idle' && !freezeLine) {
        cSpec.anim = pickLiveAnim(cSpec.face, i);
      }
    }
    if (/\b(everyone|townsfolk|crowd|villagers|everybody|people|kids?|boys?|girls?|friends?|neighbors?|students?|customers?)\b/i.test(line)) {
      for (const extra of ['crowd1', 'crowd2']) {
        if (cast[extra] && !shotCast[extra]) {
          shotCast[extra] = {
            at: start[extra].slice(),
            yaw: 0,
            anim: /\b(run|sprint|chase|rush|flee|vanish)\b/i.test(line) ? 'run' : 'cower',
            face: /\b(laugh|cheer|giggle)\b/i.test(line) ? 'grin' : 'shock',
          };
        }
      }
    }
    if (cast.keeper && !shotCast.keeper && /\b(keeper|mayor|boss|villain)\b/i.test(line)) {
      shotCast.keeper = { at: start.keeper.slice(), yaw: 0, anim: 'point', face: 'smug' };
    }

    const rawCam = s.cam && typeof s.cam === 'object' ? s.cam : {};
    let camType = VALID_CAMS.includes(rawCam.type) ? rawCam.type : 'medium';
    const visibleActors = Object.keys(shotCast);
    let camA = rawCam.a && cast[rawCam.a] ? rawCam.a : visibleActors[0];
    if (!shotCast[camA]) {
      shotCast[camA] = { at: start[camA], yaw: 0, anim: pickLiveAnim(cast[camA].face, i), face: cast[camA].face };
    }
    let camB = rawCam.b && cast[rawCam.b] ? rawCam.b : undefined;
    if (camB && !shotCast[camB] && ['two', 'wide', 'pan', 'pullback'].includes(camType)) {
      shotCast[camB] = { at: start[camB].slice(), yaw: 0, anim: pickLiveAnim(cast[camB].face, i + 1), face: cast[camB].face };
    }
    if (camType === 'two') {
      if (!camB || camB === camA) camB = castNames.find((n) => n !== camA);
      if (!camB) camType = 'medium';
      else if (!shotCast[camB]) {
        shotCast[camB] = { at: start[camB], yaw: 0, anim: pickLiveAnim(cast[camB].face, i + 1), face: cast[camB].face };
      }
    }
    separateActors(shotCast);

    const defaultSide = ['close', 'medium', 'low', 'dolly', 'top'].includes(camType)
      ? sidePool[(i + Math.abs(seed)) % sidePool.length]
      : undefined;

    const cam = {
      type: camType,
      ...(camType === 'wide'
        ? {
            at: Array.isArray(rawCam.at) ? vec3(rawCam.at, [0.8, 4.2, 9.6]) : [0.8, 4.2, 9.6],
            target: Array.isArray(rawCam.target) ? vec3(rawCam.target, [0, 2.0, -2.0]) : [0, 2.0, -2.0],
          }
        : { a: camA, ...(camB ? { b: camB } : {}) }),
      ...(rawCam.side !== undefined ? { side: clamp(rawCam.side, -55, 55) } : (defaultSide !== undefined ? { side: defaultSide } : {})),
      ...(rawCam.roll !== undefined ? { roll: clamp(rawCam.roll, -12, 12) } : {}),
      fov: clamp(rawCam.fov ?? (camType === 'wide' ? 54 : 40), 30, 68),
      ...(rawCam.shake ? { shake: true } : {}),
    };

    if (shots.length > 0 && camKey(cam) === camKey(shots[shots.length - 1].cam)) {
      const altTypes = ['close', 'medium', 'low', 'dolly', 'whip', 'orbit'];
      cam.type = altTypes.find((t) => t !== cam.type) || 'orbit';
      delete cam.at;
      delete cam.target;
      cam.a = camA;
      cam.side = -1 * (cam.side || 24);
    }

    const shotProps = {};
    const actorPts = Object.values(shotCast).map((c) => c.at || [0, 0]);
    for (const [pName, pSpec] of Object.entries(s.props || {})) {
      const cleanProp = String(pName).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
      if (!validProp(cleanProp) || !pSpec || typeof pSpec !== 'object') continue;
      let at = vec3(pSpec.at, [2.1, 0, 1.5]);
      // Prevent props from spawning directly inside a standing character.
      for (const [ax, az] of actorPts) {
        if (Math.hypot(at[0] - ax, at[2] - az) < 1.5 && at[1] < 2.2) {
          at = [clamp(ax + (at[0] >= ax ? 2.1 : -2.1), -5, 5), at[1], at[2]];
        }
      }
      shotProps[cleanProp] = {
        at,
        ...(pSpec.from ? { from: vec3(pSpec.from, at) } : {}),
        ...(pSpec.scale !== undefined ? { scale: clamp(pSpec.scale, 0.25, 4) } : {}),
        ...(pSpec.scaleFrom !== undefined ? { scaleFrom: clamp(pSpec.scaleFrom, 0.25, 4) } : {}),
        ...(pSpec.fall ? { fall: true } : {}),
        ...(pSpec.spin ? { spin: clamp(pSpec.spin, -3, 3) } : {}),
        show: pSpec.show !== false,
      };
    }

    const shotPlace = VALID_PLACES.includes(s.place) ? s.place : (VALID_PLACES.includes(s.env?.place) ? s.env.place : undefined);
    const shotEnv = (s.env && typeof s.env === 'object') || shotPlace
      ? {
          ...(VALID_GROUND.includes(s.env?.groundMode) ? { groundMode: s.env.groundMode } : {}),
          ...(VALID_LIGHTING.includes(s.env?.lighting) ? { lighting: s.env.lighting } : {}),
          ...(shotPlace ? { place: shotPlace } : {}),
        }
      : undefined;
    const rawBs = s.buildingScale ?? s.env?.buildingScale;
    const buildingScale = Number.isFinite(Number(rawBs))
      ? clamp(rawBs, 0.1, 2.5)
      : (/\b(buildings?|houses?|towers?|town)\b.*\b(shrink|shrank|tiny|collapse)\b/i.test(line) ? 0.28 : undefined);

    shots.push({
      line,
      cam,
      cast: shotCast,
      ...(buildingScale !== undefined ? { buildingScale } : {}),
      ...(Object.keys(shotProps).length ? { props: shotProps } : {}),
      ...(shotEnv && Object.keys(shotEnv).length ? { env: shotEnv } : {}),
    });
  }

  if (shots.length < 8) throw new Error('Too few valid shots after repair');

  const title = String(raw.title || `In This Town Episode ${seed}`).trim().slice(0, 60);
  return {
    title,
    family: 'ai',
    env,
    models,
    ...(structures.length ? { structures } : {}),
    seed,
    fps: 30,
    voice: {
      name: VOICES[Math.abs(seed) % VOICES.length],
      rate: '+14%',
      pitch: '+5Hz',
      lead: 0.14,
      tail: 0.16,
    },
    size: { final: [1080, 1920], preview: [540, 960] },
    quality: { dof: true, shadows: true, msaa: true },
    cast,
    start,
    shots,
  };
}

function buildDirectorPrompt(seed, { topic, trend, avoidTitles = [] }) {
  const useTrend = topic || (seed % 3 !== 0 && trend);
  const premise = topic
    ? `User topic: "${topic}".`
    : useTrend
      ? `Today's trending inspiration: "${trend.topic}"${trend.angle ? ` (angle idea: ${trend.angle})` : ''}. Turn this into a funny/dramatic "In this town..." rule!`
      : `Invent a totally original, surprising "In this town..." rule (not about gravity, loud voices, or giant babies).`;

  const avoid = avoidTitles.length ? `Do NOT repeat these recent titles: ${avoidTitles.slice(-6).join('; ')}.` : '';

  return `Direct a PROPER 60-85 second 3D blocky YouTube Short ("In This Town..." style).
${premise}
${avoid}

Return ONLY compact JSON (no markdown, omit default 0/1/false fields) with this structure:
{
  "title": "3-5 word catchy title",
  "env": { "place": "city|suburb|park|school|diner|floating|plaza|room|alley", "palette": "sunny|pastel|neon|autumn|arctic|retro", "theme": "plaza|market|festival|dusk|tower|shacks", "lighting": "morning|noon|afternoon|dusk|night|space|redalert", "groundMode": "paving|lava|water|gold|void", "signText": "2-3 WORD SIGN" },
  "cast": {
    "keeper": { "skin": "#hex", "shirt": "#hex", "topKind": "suit|hoodie|stripes|vest|tee", "pants": "#hex", "hair": "#hex", "hairStyle": "tophat|crown|beanie|headphones|spiky|bob|bun|curly|mohawk|hood|baby_curl|headband", "face": "smug|angry|smile|grin|shock|flat|sweat|scared|smirk|deadpan", "height": 1.1, "accessory": "monocle|glasses|cape|backpack" },
    "crowd1": { "skin": "#hex", "shirt": "#hex", "topKind": "hoodie|stripes|vest|tee", "pants": "#hex", "hair": "#hex", "hairStyle": "spiky|bob|cap|beanie|headphones|bun|curly", "face": "shock|smile", "height": 1.0 },
    "crowd2": { "skin": "#hex", "shirt": "#hex", "topKind": "vest|hoodie|tee", "pants": "#hex", "hair": "#hex", "hairStyle": "hood|mohawk|bob|beanie", "face": "smile", "height": 0.9 }
  },
  "models": [
    {
      "name": "custom_gadget",
      "parts": [
        { "type": "box", "size": [0.9, 0.5, 0.7], "at": [0, 0.25, 0], "color": "#2563eb" },
        { "type": "cylinder", "size": [0.22, 0.5, 0.22], "at": [0, 0.65, 0], "color": "#f59e0b" },
        { "type": "sphere", "size": [0.28, 0.28, 0.28], "at": [0, 0.98, 0], "color": "#38bdf8", "glow": true }
      ]
    }
  ],
  "shots": [
    {
      "line": "Shot 1 MUST begin with 'In this town, ...'. Shots 2-19 MUST NOT begin with 'In this town'!",
      "place": "city|suburb|park|school|diner|floating|room|alley|plaza",
      "buildingScale": 1.0,
      "cam": { "type": "wide|medium|close|low|top|orbit|two|pan|whip|dolly|crashzoom|pullback", "a": "hero|keeper|...", "b": "optional second char", "side": -30, "roll": 0 },
      "env": { "groundMode": "optional mid-story change", "lighting": "optional change" },
      "cast": {
        "hero": { "at": [x,z], "from": [optional walk start x,z], "anim": "run|jump|point|shrug|cheer|cower|wave|laugh|cry|eat|climb|float|sit|collapse|clap|sneak", "face": "grin" },
        "crowd1": { "at": [-2.0, 0.5], "anim": "cower", "face": "shock" }
      },
      "props": {
        "custom_prop_or_builtin": { "at": [x,y,z], "from": [x,y,z], "fall": true }
      }
    }
  ]
}

Story, Voice & Cinematography Rules (STRICT):
1. VOICE STYLE — CURIOUS TEENAGER SHARING A SECRET:
   - Write every line in 1st-person ("I", "my", "me") like a curious teenager telling a spooky/weird true secret aloud (naturally, with complete sentences and contractions like "didn't", "couldn't", "wasn't").
   - NEVER write choppy 3-word newspaper headlines like "Crowd screams backs" or technical IDs like "Crowd1", "Crowd2", or "custom_gadget" in spoken lines! Call extra characters "Maya", "Leo", "everyone", or "my friend".
2. 4-BEAT AUDIO HOOK + 6-BEAT STORY ARC (18-20 shots, ~60-80s total, 7-13 words per line):
   - Shot 1 (The Weird Rule): ONLY Shot 1 begins with "In this town, ...". Show action IMMEDIATELY (never idle).
   - Shot 2 (Mystery Blindspot): Reveal everybody saw/did something first except you (e.g., "Everybody saw it happening except me at first.").
   - Shot 3 (Something Wrong): Show your version looked wrong or crept out the street (e.g., "Mine looked wrong from the very first second.").
   - Shot 4 (The Pick / Stakes): Pull the viewer in to know why (e.g., "And somehow I was the only person it picked.").
   - Shots 5-8 (World & Habit): Show a distinct primary world (suburb, city, park, school, diner, or floating — DO NOT use plaza!) + secondary places (room, alley).
   - Shots 9-12 (Villain Conflict): The keeper/villain abuses the rule while 2-4 characters react actively (>=1.8m apart).
   - Shots 13-15 (Failed Try): I try a clever plan to outsmart him, and it backfires!
   - Shots 16-20 (Twist & Payoff + Ending): An early detail/custom prop flips the rule on the keeper, ending on a crisp secret/ironic punchline. Only set "buildingScale": 0.25 if buildings actually shrink.
3. Camera Variety: Alternate wide/top/whip/pan/dolly/low/close/two/orbit/crashzoom/pullback and vary "side" angles (-35 to +35) so NO two consecutive shots match. Use roll (-7 or 7) on shock beats.
4. Builtin props: ${BUILTIN_PROPS.join(', ')}. Use realistic warm skin hexes (#f1c27d, #e0a97c, #b98159, #8d5a3b) for townsfolk.
5. Zero double-quotes inside dialogue lines. Stage bounds: x:[-5,5], z:[-4,4], y:[0,8].`;
}

export function extractJson(text) {
  const cleaned = String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  if (start === -1) throw new Error('No JSON object in AI output');
  let depth = 0;
  let inStr = false;
  let esc = false;
  let end = -1;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (esc) { esc = false; continue; }
    if (ch === '\\' && inStr) { esc = true; continue; }
    if (ch === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  const slice = (end > start ? cleaned.slice(start, end + 1) : cleaned.slice(start)).replace(/,\s*([}\]])/g, '$1');
  try {
    return JSON.parse(slice);
  } catch (err) {
    // Recover complete shots if output hit a token cap mid-way through the trailing shot.
    const shotsIdx = slice.indexOf('"shots"');
    if (shotsIdx !== -1) {
      let cut = slice.lastIndexOf('},');
      while (cut > shotsIdx) {
        try {
          const recovered = JSON.parse(`${slice.slice(0, cut + 1)}]}`);
          if (Array.isArray(recovered.shots) && recovered.shots.length >= 8) return recovered;
        } catch {}
        cut = slice.lastIndexOf('},', cut - 1);
      }
    }
    throw err;
  }
}

async function callOpenAICompat(url, key, model, prompt, useJsonFormat = true, temperature = 0.85) {
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  const body = {
    model,
    messages: [
      { role: 'system', content: 'You output compact strict JSON only for a 3D blocky Shorts director.' },
      { role: 'user', content: prompt },
    ],
    temperature,
    max_tokens: 8192,
  };
  if (useJsonFormat) body.response_format = { type: 'json_object' };
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(55000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

async function listGroqModels(key) {
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const ids = (data.data || [])
      .map((m) => m.id)
      .filter((id) => id && !/whisper|guard|tts|embed/i.test(id));
    const preferred = [
      'llama-3.3-70b-versatile',
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'llama-3.1-8b-instant',
      'qwen/qwen3-32b',
    ];
    return [...preferred.filter((p) => ids.includes(p)), ...ids.filter((id) => !preferred.includes(id))];
  } catch {
    return [];
  }
}

async function callGroq(key, prompt, temperature = 0.85, startIdx = 0) {
  const discovered = await listGroqModels(key);
  const candidates = [
    process.env.GROQ_MODEL,
    ...discovered,
    'llama-3.3-70b-versatile',
    'openai/gpt-oss-20b',
    'llama-3.1-8b-instant',
  ].filter((v, i, a) => v && a.indexOf(v) === i);

  let lastErr;
  for (const model of candidates.slice(startIdx, startIdx + 4)) {
    try {
      return await callOpenAICompat('https://api.groq.com/openai/v1/chat/completions', key, model, prompt, true, temperature);
    } catch (err) {
      lastErr = err;
      if (!/404|model_not_found|400/i.test(err.message)) throw err;
    }
  }
  throw lastErr || new Error('No Groq model available');
}

async function callGemini(key, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.9, responseMimeType: 'application/json' },
    }),
    signal: AbortSignal.timeout(55000),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

export async function generateStoryAsync({ seed = 7, topic = '', mode = 'auto', stateFile } = {}) {
  if (mode === 'builtin') return generateStory(seed);

  const recent = loadRecentHistory(stateFile);
  const avoidTitles = recent.map((r) => r.title).filter(Boolean);
  const trend = topic ? { topic, source: 'user' } : await pickDailyTrend(seed, { stateFile, allowNetwork: true });
  const prompt = buildDirectorPrompt(seed, { topic, trend, avoidTitles });

  const attempts = [];
  if (process.env.GEMINI_API_KEY) {
    attempts.push(['gemini', () => callGemini(process.env.GEMINI_API_KEY, prompt)]);
  }
  if (process.env.GROQ_API_KEY) {
    attempts.push(['groq', () => callGroq(process.env.GROQ_API_KEY, prompt, 0.85, 0)]);
    attempts.push(['groq-alt', () => callGroq(process.env.GROQ_API_KEY, prompt, 0.72, 1)]);
  }
  attempts.push([
    'pollinations',
    () => callOpenAICompat('https://text.pollinations.ai/openai', null, 'openai', prompt, true),
  ]);

  for (const [provider, run] of attempts) {
    try {
      const text = await run();
      const parsed = extractJson(text);
      const story = validateAndRepairStory(parsed, seed);
      story.aiProvider = provider;
      story.trend = trend?.topic || null;
      saveStoryHistory(stateFile, { title: story.title, trend: story.trend, via: provider, seed });
      return story;
    } catch (err) {
      console.warn(`  ! AI director (${provider}) skipped: ${err.message}`);
    }
  }

  const fallback = generateStory(seed);
  saveStoryHistory(stateFile, { title: fallback.title, trend: null, via: fallback.family, seed });
  return fallback;
}
