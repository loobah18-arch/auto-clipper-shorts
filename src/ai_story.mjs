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
  VALID_MOODS,
  VALID_PALETTES,
  VALID_TOP_KINDS,
  BUILTIN_PROPS,
  generateStory,
} from './storygen.mjs';
import { saveStoryHistory, loadRecentHistory } from './trends.mjs';
import { pickRealCase } from './cases.mjs';
import { sanitizeScultaScript } from './sculta_models.mjs';
import { fetchCasePhotos } from './real_photos.mjs';
import { humanizeLine, humanizeLinesSequence, HUMANIZER_PROMPT_RULES, buildHumanizerEditorPrompt } from './humanizer.mjs';
import { RETENTION_PROMPT_RULES, isAbstractOpeningMention } from './retention_rules.mjs';
import { isBlockedPlaceholderScript } from './engine/prop_policy.mjs';
import { resolvePovGender } from './rocketbox_assets.mjs';

const VOICES = [
  'en-US-AndrewNeural',
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const SKIN_HEX_SET = new Set(['#f1c27d', '#e0a97c', '#b98159', '#8d5a3b', '#f0c4a0', '#f6c9a0']);
const OUTFIT_COLORS = ['#1e3a8a', '#0f766e', '#b91c1c', '#334155', '#4338ca', '#15803d', '#0369a1', '#f8fafc'];
const HAIR_COLORS = ['#2a1d17', '#4b2e1e', '#1e293b', '#7c2d12', '#d97706', '#3b2f2f'];
const pickNonSkinColor = (hex, fallbackList, idx = 0) => {
  const c = String(hex || '').trim().toLowerCase();
  return !HEX_RE.test(c) || SKIN_HEX_SET.has(c) ? fallbackList[Math.abs(idx) % fallbackList.length] : c;
};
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
    const rawName = m.name.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '');
    const baseBuiltin = rawName.replace(/_(?:prop|model|item|object)$/i, '');
    if (!rawName || BUILTIN_PROPS.includes(rawName) || BUILTIN_PROPS.includes(baseBuiltin) || rawName === 'case_specific_prop' || rawName === 'custom_clue') continue;
    const name = rawName;
    const scultaScript = sanitizeScultaScript(m.scultaScript || '');
    if (isBlockedPlaceholderScript(name, scultaScript)) continue;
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
    if (parts.length || scultaScript) {
      out.push({ name, ...(scultaScript ? { scultaScript } : {}), parts });
    }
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
    const scultaScript = sanitizeScultaScript(s.scultaScript || '');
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
    if (scultaScript && !parts.length) {
      parts.push({ type: 'box', size: [2, 3, 2], at: [0, 1.5, 0], color: '#cbd5e1', glow: false });
    }
    if (parts.length || scultaScript) {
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
        ...(scultaScript ? { scultaScript } : {}),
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

function separateActors(shotCast, primary = 'hero', place = '') {
  const keys = Object.keys(shotCast);
  const xLim = place === 'plane' ? 0.65 : 4.2;
  // Clamp narrow-aisle X coordinates FIRST so distance checks see their true final spots.
  if (place === 'plane') {
    for (const c of Object.values(shotCast)) {
      c.at[0] = clamp(c.at[0], -xLim, xLim);
    }
  }
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = shotCast[keys[i]];
      const b = shotCast[keys[j]];
      if (Math.abs((a.y0 || 0) - (b.y0 || 0)) > 1.2) continue;
      const dx = b.at[0] - a.at[0];
      const dz = b.at[1] - a.at[1];
      const d = Math.hypot(dx, dz);
      // Push overlapping actors apart AND prevent one from standing right in front of the speaker along Z.
      if (d < 1.85 || (Math.abs(dx) < 1.05 && Math.abs(dz) < 3.2)) {
        const secondary = keys[i] === primary ? b : a;
        const other = secondary === b ? a : b;
        if (place === 'plane') {
          secondary.at[0] = clamp(other.at[0] >= 0 ? -0.58 : 0.58, -xLim, xLim);
          secondary.at[1] = clamp(other.at[1] - 2.9, -5.0, 3.6);
        } else {
          const dirX = secondary.at[0] >= other.at[0] ? 1 : -1;
          secondary.at[0] = clamp(other.at[0] + dirX * 2.0, -xLim, xLim);
          secondary.at[1] = clamp(Math.min(secondary.at[1], other.at[1] - 0.6), -3.8, 3.8);
        }
      }
    }
  }
}

const ROLE_STYLES = {
  detective: { skin: '#e0a97c', shirt: '#1e293b', topKind: 'suit', pants: '#0f172a', hair: '#2a1d17', hairStyle: 'beanie', accessory: 'glasses', height: 1.06 },
  guard:     { skin: '#b98159', shirt: '#1d4ed8', topKind: 'vest', pants: '#1e293b', hair: '#1f1a17', hairStyle: 'cap', accessory: 'backpack', height: 1.05 },
  thief:     { skin: '#8d5a3b', shirt: '#111827', topKind: 'hoodie', pants: '#1f2937', hair: '#1f1a17', hairStyle: 'hood', height: 1.04 },
  witness:   { skin: '#f6c9a0', shirt: '#d97706', topKind: 'tee', pants: '#334155', hair: '#4b3832', hairStyle: 'bob', height: 0.96 },
  pilot:     { skin: '#e0a97c', shirt: '#0f172a', topKind: 'suit', pants: '#1e293b', hair: '#3b2f2f', hairStyle: 'cap', accessory: 'glasses', height: 1.04 },
  keeper:    { skin: '#f1c27d', shirt: '#374151', topKind: 'suit', pants: '#1f2937', hair: '#2a1d17', hairStyle: 'tophat', accessory: 'monocle', height: 1.08 },
  crowd1:    { skin: '#b98159', shirt: '#0d9488', topKind: 'vest', pants: '#1e293b', hair: '#2a1d17', hairStyle: 'spiky', height: 0.98 },
  crowd2:    { skin: '#8d5a3b', shirt: '#be123c', topKind: 'tee', pants: '#1f2937', hair: '#1f1a17', hairStyle: 'curly', height: 0.94 },
};

export function validateAndRepairStory(raw, seed = 7) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.shots) || raw.shots.length < 8) {
    throw new Error('AI story missing enough shots');
  }

  const models = sanitizeModels(raw.models);
  const structures = sanitizeStructures(raw.structures);
  const customPropNames = new Set(models.map((m) => m.name));
  const validProp = (n) => BUILTIN_PROPS.includes(n) || customPropNames.has(n);

  const rawCast = raw.cast && typeof raw.cast === 'object' ? raw.cast : {};
  const rawHero = rawCast.hero && typeof rawCast.hero === 'object' ? rawCast.hero : {};
  const cast = {
    hero: {
      ...HERO_LOOK,
      skin: cleanSkin(rawHero.skin || HERO_LOOK.skin, 'hero', 0),
      shirt: pickNonSkinColor(rawHero.shirt, [HERO_LOOK.shirt, ...OUTFIT_COLORS], 0),
      jacket: pickNonSkinColor(rawHero.jacket || '#1e3a8a', OUTFIT_COLORS, 0),
      topKind: VALID_TOP_KINDS.includes(rawHero.topKind) ? rawHero.topKind : 'suit',
      pants: pickNonSkinColor(rawHero.pants, ['#1e293b', '#334155'], 0),
      hair: pickNonSkinColor(rawHero.hair, HAIR_COLORS, 0),
      hairStyle: VALID_HAIR.includes(rawHero.hairStyle) ? rawHero.hairStyle : 'short',
      face: VALID_FACES.includes(rawHero.face) ? rawHero.face : 'smile',
    },
  };
  for (const [key, def] of Object.entries(rawCast)) {
    const name = String(key).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    if (!name || name === 'hero' || !def || typeof def !== 'object') continue;
    if (Object.keys(cast).length >= 6) break;
    const rolePreset = ROLE_STYLES[name] || ROLE_STYLES[Object.keys(ROLE_STYLES)[(Math.abs(seed) + Object.keys(cast).length) % 8]];
    const cIdx = Object.keys(cast).length;
    cast[name] = {
      skin: cleanSkin(def.skin || rolePreset.skin, name, cIdx),
      shirt: pickNonSkinColor(def.shirt, [rolePreset.shirt, ...OUTFIT_COLORS], cIdx),
      topKind: VALID_TOP_KINDS.includes(def.topKind) ? def.topKind : (rolePreset.topKind || 'hoodie'),
      pants: pickNonSkinColor(def.pants, [rolePreset.pants, '#1e293b'], cIdx + 1),
      hair: pickNonSkinColor(def.hair, HAIR_COLORS, cIdx),
      hairStyle: VALID_HAIR.includes(def.hairStyle) ? def.hairStyle : (rolePreset.hairStyle || 'short'),
      face: VALID_FACES.includes(def.face) ? def.face : 'smile',
      height: clamp(def.height ?? rolePreset.height ?? 1.0, 0.45, 3.2),
      ...(def.jacket ? { jacket: pickNonSkinColor(def.jacket, OUTFIT_COLORS, cIdx + 2) } : {}),
      ...(def.undershirt ? { undershirt: cleanColor(def.undershirt, '#f7f3e8') } : {}),
      ...(VALID_ACCESSORIES.includes(def.accessory) ? { accessory: def.accessory } : (rolePreset.accessory ? { accessory: rolePreset.accessory } : {})),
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

  const rawLighting = VALID_LIGHTING.includes(raw.env?.lighting) ? raw.env.lighting : 'morning';
  const rawGround = VALID_GROUND.includes(raw.env?.groundMode) ? raw.env.groundMode : 'paving';
  const env = {
    theme: VALID_THEMES.includes(raw.env?.theme) ? raw.env.theme : 'plaza',
    lighting: rawLighting === 'night' ? 'morning' : rawLighting,
    // Never default real-world ground to floating black "void" outside explicit space scenes
    groundMode: rawGround === 'void' && rawLighting !== 'space' ? 'paving' : rawGround,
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
    line = humanizeLine(line
      .replace(/\bcrowd1\b/gi, 'Maya')
      .replace(/\bcrowd2\b/gi, 'Leo')
      .replace(/\bcrowd3\b/gi, 'Sam')
      .replace(/\b(?:detective|officer|agent|inspector|mister|mr\.?)\s+keeper\b/gi, 'Detective Voss')
      .replace(/^keeper\s+/i, 'The suspect ')
      .replace(/\b(?:the\s+)?keeper\s+(smirked|snatched|grabbed|ran|bolted|vanished|laughed|pointed|slipped|pulled)\b/gi, 'the suspect $1')
      .replace(/\bcustom[_ ]clue\s*(?:box|case|item)?\b/gi, 'hidden clue')
      .replace(/\bcustom[_ ]gadget\b/gi, 'glowing gadget')
      .replace(/,?\s*\b(?:heart pounding(?: like a drum| in the rain| behind my chest)?|(?:shadows?|darkness)\s+swallowing(?:\s+me)?|whispered silent tides|sunrise glimmer|eyes haunting|trembling in my grip|chilling silence(?: inside)?|the air stale and cold|felt the weight of my sins|mystery still lingers|evidence stays|its airstair humming low|my eyes widened|the distant wind|waiting for clues|case never truly ends|fuels podcasts|endless speculation)\b/gi, '')
      .replace(/\b(?:aviacionavion|july 2016)\s*/gi, '')
      .replace(/\b(?:b-fbi|b fbi)\b/gi, 'FBI')
      .replace(/\b[a-z]{4,}map\b/gi, (m) => (/^(?:road|mind|heat|site|home|star|sub|re)map$/i.test(m) ? m : 'map'))
      .replace(/\b(the|a|an)\s+(\w+)[,;\s]+\1\s+\2\b/gi, '$1 $2')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([.,!?])/g, '$1')
      .trim());
    const words = line.split(/\s+/);
    if (words.length > 16) line = words.slice(0, 16).join(' ');
    if (i === 0 && !/^(in|on|at)\s+/i.test(line)) {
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
    const runLine = /\b(ran|run|running|sprint|sprinted|sprinting|dash|dashed|rushed|bolted|fled|chased)\b/i.test(line);
    const groupRunLine = /\b(we|they|everyone|everybody|crowd|police|guards|officers)\s+(ran|sprinted|dashed|rushed|bolted|fled)\b/i.test(line);
    const sneakLine = !runLine && /\b(crept|tiptoed|snuck|slipped|ducked|stayed unseen)\b/i.test(line);
    const boundLine = /\b(bound|tied|cuffed|restrained)\b/i.test(line);
    const entriesCast = Object.entries(shotCast);
    for (const [name, cSpec] of entriesCast) {
      if (runLine && (name === 'hero' || groupRunLine || entriesCast.length === 1)) {
        cSpec.anim = 'run';
        if (!cSpec.from) {
          cSpec.from = [clamp(cSpec.at[0] - 1.8, -6, 6), cSpec.at[1]];
          cSpec.at = [clamp(cSpec.at[0] + 1.4, -6, 6), cSpec.at[1]];
        }
      } else if (sneakLine && cSpec.anim === 'idle') {
        cSpec.anim = 'sneak';
      } else if (/\b(sat|seated|sitting)\b/i.test(line) && !runLine) {
        cSpec.anim = 'sit';
      } else if (/\b(collapsed|fell down|tripped|dropped to the floor)\b/i.test(line) && !runLine) {
        cSpec.anim = 'collapse';
      } else if (/\b(jumped|leapt|hopped)\b/i.test(line) && !runLine) {
        cSpec.anim = 'jump';
      } else if (/\b(climbed|crawled|hoisted)\b/i.test(line) && !runLine) {
        cSpec.anim = 'climb';
      } else if (/\b(cried|sobbed)\b/i.test(line) && !runLine) {
        cSpec.anim = 'cry';
      } else if (/\b(waved|signaled|flagged)\b/i.test(line) && !runLine) {
        cSpec.anim = 'wave';
      } else if (/\b(pointed|showed|examined|spotted|stared)\b/i.test(line) && !runLine && cSpec.anim === 'idle') {
        cSpec.anim = 'point';
      } else if (cSpec.anim === 'idle' && !freezeLine) {
        cSpec.anim = pickLiveAnim(cSpec.face, i);
      }
      if (boundLine && (entriesCast.length === 1 || name === 'hero' || name === 'crowd1' || name === 'crowd2')) {
        cSpec.bound = true;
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

    const FRAMING_MAP = { wide: 'wide', medium: 'medium', close: 'close', 'close-up': 'close', insert: 'insert', over: 'over', 'over-the-shoulder': 'over', whip: 'whip' };
    const rawCam = s.cam && typeof s.cam === 'object' ? s.cam : {};
    const mappedFraming = FRAMING_MAP[String(s.framing || '').toLowerCase()];
    let camType = VALID_CAMS.includes(rawCam.type) ? rawCam.type : (mappedFraming || 'medium');
    const visibleActors = Object.keys(shotCast);
    const subjKey = String(s.subject || rawCam.a || '').toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    let camA = cast[subjKey] ? subjKey : visibleActors[0];
    if (!shotCast[camA]) {
      shotCast[camA] = { at: start[camA], yaw: 0, anim: pickLiveAnim(cast[camA].face, i), face: cast[camA].face };
    }
    const prevShot = shots[shots.length - 1];
    // Never allow two medium shots of the same character in a row
    if (prevShot && camType === 'medium' && prevShot.cam?.type === 'medium' && prevShot.cam?.a === camA) {
      camType = i % 2 === 0 ? 'close' : 'whip';
    }
    let camB = rawCam.b && cast[rawCam.b] ? rawCam.b : undefined;
    if (camB && !shotCast[camB] && ['two', 'over', 'wide', 'pan', 'pullback'].includes(camType)) {
      shotCast[camB] = { at: start[camB].slice(), yaw: 0, anim: pickLiveAnim(cast[camB].face, i + 1), face: cast[camB].face };
    }
    if (camType === 'two' || camType === 'over') {
      if (!camB || camB === camA) camB = castNames.find((n) => n !== camA);
      if (!camB) camType = 'medium';
      else if (!shotCast[camB]) {
        shotCast[camB] = { at: start[camB], yaw: 0, anim: pickLiveAnim(cast[camB].face, i + 1), face: cast[camB].face };
      }
    }
    let shotPlace = VALID_PLACES.includes(s.place) ? s.place : (VALID_PLACES.includes(s.env?.place) ? s.env.place : undefined);
    let shotGround = VALID_GROUND.includes(s.env?.groundMode) ? s.env.groundMode : undefined;
    // Strict word-to-scene matching so 3D sets always match what the narrator is talking about right now
    const SCENE_MATCHERS = [
      [/\b(water|ocean|bay|waves|raft|paddled|swam|river)\b/i, 'park', 'water'],
      [/\b(woods|forest|trees|cabin|lighthouse|mountain|snow|camp)\b/i, 'cabin'],
      [/\b(plane|flight|boeing|727|jet|aircraft|airliner|stewardess|cockpit|airstairs?|parachutes?)\b/i, 'plane'],
      [/\b(museum|gallery|paintings?|vermeer|rembrandt|degas|empty frames?|louvre|statues?)\b/i, 'museum'],
      [/\b(vault|safe deposit|bank vault|strongroom|gold bars)\b/i, 'vault'],
      [/\b(prison|cellblock|cell vent|inmate|bunk|dummy head|alcatraz|jail)\b/i, 'prison'],
      [/\b(courtroom|judge|trial|jury|verdict|gavel)\b/i, 'courtroom'],
      [/\b(precinct|police station|headquarters|detective desk|evidence board|case board|composite sketch|fbi)\b/i, 'precinct'],
      [/\b(back alley|dark alley|freight yard|dumpster)\b/i, 'alley'],
      [/\b(diner|cafe|restaurant|waitress)\b/i, 'diner'],
      [/\b(school|locker|classroom|teacher)\b/i, 'school'],
      [/\b(bedroom|my room|living room|desk drawer|apartment)\b/i, 'room'],
      [/\b(city street|downtown|highway|crosswalk|sirens|roof|rooftop)\b/i, 'city'],
      [/\b(neighborhood|suburb|mailbox|porch|front yard|driveway)\b/i, 'suburb'],
      [/\b(park|bench|lawn|playground)\b/i, 'park'],
    ];
    for (const [re, pMatch, gMatch] of SCENE_MATCHERS) {
      if (re.test(line)) {
        shotPlace = pMatch;
        if (gMatch) shotGround = gMatch;
        break;
      }
    }
    separateActors(shotCast, camA, shotPlace || env.place);

    const defaultSide = ['close', 'medium', 'low', 'dolly', 'top'].includes(camType)
      ? sidePool[(i + Math.abs(seed)) % sidePool.length]
      : undefined;

    const cam = {
      type: camType,
      a: camA,
      ...(camB ? { b: camB } : {}),
      ...(camType === 'wide' && Array.isArray(rawCam.at) ? { at: vec3(rawCam.at, [0.8, 4.2, 9.6]) } : {}),
      ...(camType === 'wide' && Array.isArray(rawCam.target) ? { target: vec3(rawCam.target, [0, 2.0, -2.0]) } : {}),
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

    const effectivePlace = shotPlace || env.place;
    for (const cSpec of Object.values(shotCast)) {
      if (cSpec.anim === 'sit' && ['room', 'plane', 'precinct', 'vault', 'museum', 'courtroom'].includes(effectivePlace)) {
        cSpec.anim = 'point';
      }
    }
    const shotProps = {};
    const INDOOR_PLACES = new Set(['museum', 'plane', 'precinct', 'vault', 'courtroom', 'room', 'cabin', 'prison', 'school', 'diner']);
    const OUTDOOR_ONLY_PROPS = new Set(['police_car', 'car', 'van', 'rocket', 'balloon', 'uniform']);
    const propXLim = effectivePlace === 'plane' ? 0.35 : 1.55;
    const defaultPropAt = effectivePlace === 'plane' ? [0.22, 0, 0.8] : [1.05, 0, 0.8];
    const actorPts = Object.values(shotCast).map((c) => c.at || [0, 0]);
    const normalizePropKey = (k) => {
      const cleaned = String(k || '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '');
      const stripped = cleaned.replace(/_(?:prop|model|item|object)$/i, '');
      return BUILTIN_PROPS.includes(stripped) ? stripped : cleaned;
    };
    const requestedSingle = typeof s.prop === 'string' ? normalizePropKey(s.prop) : '';
    const rawPropsObj = {};
    for (const [k, v] of Object.entries((s.props && typeof s.props === 'object') ? s.props : {})) {
      const nk = normalizePropKey(k);
      if (nk && (!rawPropsObj[nk] || BUILTIN_PROPS.includes(nk))) rawPropsObj[nk] = v;
    }
    if (requestedSingle && validProp(requestedSingle) && !rawPropsObj[requestedSingle]) {
      rawPropsObj[requestedSingle] = { at: defaultPropAt.slice(), hold: true, show: true };
    }
    for (const [pName, pSpec] of Object.entries(rawPropsObj)) {
      const cleanProp = normalizePropKey(pName);
      if (!validProp(cleanProp) || !pSpec || typeof pSpec !== 'object') continue;
      if (INDOOR_PLACES.has(effectivePlace) && OUTDOOR_ONLY_PROPS.has(cleanProp)) continue;
      let at = vec3(pSpec.at, defaultPropAt);
      at[0] = clamp(at[0], -propXLim, propXLim);
      // Prevent props from spawning directly inside a standing character while keeping them inside narrow 9:16 frame.
      for (const [ax, az] of actorPts) {
        if (Math.hypot(at[0] - ax, at[2] - az) < 1.1 && at[1] < 2.2) {
          const offset = effectivePlace === 'plane' ? 0.32 : 1.05;
          at = [clamp(ax + (at[0] >= ax ? offset : -offset), -propXLim, propXLim), at[1], clamp(az - 0.75, -3.5, 2.5)];
        }
      }
      shotProps[cleanProp] = {
        at,
        ...(pSpec.from ? { from: vec3(pSpec.from, at) } : {}),
        ...(pSpec.scale !== undefined ? { scale: clamp(pSpec.scale, 0.25, 4) } : {}),
        ...(pSpec.scaleFrom !== undefined ? { scaleFrom: clamp(pSpec.scaleFrom, 0.25, 4) } : {}),
        ...(pSpec.hold ? { hold: true } : {}),
        ...(pSpec.fall ? { fall: true } : {}),
        ...(pSpec.spin ? { spin: clamp(pSpec.spin, -3, 3) } : {}),
        show: pSpec.show !== false,
      };
    }

    const SPOKEN_PROPS = [
      [/\b(flashlight|torch)\b/i, 'flashlight', true],
      [/\b(walkie|radio)\b/i, 'walkie_talkie', true],
      [/\b(phone|called|dialed)\b/i, 'phone', true],
      [/\b(badge|fake id)\b/i, 'badge', true],
      [/\b(watch|wristwatch)\b/i, 'watch', true],
      [/\b(spoon|carved)\b/i, 'spoon', true],
      [/\b(note|cipher|letter|poem|scrap)\b/i, 'note', true],
      [/\b(boarding pass|flight ticket|ticket)\b/i, 'ticket', true],
      [/\b(parachutes?|chute)\b/i, 'parachute', true],
      [/\b(key|unlocked|keyhole)\b/i, 'key', true],
      [/\b(magnifying|examined)\b/i, 'magnifying_glass', true],
      [/\b(painting|paintings|canvas|frame)\b/i, 'painting', false],
      [/\b(money|cash|ransom|dollar|million|bills)\b/i, 'money_stack', false],
      [/\b(diamond|gem|jewel)\b/i, 'diamond', true],
      [/\b(briefcase|bag)\b/i, 'briefcase', true],
      [/\b(handcuff|cuffed|arrested)\b/i, 'handcuffs', true],
      [/\b(cctv|camera|surveillance|recorded)\b/i, 'cctv', false],
      [/\b(caution tape|red tape|cordoned|perimeter)\b/i, 'caution_tape', false],
      [/\b(spotlight|beam)\b/i, 'spotlight', false],
      [/\b(thick rope|with rope|\brope\b)\b/i, 'rope', false],
      [/\b(clock|midnight)\b/i, 'clock', false],
      [/\b(stopwatch|timer|countdown)\b/i, 'stopwatch', true],
      [/\b(police arrived|sirens|patrol)\b/i, 'police_car', false],
      [/\b(sandwich|lunch)\b/i, 'sandwich', true],
      [/\b(crown)\b/i, 'crown', true],
      [/\b(trophy)\b/i, 'trophy', true],
      [/\b(getaway car|parked car|sedan)\b/i, 'car', false],
    ];
    for (const [re, pName, hold] of SPOKEN_PROPS) {
      // One hero prop per beat (cinematic-film rule): stop once a prop is already assigned to this shot.
      if (Object.keys(shotProps).length >= 1) break;
      if (!shotProps[pName] && re.test(line)) {
        if (INDOOR_PLACES.has(effectivePlace) && OUTDOOR_ONLY_PROPS.has(pName)) continue;
        if (isAbstractOpeningMention(i, line, pName)) continue;
        const altAt = defaultPropAt.slice();
        const shouldHold = pName === 'money_stack'
          ? /\b(grab|grabbed|demanded|took|handed|held|carried|carry|packed)\b/i.test(line)
          : hold;
        shotProps[pName] = { at: altAt, scale: 1, show: true, ...(shouldHold ? { hold: true } : {}) };
      }
    }

    const shotEnv = (s.env && typeof s.env === 'object') || shotPlace || shotGround
      ? {
          ...(shotGround ? { groundMode: shotGround } : {}),
          ...(VALID_LIGHTING.includes(s.env?.lighting) ? { lighting: s.env.lighting } : {}),
          ...(shotPlace ? { place: shotPlace } : {}),
        }
      : undefined;
    const rawBs = s.buildingScale ?? s.env?.buildingScale;
    const buildingScale = Number.isFinite(Number(rawBs))
      ? clamp(rawBs, 0.1, 2.5)
      : (/\b(buildings?|houses?|towers?|town)\b.*\b(shrink|shrank|tiny|collapse)\b/i.test(line) ? 0.28 : undefined);

    const rawCard = s.evidenceCard && typeof s.evidenceCard === 'object' ? s.evidenceCard : null;
    const evidenceCard = rawCard && String(rawCard.body || '').trim()
      ? { title: String(rawCard.title || 'CASE FACT').slice(0, 32), body: String(rawCard.body || line).slice(0, 120) }
      : (!Object.keys(shotProps).length && /\b(clue|fact|record|serial|report|dna|log|number|year|million|dollars)\b/i.test(line)
          ? { title: 'EVIDENCE LOG', body: line }
          : undefined);

    shots.push({
      line,
      cam,
      cast: shotCast,
      ...(buildingScale !== undefined ? { buildingScale } : {}),
      ...(Object.keys(shotProps).length ? { props: shotProps } : {}),
      ...(evidenceCard ? { evidenceCard } : {}),
      ...(shotEnv && Object.keys(shotEnv).length ? { env: shotEnv } : {}),
    });
  }

  if (shots.length < 8) throw new Error('Too few valid shots after repair');

  const humanizedLines = humanizeLinesSequence(shots.map((sh) => sh.line));
  humanizedLines.forEach((ln, idx) => { shots[idx].line = ln; });

  const title = String(raw.title || `Real Case File ${seed}`).trim().slice(0, 60);
  const mood = VALID_MOODS.includes(raw.mood) ? raw.mood : (VALID_MOODS.includes(raw.env?.mood) ? raw.env.mood : 'suspense');
  return {
    title,
    family: 'ai',
    mood,
    env,
    models,
    ...(structures.length ? { structures } : {}),
    seed,
    fps: 30,
    voice: {
      name: VOICES[Math.abs(seed) % VOICES.length],
      rate: '+16%',
      pitch: '+6Hz',
      lead: 0.06,
      tail: 0.08,
    },
    size: { final: [720, 1280], preview: [540, 960], output: [1080, 1920] },
    quality: { dof: false, shadows: true, msaa: false },
    cast,
    start,
    shots,
  };
}

function buildDirectorPrompt(seed, { caseInfo, avoidTitles = [], povGender = 'male' }) {
  const avoid = avoidTitles.length ? `Do NOT repeat these recent titles: ${avoidTitles.slice(-6).join('; ')}.` : '';
  const worldPlace = VALID_PLACES.includes(caseInfo?.world) ? caseInfo.world : 'precinct';
  const heroHairHint = povGender === 'female' ? 'bun|bob' : 'short|curly';

  return `Direct a TIGHT 45-60 second realistic 3D true-crime YouTube Short recreating a REAL-WORLD CRIMINAL CASE / MYSTERY INVESTIGATION in 1st-Person POV!

VERIFIED REAL CASE BRIEF:
- Case: ${caseInfo?.title || 'Unsolved Mystery Case'} (${caseInfo?.year || 'Real Case'})
- Recommended Narrator POV ("hero"): ${caseInfo?.pov || 'firsthand witness or detective'} | Narrator Gender: ${povGender}
- Primary World Setting: "${worldPlace}" | Music Mood: "${caseInfo?.mood || 'suspense'}"
- Verified Facts: ${caseInfo?.facts || ''}
${avoid}

YOUTUBE SAFETY (STRICT): No graphic gore, blood, or gloating as a killer. Tell it strictly from a gripping survivor, witness, security guard, or detective investigation POV!

Return ONLY compact JSON (no markdown, omit default 0/1/false fields) with this structure:
{
  "title": "3-6 word catchy real-case title",
  "mood": "suspense|sneaky",
  "env": { "place": "${VALID_PLACES.join('|')}", "palette": "sunny|pastel|neon|autumn|arctic|retro", "theme": "plaza|market|festival|dusk|tower|shacks", "lighting": "morning|noon|afternoon", "groundMode": "paving|water|void|gold|lava", "signText": "2-3 WORD SIGN" },
  "cast": {
    "hero": { "skin": "#hex", "shirt": "#hex", "jacket": "#hex", "topKind": "suit|tee|vest|hoodie", "pants": "#hex", "hair": "#hex", "hairStyle": "${heroHairHint}", "face": "shock|grin|smirk|smile" },
    "keeper": { "skin": "#hex", "shirt": "#hex", "topKind": "suit|hoodie|stripes|vest|tee", "pants": "#hex", "hair": "#hex", "hairStyle": "short|bun|bob|tophat|cap|beanie|curly", "face": "smug|angry|smile|grin|shock|flat|sweat|scared|smirk|deadpan", "height": 1.05, "accessory": "monocle|glasses|backpack" },
    "crowd1": { "skin": "#hex", "shirt": "#hex", "topKind": "hoodie|stripes|vest|tee", "pants": "#hex", "hair": "#hex", "hairStyle": "bun|bob|short|spiky|curly", "face": "shock|smile", "height": 1.0 },
    "crowd2": { "skin": "#hex", "shirt": "#hex", "topKind": "vest|hoodie|tee", "pants": "#hex", "hair": "#hex", "hairStyle": "short|bob|bun|beanie", "face": "smile", "height": 0.95 }
  },
  "models": [],
  "shots": [
    {
      "line": "Spoken line (7-11 words) in natural 1st-person POV.",
      "framing": "wide|medium|close|insert|over",
      "subject": "hero|detective|guard|thief|witness",
      "prop": "exact whitelist prop name or empty string",
      "evidenceCard": { "title": "optional 2-3 word label if no prop fits", "body": "concise fact note" },
      "place": "${VALID_PLACES.join('|')}",
      "buildingScale": 1.0,
      "cam": { "type": "wide|medium|close|low|top|orbit|two|pan|whip|dolly|crashzoom|pullback", "a": "hero|detective|...", "b": "optional second char", "side": -30, "roll": 0 },
      "env": { "lighting": "optional change" },
      "cast": {
        "hero": { "at": [x,z], "from": [optional walk start x,z], "anim": "run|walk|sneak|point|shrug|cheer|cower|wave|laugh|cry|climb|sit|collapse|clap", "face": "shock" },
        "crowd1": { "at": [-2.0, 0.5], "anim": "cower", "face": "shock" }
      },
      "props": {
        "evidence_file": { "at": [x,y,z], "hold": true }
      }
    }
  ]
}

Story, Audio Hook & Cinematography Rules (STRICT):
1. PLAIN, CONVERSATIONAL 1ST-PERSON POV + CATCHY HOOK (REQUIRED 14-17 shots, ~45-62s total):
   - Talk like a curious teenager telling a wild real story to a friend — short, blunt, everyday words (7-11 words per line), contractions ("didn't", "wasn't", "couldn't"). Focus ONLY on real actions, clues, and what actually happened!
   - STRICT FACTUAL ACCURACY: ONLY state facts present in the Verified Facts brief above. NEVER invent extra discoveries, hikers, found parachutes, or wrong timing that contradict the brief.
   - STRICTLY BAN cheesy novel/poetic filler: NEVER write "heart pounding", "shadows swallowing", "whispered", "glimmer", "roiling", "trembling", "chilling silence", "eyes haunting", "lingers", "weight of my sins", "stale and cold", "faded newspaper", or dramatic metaphors.
   - NEVER use internal placeholders like "Crowd1", "Crowd2", or "custom_clue" out loud, and NEVER read upload dates (like "July 2016"), mashed captions (like "Coopermap"), or hyphenated archive tags (like "B-FBI") out loud — call them "the map", "the FBI sketch", "the ticket", etc.
   - ${HUMANIZER_PROMPT_RULES}
   - ${RETENTION_PROMPT_RULES}
   - Shots 1-4 MUST nail the catchy Whisper-Rule Suspense Hook:
     * Shot 1: Start directly with the real year/place + shocking crime hook (e.g. "In 1990, fake cops walked straight into our locked Boston museum." — begin with "In ..." or "On ..."!) and show immediate action (run/sneak/point, never idle).
     * Shot 2: "Everybody missed the warning signs except me at first..." (curiosity blindspot!).
     * Shot 3: The weird real clue (e.g. "The alarm tapes didn't match the guard log at all.").
     * Shot 4: Personal stakes pulling viewers to the end (e.g. "And before I could lock the door, I was the only witness left.").
   - Shots 5-9 (Crime Scene Setup): Travel cleanly across 2-4 fitting worlds (vault, precinct, museum, prison, cabin, courtroom, diner, alley, city, suburb, school, room) using crime props!
   - Shots 10-14 (Investigation / Action): Show the real scheme and concrete detective clues plainly — no fluff.
   - Shots 15-20 (Real Clue, Twist & Outcome): State the exact real historical clue or ending plainly and punchily!
2. Shot List, Camera Variety & Prop Whitelist: Include explicit "framing" (wide|medium|close|insert|over|whip), "subject", and "prop" per shot — NEVER place two "medium" shots of the same character back-to-back! Use "over" (with cam.b listener), "whip" transitions, and "insert" close-ups on held props, and keep scenes inside realistic modern indoor worlds (plane, precinct, room, diner, courtroom, museum, vault) rather than cartoon outdoor houses. Choose "prop" STRICTLY from builtin props [${BUILTIN_PROPS.join(', ')}] or your invented model names; if no prop fits cleanly, omit "prop" and set a short "evidenceCard" instead. Vary "side" angles (-35 to +35) and keep actors >=1.8m apart inside [-3.4, 3.4].
3. Sculta 3D Custom Models & Role Looks: Leave "models": [] whenever built-in PBR props [${BUILTIN_PROPS.join(', ')}] already fit! ONLY invent a custom model inside "models" if NO built-in prop covers it — NEVER duplicate a built-in (no note_prop, parachute_prop, money_prop) and NEVER use red cone placeholders or single-primitive shapes! Give every role ("detective", "guard", "thief", "witness", "crowd1") vivid non-skin outfit/hair colors (e.g. navy #1e3a8a, white #f8fafc, crimson #b91c1c, teal #0f766e, espresso hair #2a1d17, chestnut #7c2d12) and warm skin hexes. If inventing a custom Sculta-Pipe "scultaScript", build AT LEAST 3 solid connected 3D parts (thickness >= 0.06; Z-up, newline separated, unique mat("name",...) per part using ONLY valid keys: color, metallic, roughness, alpha, emissive, emissive_strength, transmission, ior — NEVER transparent=, spacing=, segments=, or pivot(); primitives: box, cyl, sphere, torus, gear, extrude2d, revolve, arc_tube, tube, thread, text3d [A-Z 0-9 space -._: only]; ops: bevel, shell, cut, add, move, rot, pattern_radial, pattern_linear, mat).`;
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
      { role: 'system', content: 'You output compact strict JSON only for a realistic 3D true-crime Shorts director.' },
      { role: 'user', content: prompt },
    ],
    temperature,
    max_tokens: 4096,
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
  for (const model of candidates.slice(startIdx, startIdx + 6)) {
    try {
      return await callOpenAICompat('https://api.groq.com/openai/v1/chat/completions', key, model, prompt, true, temperature);
    } catch (err) {
      lastErr = err;
      if (!/404|model_not_found|400|429|rate_limit|503|overloaded/i.test(err.message)) throw err;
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

function buildOfflineCrimeStory(caseInfo, seed) {
  const world = VALID_PLACES.includes(caseInfo?.world) ? caseInfo.world : 'precinct';
  const raw = {
    title: caseInfo?.title || '1971 Baker Street Radio Heist',
    mood: caseInfo?.mood || 'suspense',
    env: { theme: 'dusk', lighting: 'night', groundMode: 'paving', place: world, palette: 'neon', signText: 'CASE FILE' },
    cast: {
      keeper: { skin: '#e0a97c', shirt: '#1e293b', topKind: 'suit', pants: '#0f172a', hair: '#1f1a17', hairStyle: 'beanie', face: 'smug', height: 1.08, accessory: 'glasses' },
      crowd1: { skin: '#b98159', shirt: '#2563eb', topKind: 'vest', pants: '#1e293b', hair: '#2a1d17', hairStyle: 'cap', face: 'shock', height: 1.0 },
    },
    shots: [
      { line: `In ${caseInfo?.year || 1971}, a real crime broke every rule in town.`, place: world, cam: { type: 'wide', a: 'hero' }, cast: { hero: { at: [0.8, 1.5], anim: 'run', face: 'shock' }, keeper: { at: [-1.4, -0.8], anim: 'sneak', face: 'smug' } }, props: { flashlight: { at: [0, 0, 0] } } },
      { line: 'Everybody thought nothing happened until the lights flickered.', place: world, cam: { type: 'close', a: 'hero', side: -22 }, cast: { hero: { at: [0.8, 1.5], anim: 'point', face: 'shock' } } },
      { line: 'The clue I spotted didn’t match the logbook at all.', place: 'precinct', cam: { type: 'medium', a: 'hero', side: 24 }, cast: { hero: { at: [0, 1], anim: 'point', face: 'sweat' } }, props: { evidence_file: { at: [0, 0, 0] } } },
      { line: 'And somehow I became the only witness left inside.', place: world, cam: { type: 'low', a: 'hero', roll: 6 }, cast: { hero: { at: [0, 1], anim: 'cower', face: 'scared' } }, props: { cctv: { at: [-2.2, 0.5, -2.5] } } },
      { line: 'Through the dark hallway, a masked suspect tested the lock.', place: world, cam: { type: 'two', a: 'hero', b: 'keeper' }, cast: { keeper: { at: [-1.5, 0], anim: 'sneak', face: 'smug' }, hero: { at: [1.5, 0.5], anim: 'cower', face: 'shock' } }, props: { key: { at: [0, 0, 0] } } },
      { line: 'He grabbed the loot while the security tape stopped.', place: 'vault', cam: { type: 'orbit', a: 'keeper' }, cast: { keeper: { at: [-1, 0], anim: 'run', face: 'grin' }, crowd1: { at: [1.6, 1], anim: 'cower', face: 'shock' } }, props: { vault_door: { at: [0, 0, -3.2] }, briefcase: { at: [0, 0, 0] } } },
      { line: 'When police arrived with sirens flashing, the room looked empty.', place: 'city', cam: { type: 'pan', a: 'crowd1' }, cast: { crowd1: { at: [-1.4, 1], anim: 'point', face: 'shock' }, hero: { at: [1.4, 1.2], anim: 'shrug', face: 'sweat' } }, props: { police_car: { at: [0, 0, -2.5] }, caution_tape: { at: [0, 0, 0.6] } } },
      { line: 'Only one clue remained, and the case file is still open.', place: 'precinct', cam: { type: 'pullback', a: 'hero' }, cast: { hero: { at: [0, 1], anim: 'point', face: 'flat' } }, props: { magnifying_glass: { at: [0, 0, 0] } } },
    ],
  };
  const built = validateAndRepairStory(raw, seed);
  built.trend = caseInfo?.title || built.title;
  return built;
}

async function runHumanizerEditorPass(parsed, { caseInfo, povGender, provider }) {
  if (!parsed || !Array.isArray(parsed.shots) || !parsed.shots.length) return parsed;
  const draftLines = parsed.shots.map((s) => String(s?.line || '').trim());
  const edPrompt = buildHumanizerEditorPrompt(draftLines, {
    caseFacts: caseInfo?.facts || '',
    pov: caseInfo?.pov || '',
    povGender,
  });
  let raw = '';
  try {
    if (provider === 'gemini' && process.env.GEMINI_API_KEY) {
      raw = await callGemini(process.env.GEMINI_API_KEY, edPrompt);
    } else if (process.env.GROQ_API_KEY) {
      raw = await callGroq(process.env.GROQ_API_KEY, edPrompt, 0.45, 0);
    } else if (provider === 'pollinations') {
      raw = await callOpenAICompat('https://text.pollinations.ai/openai', null, 'openai', edPrompt, true, 0.45);
    }
    if (!raw) return parsed;
    const edJson = extractJson(raw);
    if (Array.isArray(edJson?.lines) && edJson.lines.length === parsed.shots.length) {
      parsed.shots.forEach((sh, i) => {
        const clean = String(edJson.lines[i] || '').trim();
        if (clean.length >= 8 && clean.split(/\s+/).length <= 16) sh.line = clean;
      });
      console.log(`  [humanizer] polished ${parsed.shots.length} lines via ${provider === 'gemini' ? 'gemini' : 'groq'}`);
    }
  } catch (err) {
    console.warn(`  [humanizer] editor pass skipped (${err.message}); using deterministic rules`);
  }
  return parsed;
}

export async function generateStoryAsync({ seed = 7, topic = '', mode = 'auto', stateFile } = {}) {
  if (mode === 'builtin') return generateStory(seed);

  const recent = loadRecentHistory(stateFile);
  const avoidTitles = recent.map((r) => r.title).filter(Boolean);
  const caseInfo = await pickRealCase(seed, { topic, stateFile, allowNetwork: true });
  const povGender = resolvePovGender({ caseInfo });
  const candidatePhotos = await fetchCasePhotos(caseInfo, { maxPhotos: 16, allowNetwork: true });
  const prompt = buildDirectorPrompt(seed, { caseInfo, avoidTitles, povGender });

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
      await runHumanizerEditorPass(parsed, { caseInfo, povGender, provider });
      const story = validateAndRepairStory(parsed, seed);
      if (!VALID_MOODS.includes(parsed.mood)) story.mood = caseInfo.mood || 'suspense';
      story.aiProvider = provider;
      story.trend = caseInfo.title;
      story.povGender = povGender;
      story.caseInfo = {
        title: caseInfo.title,
        year: caseInfo.year,
        pov: caseInfo.pov,
        ...(caseInfo.wikiTitle ? { wikiTitle: caseInfo.wikiTitle } : {}),
      };
      if (candidatePhotos.length) story.candidatePhotos = candidatePhotos;
      saveStoryHistory(stateFile, { title: story.title, trend: story.trend, via: provider, seed });
      return story;
    } catch (err) {
      console.warn(`  ! AI director (${provider}) skipped: ${err.message}`);
    }
  }

  const fallback = buildOfflineCrimeStory(caseInfo, seed);
  fallback.povGender = povGender;
  if (candidatePhotos.length) fallback.candidatePhotos = candidatePhotos;
  saveStoryHistory(stateFile, { title: fallback.title, trend: fallback.trend, via: 'real-case-fallback', seed });
  return fallback;
}
