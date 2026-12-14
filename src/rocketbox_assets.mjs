import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const RELEASE_BASE = 'https://github.com/ch-bas/rocketbox-threejs/releases/download/v0.1.3';
const MID_ZIP_URL = `${RELEASE_BASE}/rocketbox-threejs-mid.zip`;
const ANIMS_ZIP_URL = `${RELEASE_BASE}/rocketbox-threejs-animations.zip`;

const EXPLICIT_FEMALE_RE = /\b(female|woman|girl|lady|she|her|stewardess|waitress|actress|nurse|mother|mom|sister|daughter|wife|queen|princess|hostess|widow)\b/i;
const EXPLICIT_MALE_RE = /\b(male|man|boy|guy|he|him|his|father|dad|brother|son|husband|king|prince|waiter|steward|policeman)\b/i;
const ROLE_FEMALE_RE = /\b(flight\s+attendant)\b/i;
const ROLE_MALE_RE = /\b(inmate|security\s+guard|guard|detective|editor|engineer|buyer|inspector|hobbyist|listener|pilot|captain|warden|handyman)\b/i;

/**
 * Determines narrator POV gender strictly from the story's POV brief (explicit gender words win first).
 */
export function resolvePovGender(story = {}) {
  const explicit = String(story.povGender || '').toLowerCase();
  if (explicit === 'female' || explicit === 'male') return explicit;
  const povText = `${story.caseInfo?.pov || ''} ${story.pov || ''}`.trim();
  if (EXPLICIT_FEMALE_RE.test(povText) && !/\bmale\b/i.test(povText)) return 'female';
  if (EXPLICIT_MALE_RE.test(povText)) return 'male';
  if (ROLE_FEMALE_RE.test(povText)) return 'female';
  if (ROLE_MALE_RE.test(povText)) return 'male';
  const heroStyle = String(story.cast?.hero?.hairStyle || '').toLowerCase();
  if (heroStyle === 'bun' || heroStyle === 'bob') return 'female';
  const titleHint = String(story.title || '');
  if (EXPLICIT_FEMALE_RE.test(titleHint)) return 'female';
  if (EXPLICIT_MALE_RE.test(titleHint)) return 'male';
  return 'male';
}

export const ROCKETBOX_ROSTER = {
  pilot: ['Pilot_Male_01', 'Pilot_Male_02', 'Pilot_Female_01', 'Pilot_Female_02'],
  attendant: ['Business_Female_02', 'Business_Female_04', 'Female_Adult_09'],
  stewardess: ['Business_Female_02', 'Business_Female_04', 'Female_Adult_09'],
  detective: ['Business_Male_01', 'Business_Male_04', 'Police_Male_01', 'Business_Female_01'],
  keeper: ['Business_Male_02', 'Business_Male_05', 'Business_Male_03', 'Business_Female_01', 'Female_Adult_04'],
  guard: ['Security_Male_01', 'Police_Male_01', 'Security_Female_01', 'Police_Female_01'],
  police: ['Police_Male_01', 'Police_Female_01', 'Police_Male_02', 'Police_Male_03'],
  thief: ['Male_Adult_08', 'Business_Male_03', 'Male_Adult_12', 'Male_Adult_05'],
  hijacker: ['Business_Male_03', 'Male_Adult_08', 'Male_Adult_12'],
  witness: ['Female_Adult_01', 'Female_Adult_04', 'Business_Female_03', 'Female_Adult_06'],
  hero: ['Female_Adult_01', 'Business_Male_01', 'Female_Adult_04', 'Male_Adult_01', 'Business_Female_01', 'Business_Male_04'],
  hero_female: ['Business_Female_02', 'Business_Female_01', 'Female_Adult_01', 'Female_Adult_04', 'Business_Female_04'],
  hero_male: ['Business_Male_01', 'Business_Male_04', 'Male_Adult_01', 'Police_Male_01', 'Security_Male_01'],
  crowd1: ['Business_Female_02', 'Male_Adult_03', 'Female_Adult_09', 'Business_Male_02'],
  crowd2: ['Male_Adult_06', 'Female_Adult_06', 'Business_Female_04', 'Male_Adult_10'],
};

function hashStr(str) {
  let h = 2166136261;
  for (const ch of String(str || '')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Picks a distinct, fitting MIT Rocketbox avatar ID for a role name + cast hints.
 */
export function pickRocketboxIdForRole(roleName, def = {}, seed = 7, usedIds = new Set(), storyHint = '', forcedGender = '') {
  const key = String(roleName || '').toLowerCase();
  const hint = `${key} ${storyHint} ${def?.role || ''}`.toLowerCase();
  let pool = ROCKETBOX_ROSTER[key];
  if (!pool) {
    if (/pilot|captain|cockpit/.test(hint)) pool = ROCKETBOX_ROSTER.pilot;
    else if (/steward|attendant|crew/.test(hint)) pool = ROCKETBOX_ROSTER.attendant;
    else if (/police|cop|sheriff|agent|fbi|detective/.test(hint)) pool = ROCKETBOX_ROSTER.detective;
    else if (/guard|security|warden/.test(hint)) pool = ROCKETBOX_ROSTER.guard;
    else if (/thief|robber|hijack|suspect|burglar/.test(hint)) pool = ROCKETBOX_ROSTER.thief;
    else if (/witness|passenger|victim|survivor/.test(hint)) pool = ROCKETBOX_ROSTER.witness;
    else pool = ROCKETBOX_ROSTER.crowd1;
  }
  if (key === 'hero') {
    if (/pilot/.test(hint)) pool = ROCKETBOX_ROSTER.pilot;
    else if (/attendant|steward/.test(hint)) pool = ROCKETBOX_ROSTER.attendant;
    else if (/guard|security|warden|ranger/.test(hint)) pool = ROCKETBOX_ROSTER.guard;
    else if (/detective|fbi|officer|sheriff|police/.test(hint)) pool = ROCKETBOX_ROSTER.detective;
    else if (forcedGender === 'female') pool = ROCKETBOX_ROSTER.hero_female;
    else if (forcedGender === 'male') pool = ROCKETBOX_ROSTER.hero_male;
  }

  let list = pool;
  if (forcedGender === 'female' || forcedGender === 'male') {
    const match = pool.filter((id) => (forcedGender === 'female' ? id.includes('Female') : !id.includes('Female')));
    if (match.length) list = match;
    else list = forcedGender === 'female' ? ROCKETBOX_ROSTER.hero_female : ROCKETBOX_ROSTER.hero_male;
  } else {
    const isFemStyle = def?.hairStyle === 'bun' || def?.hairStyle === 'bob';
    const filtered = isFemStyle ? pool.filter((id) => id.includes('Female')) : pool;
    if (filtered.length) list = filtered;
  }
  const start = (Math.abs(seed) + hashStr(key)) % list.length;
  for (let i = 0; i < list.length; i++) {
    const pick = list[(start + i) % list.length];
    if (!usedIds.has(pick)) {
      usedIds.add(pick);
      return pick;
    }
  }
  const fallback = list[start];
  usedIds.add(fallback);
  return fallback;
}

/**
 * Resolves the Rocketbox avatar map for a story without requiring network.
 */
export function resolveCastRocketboxMap(story = {}) {
  const used = new Set();
  const seed = Number(story.seed) || 7;
  const povGender = resolvePovGender(story);
  const povHint = `${story.title || ''} ${story.caseInfo?.pov || ''}`;
  const storyLinesText = (story.shots || []).map((s) => s?.line || '').join(' ');
  const keeperExplicitGender = (() => {
    const txt = `${story.title || ''} ${story.caseInfo?.title || ''} ${storyLinesText}`;
    if (/\b(female\s+suspect|she\s+stole|the\s+woman\s+(?:stole|hijacked|took)|waitress|actress|queen)\b/i.test(txt)) return 'female';
    if (/\b(a\s+man\s+(?:hijacked|boarded|stole|robbed)|the\s+man|skyjacker|hijacker|he\s+(?:demanded|grabbed|jumped|disappeared|ordered))\b/i.test(txt)) return 'male';
    return '';
  })();
  const out = {};
  for (const [name, def] of Object.entries(story.cast || {})) {
    const roleHint = name === 'hero' ? povHint : (name === 'keeper' ? storyLinesText : '');
    const forcedGender = name === 'hero' ? povGender : (name === 'keeper' ? keeperExplicitGender : '');
    const id = pickRocketboxIdForRole(
      name,
      def,
      seed,
      used,
      roleHint,
      forcedGender
    );
    out[name] = {
      id,
      file: `${id}.mid.glb`,
      gender: id.includes('Female') ? 'female' : 'male',
    };
  }
  return out;
}

async function downloadAndUnzip(url, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const tmpZip = path.join(os.tmpdir(), `rb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.zip`);
  try {
    await execFileAsync('curl', ['-fsSL', '--retry', '3', '-o', tmpZip, url], { timeout: 180000 });
    await execFileAsync('python3', ['-m', 'zipfile', '-e', tmpZip, destDir], { timeout: 180000 });
  } finally {
    fs.rmSync(tmpZip, { force: true });
  }
}

/**
 * Ensures cached MIT Rocketbox avatars + shared animations exist on disk and copies
 * only the cast avatars used by this episode into `<workDir>/rocketbox`.
 */
export async function ensureRocketboxAssets({ story, root, workDir, allowDownload = true }) {
  const cacheDir = process.env.ROCKETBOX_CACHE_DIR
    ? path.resolve(process.env.ROCKETBOX_CACHE_DIR)
    : path.join(root, 'assets', 'rocketbox');

  const femaleAnim = path.join(cacheDir, 'rocketbox-anims-female.glb');
  const maleAnim = path.join(cacheDir, 'rocketbox-anims-male.glb');
  const sampleAv = path.join(cacheDir, 'Female_Adult_01.mid.glb');

  if (allowDownload) {
    if (!fs.existsSync(femaleAnim) || !fs.existsSync(maleAnim)) {
      await downloadAndUnzip(ANIMS_ZIP_URL, cacheDir);
    }
    if (!fs.existsSync(sampleAv)) {
      await downloadAndUnzip(MID_ZIP_URL, cacheDir);
    }
  }

  if (!fs.existsSync(femaleAnim) || !fs.existsSync(maleAnim)) {
    return null;
  }

  const castMap = resolveCastRocketboxMap(story);
  const outDir = path.join(workDir, 'rocketbox');
  fs.mkdirSync(outDir, { recursive: true });
  fs.copyFileSync(femaleAnim, path.join(outDir, 'rocketbox-anims-female.glb'));
  fs.copyFileSync(maleAnim, path.join(outDir, 'rocketbox-anims-male.glb'));

  const copied = {};
  for (const [role, info] of Object.entries(castMap)) {
    let src = path.join(cacheDir, info.file);
    if (!fs.existsSync(src)) {
      const fb = info.gender === 'female' ? 'Female_Adult_01.mid.glb' : 'Male_Adult_01.mid.glb';
      src = path.join(cacheDir, fb);
      if (!fs.existsSync(src)) continue;
      copied[role] = { ...info, file: fb };
    } else {
      copied[role] = info;
    }
    fs.copyFileSync(src, path.join(outDir, path.basename(src)));
  }

  if (!Object.keys(copied).length) return null;
  const relBase = '/' + path.relative(root, outDir).split(path.sep).join('/');
  return {
    baseUrl: relBase,
    avatars: copied,
    anims: {
      female: 'rocketbox-anims-female.glb',
      male: 'rocketbox-anims-male.glb',
    },
  };
}
