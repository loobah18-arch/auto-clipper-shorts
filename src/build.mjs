import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { buildTimeline } from './timeline.mjs';
import { synthesize } from './voice.mjs';
import { makeMusic } from './music.mjs';
import { renderFrames } from './render.mjs';
import { mixAudio } from './mux.mjs';
import { makeSfx } from './sfx.mjs';
import { generateStoryAsync } from './ai_story.mjs';
import { buildScultaBundleForStory } from './sculta_models.mjs';
import { fetchCasePhotos, matchPhotosToShots, downloadMatchedPhotos } from './real_photos.mjs';
import { attachDepthMapsToPhotos } from './depth_map.mjs';
import { writeDocWarmCube } from './lut.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const storyPath = args[0] && !args[0].startsWith('--') ? args[0] : 'auto';
const flag = (name, fallback = undefined) => {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const next = args[i + 1];
  return next && !next.startsWith('--') ? next : true;
};

const preview = !!flag('preview');
const still = flag('still');
const stills = flag('stills');
const limit = flag('limit') ? Number(flag('limit')) : undefined;
const outArg = flag('out');
const withMusic = !flag('no-music');
const topicArg = typeof flag('topic') === 'string' ? flag('topic') : (process.env.TOPIC || '');
const aiMode = typeof flag('ai') === 'string' ? flag('ai') : (process.env.AI_MODE || 'auto');

const prepareOnly = !!flag('prepare-only');
const shardArg = typeof flag('shard') === 'string' ? flag('shard') : '';
const stitchArg = typeof flag('stitch') === 'string' || flag('stitch') === true ? flag('stitch') : '';
const prepFlag = typeof flag('prep') === 'string' ? flag('prep') : '';

const t0 = Date.now();
const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`);

function runFfmpeg(ffArgs) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ffArgs, { stdio: 'inherit' });
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg exited ${c}`))));
  });
}

function loadPrep() {
  const pointer = path.join(ROOT, 'work', 'latest_prep.json');
  const prepPath = prepFlag
    ? path.resolve(ROOT, prepFlag)
    : (fs.existsSync(pointer) ? JSON.parse(fs.readFileSync(pointer, 'utf8')).prepFile : '');
  if (!prepPath || !fs.existsSync(prepPath)) {
    throw new Error(`Prep bundle not found: ${prepPath || '(none)'}`);
  }
  return JSON.parse(fs.readFileSync(prepPath, 'utf8'));
}

// --- Sharded render worker mode (--shard idx/total) --------------------------
if (shardArg) {
  const [idxStr, totalStr] = shardArg.split('/');
  const shardIdx = Math.max(0, Number(idxStr) || 0);
  const shardTotal = Math.max(1, Number(totalStr) || 1);
  const prep = loadPrep();
  const { story, timeline, work } = prep;
  const totalFrames = timeline.frames;
  const perShard = Math.ceil(totalFrames / shardTotal);
  const startFrame = shardIdx * perShard;
  const frameCount = Math.max(0, Math.min(perShard, totalFrames - startFrame));
  const shardOut = path.join(work, `shard-${String(shardIdx).padStart(2, '0')}.mp4`);

  if (frameCount <= 0) {
    log(`shard ${shardIdx}/${shardTotal}: 0 frames (beyond end); skipping`);
    process.exit(0);
  }
  log(`shard ${shardIdx}/${shardTotal}: rendering frames ${startFrame}..${startFrame + frameCount - 1} (${frameCount}/${totalFrames})`);
  await renderFrames({
    story,
    timeline,
    outFile: shardOut,
    root: ROOT,
    startFrame,
    frameCount,
    onProgress: (n, tot) => {
      if (n % 30 === 0 || n === tot) log(`  shard ${shardIdx}: ${n}/${tot}`);
    },
  });
  log(`shard ${shardIdx} done -> ${path.relative(ROOT, shardOut)}`);
  process.exit(0);
}

// --- Final stitch + grade + audio ducking mode (--stitch N) ------------------
if (stitchArg) {
  const shardTotal = Number(stitchArg) > 0 ? Number(stitchArg) : 12;
  const prep = loadPrep();
  const { story, timeline, voices, music, sfx, lutFile, work, slug, preview: wasPreview } = prep;
  function findFileRecursive(dir, targetName) {
    if (!fs.existsSync(dir)) return '';
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        const hit = findFileRecursive(full, targetName);
        if (hit) return hit;
      } else if (ent.isFile() && ent.name === targetName) {
        return full;
      }
    }
    return '';
  }

  const shardFiles = [];
  for (let i = 0; i < shardTotal; i++) {
    const name = `shard-${String(i).padStart(2, '0')}.mp4`;
    const found = [
      path.join(work, name),
      path.join(ROOT, 'shards', name),
      path.join(ROOT, name),
    ].find((p) => fs.existsSync(p) && fs.statSync(p).size > 0)
      || findFileRecursive(path.join(ROOT, 'shards'), name)
      || findFileRecursive(path.join(ROOT, 'work'), name);
    if (found && fs.statSync(found).size > 0) shardFiles.push(found);
  }
  if (!shardFiles.length) throw new Error('No shard MP4 files found to stitch');

  const concatFile = path.join(work, 'concat.txt');
  fs.writeFileSync(concatFile, shardFiles.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n');
  const videoOnly = path.join(work, 'silent.mp4');
  log(`concatenating ${shardFiles.length} shards with stream copy`);
  await runFfmpeg(['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', concatFile, '-c', 'copy', videoOnly]);

  const finalOut = path.resolve(ROOT, outArg || `out/${slug}${wasPreview || preview ? '-preview' : ''}.mp4`);
  fs.mkdirSync(path.dirname(finalOut), { recursive: true });
  log('grading (Lanczos/LUT/vignette/grain/unsharp) + sidechaincompress audio ducking');
  await mixAudio({
    timeline,
    voices,
    video: videoOnly,
    music: withMusic ? music : null,
    sfx,
    lutFile,
    grade: true,
    out: finalOut,
  });
  const size = (fs.statSync(finalOut).size / 1024 / 1024).toFixed(1);
  log(`done -> ${path.relative(ROOT, finalOut)} (${size} MB, ${timeline.duration.toFixed(1)}s)`);
  process.exit(0);
}

// --- Normal / Prepare build --------------------------------------------------
const story = storyPath === 'auto'
  ? await (async () => {
      const seedFlag = flag('seed');
      const seed = typeof seedFlag === 'string' ? Number(seedFlag) : Number(process.env.GITHUB_RUN_ID) || Date.now() % 1000000;
      const stateFile = path.join(ROOT, 'state', 'story_history.json');
      const invented = await generateStoryAsync({ seed, topic: topicArg, mode: aiMode, stateFile });
      const via = invented.aiProvider ? `ai:${invented.aiProvider}` : invented.family;
      console.log(`story: invented "${invented.title}" (${via}${invented.trend ? `, trend: ${invented.trend}` : ''}) from seed ${seed}`);
      return invented;
    })()
  : JSON.parse(fs.readFileSync(path.resolve(ROOT, storyPath), 'utf8'));

const slug = story.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'episode';
const work = path.join(ROOT, 'work', slug);
fs.mkdirSync(work, { recursive: true });
fs.mkdirSync(path.join(ROOT, 'out'), { recursive: true });
fs.writeFileSync(path.join(work, 'story.json'), JSON.stringify(story, null, 2));

log(`voice: ${story.shots.length} lines`);
const voices = await synthesize(story, path.join(work, 'voice'));
const silentLines = voices.map((v, i) => (v.failed ? i + 1 : null)).filter(Boolean);
if (silentLines.length && !flag('allow-silent-voice')) {
  throw new Error(`Voice synthesis failed on line(s) ${silentLines.join(', ')}; aborting before rendering a silent video`);
}

const timeline = buildTimeline(story, voices, { preview });
log(`timeline: ${timeline.duration.toFixed(2)}s, ${timeline.frames} frames @ ${timeline.fps}fps, ${timeline.width}x${timeline.height} -> output ${timeline.outputSize?.join('x')}`);
for (const s of timeline.shots) {
  console.log(`   ${s.start.toFixed(2).padStart(6)}s +${s.duration.toFixed(2)}s  ${s.cam.type.padEnd(7)} ${s.line.slice(0, 58)}`);
}
for (const s of timeline.shots) {
  if (s.duration > 3.6) console.warn(`   warn: shot ${s.index} runs ${s.duration.toFixed(1)}s — split that line so the cut comes sooner`);
}
timeline.shots.forEach((s, i) => {
  const prev = timeline.shots[i - 1];
  const key = (x) => [x.cam.type, x.cam.a || '', (x.cam.at || []).join()].join('|');
  if (prev && key(prev) === key(s)) {
    console.warn(`   warn: shots ${prev.index} and ${s.index} share a camera — change the angle`);
  }
});

const videoOnly = path.join(work, 'silent.mp4');

if (stills) {
  const times = String(stills).split(',').map(Number);
  await renderFrames({ story, timeline, root: ROOT, stills: times });
  process.exit(0);
}

if (still !== undefined) {
  const at = Number(still);
  console.log(`still at ${at}s`);
  await renderFrames({
    story, timeline, outFile: videoOnly, root: ROOT, limit: 1, from: at,
    onProgress: () => {},
  });
  const png = path.join(ROOT, 'out', `${slug}-still.png`);
  await runFfmpeg(['-y', '-v', 'error', '-ss', '0', '-i', videoOnly, '-frames:v', '1', png]);
  console.log(`\nstill -> ${path.relative(ROOT, png)}`);
  process.exit(0);
}

log('fetching real-life case photos + 2.5D depth maps');
const candidatePhotos = Array.isArray(story.candidatePhotos) && story.candidatePhotos.length
  ? story.candidatePhotos
  : await fetchCasePhotos(story.caseInfo || {}, { maxPhotos: 16, allowNetwork: true });
const matchedPhotos = matchPhotosToShots(timeline.shots, candidatePhotos, story.caseInfo || {});
const { realPhotos, realPhotoByShot } = await downloadMatchedPhotos(matchedPhotos);
await attachDepthMapsToPhotos(realPhotos, { allowModel: true });
story.realPhotos = realPhotos;
story.realPhotoByShot = realPhotoByShot;
const rpCount = Object.keys(realPhotos).length;
if (rpCount > 0) {
  const depthModes = [...new Set(Object.values(realPhotos).map((p) => p.depthGrid?.mode).filter(Boolean))].join('/');
  log(`[photos] embedded ${rpCount} open-license photo(s) (depth=${depthModes || 'none'}): ${Object.values(realPhotos).map((p) => p.caption).join(' | ')}`);
} else {
  log(`[photos] 0 matching real photos (${candidatePhotos.length} candidates checked)`);
}

log('compiling sculta 3d assets');
const scultaBundle = await buildScultaBundleForStory(story, { withCutaways: true, skipUnused: true });
story.scultaAssets = scultaBundle.assets;
story.scultaCutaways = scultaBundle.cutaways;

const music = story.music ? path.resolve(ROOT, story.music) : path.join(work, 'music.wav');
if (withMusic && story.music && !fs.existsSync(music)) {
  throw new Error(`music not found: ${story.music}`);
}
if (withMusic && !story.music) makeMusic(music, timeline.duration + 0.5, { seed: story.seed, mood: story.mood || 'sneaky' });
const sfxFiles = makeSfx(path.join(work, 'sfx'));
const sfx = timeline.sfx.map((e) => ({ ...e, file: sfxFiles[e.name] }));
const lutFile = writeDocWarmCube(path.join(work, 'doc_warm.cube'));

const prepFile = path.join(work, 'prep.json');
fs.writeFileSync(prepFile, JSON.stringify({
  slug,
  work,
  preview,
  story,
  timeline,
  voices,
  music,
  sfx,
  lutFile,
}));
fs.writeFileSync(path.join(ROOT, 'work', 'latest_prep.json'), JSON.stringify({ prepFile, slug, work }));

if (prepareOnly) {
  log(`prepared -> ${path.relative(ROOT, prepFile)} (${timeline.frames} frames across shards)`);
  process.exit(0);
}

log('rendering raw frames');
await renderFrames({
  story, timeline, outFile: videoOnly, root: ROOT, limit,
  onProgress: (n, total) => {
    if (n % 60 === 0) log(`  frame ${n}/${total}`);
  },
});

const finalOut = path.resolve(ROOT, outArg || `out/${slug}${preview ? '-preview' : ''}.mp4`);
log('grading + mixing audio (sidechaincompress ducking)');
await mixAudio({
  timeline,
  voices,
  video: videoOnly,
  music: withMusic ? music : null,
  sfx,
  lutFile,
  grade: true,
  out: finalOut,
});

const size = (fs.statSync(finalOut).size / 1024 / 1024).toFixed(1);
log(`done -> ${path.relative(ROOT, finalOut)} (${size} MB, ${timeline.duration.toFixed(1)}s)`);
