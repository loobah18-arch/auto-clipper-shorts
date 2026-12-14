import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const RELEASE_BASE = 'https://github.com/ch-bas/rocketbox-threejs/releases/download/v0.1.3';
const MID_ZIP_URL = `${RELEASE_BASE}/rocketbox-threejs-mid.zip`;
const ANIMS_ZIP_URL = `${RELEASE_BASE}/rocketbox-threejs-animations.zip`;

export const ROCKETBOX_ROSTER = {
  pilot: ['Pilot_Male_01', 'Pilot_Male_02', 'Pilot_Female_01', 'Pilot_Female_02'],
  attendant: ['Business_Female_02', 'Business_Female_04', 'Female_Adult_09'],
  stewardess: ['Business_Female_02', 'Business_Female_04', 'Female_Adult_09'],
  detective: ['Business_Male_01', 'Business_Male_04', 'Police_Male_01', 'Business_Female_01'],
  keeper: ['Business_Male_02', 'Business_Female_01', 'Business_Male_05', 'Female_Adult_04'],
  guard: ['Security_Male_01', 'Police_Male_01', 'Security_Female_01', 'Police_Female_01'],
  police: ['Police_Male_01', 'Police_Female_01', 'Police_Male_02', 'Police_Male_03'],
  thief: ['Male_Adult_08', 'Business_Male_03', 'Male_Adult_12', 'Male_Adult_05'],
  hijacker: ['Business_Male_03', 'Male_Adult_08', 'Male_Adult_12'],
  witness: ['Female_Adult_01', 'Female_Adult_04', 'Business_Female_03', 'Female_Adult_06'],
  hero: ['Female_Adult_01', 'Business_Male_01', 'Female_Adult_04', 'Male_Adult_01', 'Business_Female_01'],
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
export function pickRocketboxIdForRole(roleName, def = {}, seed = 7, usedIds = new Set(), storyHint = '') {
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
  if (key === 'hero' && /pilot/.test(hint)) pool = ROCKETBOX_ROSTER.pilot;
  else if (key === 'hero' && /attendant|steward/.test(hint)) pool = ROCKETBOX_ROSTER.attendant;
  else if (key === 'hero' && /detective|fbi|officer/.test(hint)) pool = ROCKETBOX_ROSTER.detective;

  const isFemStyle = def?.hairStyle === 'bun' || def?.hairStyle === 'bob';
  const filtered = isFemStyle ? pool.filter((id) => id.includes('Female')) : pool;
  const list = filtered.length ? filtered : pool;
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
  const povHint = `${story.title || ''} ${story.caseInfo?.pov || ''}`;
  const out = {};
  for (const [name, def] of Object.entries(story.cast || {})) {
    const id = pickRocketboxIdForRole(name, def, seed, used, name === 'hero' ? povHint : '');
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
