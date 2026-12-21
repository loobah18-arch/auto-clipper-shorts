// Remotion build orchestrator for autoclipper.
//
// Same automation as build.mjs up to the timeline (story invention, voices,
// music, SFX, mux are reused unchanged); only the picture render changes:
// the Puppeteer frame grabber is replaced by a Remotion render of the Drive
// locked-look scene in remotion/, in frame shards that CI can parallelise.
//
// Phases (CI runs them as separate jobs):
//   prep    invent story -> voices -> timeline -> write workpack/
//           (payload.json + meta.json for Remotion, voices/music/sfx for mux)
//   render  render one frame shard of the silent picture with Remotion
//   stitch  concat shards -> silent.mp4, then mix voice/music/SFX (mux.mjs)
//   still   render one frame to PNG (debugging)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { buildTimeline } from './timeline.mjs';
import { synthesize } from './voice.mjs';
import { makeMusic } from './music.mjs';
import { makeSfx } from './sfx.mjs';
import { mixAudio } from './mux.mjs';
import { generateStoryAsync } from './ai_story.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const REMOTION_DIR = path.join(ROOT, 'remotion');
const args = process.argv.slice(2);
const phase = args[0];
const flag = (name, fallback = undefined) => {
  const eq = args.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = args.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const next = args[i + 1];
  return next && !next.startsWith('--') ? next : true;
};
const run = (cmd, argv, opts = {}) => new Promise((resolve, reject) => {
  const p = spawn(cmd, argv, { stdio: 'inherit', ...opts });
  p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  p.on('error', reject);
});

function placePayload(workpack) {
  const payloadSrc = path.join(workpack, 'payload.json');
  const metaSrc = path.join(workpack, 'meta.json');
  fs.mkdirSync(path.join(REMOTION_DIR, 'public'), { recursive: true });
  fs.copyFileSync(payloadSrc, path.join(REMOTION_DIR, 'public', 'payload.json'));
  fs.copyFileSync(metaSrc, path.join(REMOTION_DIR, 'src', 'meta.json'));
}

async function prep() {
  const storyPath = args[1] && !args[1].startsWith('--') ? args[1] : 'auto';
  const preview = !!flag('preview');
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

  const workpack = path.resolve(ROOT, String(flag('workpack', 'workpack')));
  fs.mkdirSync(path.join(workpack, 'voice'), { recursive: true });
  fs.writeFileSync(path.join(workpack, 'story.json'), JSON.stringify(story, null, 2));

  console.log(`voice: ${story.shots.length} lines`);
  const voices = await synthesize(story, path.join(workpack, 'voice'));
  const silentLines = voices.map((v, i) => (v.failed ? i + 1 : null)).filter(Boolean);
  if (silentLines.length && !flag('allow-silent-voice')) {
    throw new Error(`Voice synthesis failed on line(s) ${silentLines.join(', ')}; aborting before rendering a silent video`);
  }
  const timeline = buildTimeline(story, voices, { preview });
  console.log(`timeline: ${timeline.duration.toFixed(2)}s, ${timeline.frames} frames @ ${timeline.fps}fps, ${timeline.width}x${timeline.height}`);
  fs.writeFileSync(path.join(workpack, 'timeline.json'), JSON.stringify(timeline, null, 2));
  fs.writeFileSync(path.join(workpack, 'payload.json'), JSON.stringify({ story, timeline }));
  fs.writeFileSync(path.join(workpack, 'meta.json'), JSON.stringify({
    frames: timeline.frames, fps: timeline.fps, width: timeline.width, height: timeline.height,
  }, null, 2));
  // persist voices with paths relative to the workpack so other machines can mux
  const voicesOut = voices.map((v) => ({ ...v, mp3: v.mp3 ? path.basename(v.mp3) : v.mp3 }));
  fs.writeFileSync(path.join(workpack, 'voices.json'), JSON.stringify(voicesOut, null, 2));

  const musicSrc = story.music ? path.resolve(ROOT, story.music) : null;
  if (story.music) {
    if (!fs.existsSync(musicSrc)) throw new Error(`music not found: ${story.music}`);
    fs.copyFileSync(musicSrc, path.join(workpack, 'music.wav'));
  } else {
    makeMusic(path.join(workpack, 'music.wav'), timeline.duration + 0.5, { seed: story.seed, mood: story.mood || 'sneaky' });
  }
  makeSfx(path.join(workpack, 'sfx'));
  // story invention appends to state/story_history.json; carry it in the
  // workpack so the stitch job's history commit keeps the no-repeat memory
  const historySrc = path.join(ROOT, 'state', 'story_history.json');
  if (fs.existsSync(historySrc)) fs.copyFileSync(historySrc, path.join(workpack, 'story_history.json'));
  fs.writeFileSync(path.join(workpack, 'slug.json'), JSON.stringify({ slug, frames: timeline.frames }, null, 2));
  console.log(`PREP_RESULT ${JSON.stringify({ slug, frames: timeline.frames, fps: timeline.fps, width: timeline.width, height: timeline.height })}`);
}

function remotionCli() {
  // node_modules/.bin/remotion is a shim that some filesystems refuse to exec;
  // invoke the CLI entry with node directly (works locally and in CI alike).
  const cliJs = path.join(REMOTION_DIR, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
  return fs.existsSync(cliJs) ? { cmd: process.execPath, pre: [cliJs] } : { cmd: 'npx', pre: ['remotion'] };
}

async function renderShard() {
  const workpack = path.resolve(ROOT, String(flag('workpack', 'workpack')));
  const frames = String(flag('frames', ''));
  const out = path.resolve(ROOT, String(flag('out', 'shard.mp4')));
  placePayload(workpack);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const { cmd, pre } = remotionCli();
  const argv = [...pre, 'render', 'src/index.ts', 'Film', out,
    '--concurrency=1', '--timeout=240000',
    '--gl=swangle', '--chromium-flags={"enable-unsafe-swiftshader":true,"ignore-gpu-blocklist":true}',
    '--props={"noAudio":true}'];
  if (frames) argv.push(`--frames=${frames}`);
  await run(cmd, argv, { cwd: REMOTION_DIR, env: { ...process.env, REMOTION_GL: 'swangle' } });
  console.log(`shard -> ${out} (${(fs.statSync(out).size / 1024 / 1024).toFixed(1)} MB)`);
}

async function still() {
  const workpack = path.resolve(ROOT, String(flag('workpack', 'workpack')));
  const frameN = String(flag('frame', '0'));
  const out = path.resolve(ROOT, String(flag('out', 'still.png')));
  placePayload(workpack);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const { cmd, pre } = remotionCli();
  await run(cmd, [...pre, 'still', 'src/index.ts', 'Film', out, `--frame=${frameN}`,
    '--gl=swangle', '--chromium-flags={"enable-unsafe-swiftshader":true,"ignore-gpu-blocklist":true}',
    '--props={"noAudio":true}'], { cwd: REMOTION_DIR, env: { ...process.env, REMOTION_GL: 'swangle' } });
  console.log(`still -> ${out}`);
}

async function stitch() {
  const workpack = path.resolve(ROOT, String(flag('workpack', 'workpack')));
  const shardsDir = path.resolve(ROOT, String(flag('shards', 'shards')));
  const out = path.resolve(ROOT, String(flag('out', 'out/final.mp4')));
  const timeline = JSON.parse(fs.readFileSync(path.join(workpack, 'timeline.json'), 'utf8'));
  const voicesRaw = JSON.parse(fs.readFileSync(path.join(workpack, 'voices.json'), 'utf8'));
  const voices = voicesRaw.map((v) => ({ ...v, mp3: v.mp3 ? path.join(workpack, 'voice', v.mp3) : v.mp3 }));
  const { slug } = JSON.parse(fs.readFileSync(path.join(workpack, 'slug.json'), 'utf8'));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const silent = path.join(workpack, 'silent.mp4');
  const parts = fs.readdirSync(shardsDir).filter((f) => f.endsWith('.mp4')).sort();
  if (!parts.length) throw new Error(`no shards in ${shardsDir}`);
  const listFile = path.join(workpack, 'concat.txt');
  fs.writeFileSync(listFile, parts.map((f) => `file '${path.join(shardsDir, f)}'`).join('\n'));
  await run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', silent]);
  const sfxFiles = makeSfx(path.join(workpack, 'sfx'));
  const sfx = timeline.sfx.map((e) => ({ ...e, file: sfxFiles[e.name] }));
  const musicPath = path.join(workpack, 'music.wav');
  const music = flag('no-music') ? null : (fs.existsSync(musicPath) ? musicPath : null);
  console.log('mixing audio');
  await mixAudio({ timeline, voices, video: silent, music, sfx, out });
  console.log(`done -> ${path.relative(ROOT, out)} (${slug}, ${(fs.statSync(out).size / 1024 / 1024).toFixed(1)} MB)`);
}

const phases = { prep, render: renderShard, stitch, still };
if (!phases[phase]) {
  console.error(`usage: node src/build_remotion.mjs <prep|render|stitch|still> [options]`);
  process.exit(2);
}
await phases[phase]();
