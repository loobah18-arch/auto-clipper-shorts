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
// keep the exact script next to the render, so any episode can be replayed
fs.writeFileSync(path.join(work, 'story.json'), JSON.stringify(story, null, 2));

const t0 = Date.now();
const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`);

log(`voice: ${story.shots.length} lines`);
const voices = await synthesize(story, path.join(work, 'voice'));
const silentLines = voices.map((v, i) => (v.failed ? i + 1 : null)).filter(Boolean);
if (silentLines.length && !flag('allow-silent-voice')) {
  throw new Error(`Voice synthesis failed on line(s) ${silentLines.join(', ')}; aborting before rendering a silent video`);
}

const timeline = buildTimeline(story, voices, { preview });
log(`timeline: ${timeline.duration.toFixed(2)}s, ${timeline.frames} frames @ ${timeline.fps}fps, ${timeline.width}x${timeline.height}`);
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
  await new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-y', '-v', 'error', '-ss', '0', '-i', videoOnly, '-frames:v', '1', png], { stdio: 'inherit' });
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error('still failed'))));
  });
  console.log(`\nstill -> ${path.relative(ROOT, png)}`);
  process.exit(0);
}

log('fetching real-life case photos');
const candidatePhotos = Array.isArray(story.candidatePhotos) && story.candidatePhotos.length
  ? story.candidatePhotos
  : await fetchCasePhotos(story.caseInfo || {}, { maxPhotos: 16, allowNetwork: true });
const matchedPhotos = matchPhotosToShots(timeline.shots, candidatePhotos, story.caseInfo || {});
const { realPhotos, realPhotoByShot } = await downloadMatchedPhotos(matchedPhotos);
story.realPhotos = realPhotos;
story.realPhotoByShot = realPhotoByShot;
const rpCount = Object.keys(realPhotos).length;
if (rpCount > 0) {
  log(`[photos] embedded ${rpCount} open-license photo(s) across ${Object.keys(realPhotoByShot).length} matching shot(s): ${Object.values(realPhotos).map((p) => p.caption).join(' | ')}`);
} else {
  log(`[photos] 0 matching real photos (${candidatePhotos.length} candidates checked)`);
}

log('compiling sculta 3d assets');
const scultaBundle = await buildScultaBundleForStory(story, { withCutaways: true, skipUnused: true });
story.scultaAssets = scultaBundle.assets;
story.scultaCutaways = scultaBundle.cutaways;

log('rendering frames');
await renderFrames({
  story, timeline, outFile: videoOnly, root: ROOT, limit,
  onProgress: (n, total) => {
    if (n % 60 === 0) log(`  frame ${n}/${total}`);
  },
});

const finalOut = path.resolve(ROOT, outArg || `out/${slug}${preview ? '-preview' : ''}.mp4`);
// story.music: a track you actually own, checked into the repo. Left out, we
// generate one in code.
const music = story.music ? path.resolve(ROOT, story.music) : path.join(work, 'music.wav');
if (withMusic && story.music && !fs.existsSync(music)) {
  throw new Error(`music not found: ${story.music}`);
}
if (withMusic && !story.music) makeMusic(music, timeline.duration + 0.5, { seed: story.seed, mood: story.mood || 'sneaky' });
const sfxFiles = makeSfx(path.join(work, 'sfx'));
const sfx = timeline.sfx.map((e) => ({ ...e, file: sfxFiles[e.name] }));
log('mixing audio');
await mixAudio({ timeline, voices, video: videoOnly, music: withMusic ? music : null, sfx, out: finalOut });

const size = (fs.statSync(finalOut).size / 1024 / 1024).toFixed(1);
log(`done -> ${path.relative(ROOT, finalOut)} (${size} MB, ${timeline.duration.toFixed(1)}s)`);
