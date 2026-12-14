import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export function ffprobeDuration(file) {
  return run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])
    .then((r) => parseFloat(r.stdout.trim()))
    .catch(() => 0);
}

// Compute normalized per-frame (30Hz) RMS vocal loudness from an audio file for real lip-sync.
export async function extractFrameLoudness(file, fps = 30) {
  if (!file || !fs.existsSync(file)) return [];
  try {
    const sampleRate = 3000;
    const perFrame = Math.max(1, Math.round(sampleRate / fps));
    const { stdout } = await run('ffmpeg', [
      '-v', 'error', '-i', file,
      '-f', 's16le', '-ac', '1', '-ar', String(sampleRate), 'pipe:1',
    ], { encoding: 'buffer', maxBuffer: 8 * 1024 * 1024 });
    const buf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout || '');
    const sampleCount = Math.floor(buf.length / 2);
    const rawRms = [];
    let peak = 1e-4;
    for (let off = 0; off + perFrame <= sampleCount; off += perFrame) {
      let sumSq = 0;
      for (let i = 0; i < perFrame; i++) {
        const s = buf.readInt16LE((off + i) * 2) / 32768;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / perFrame);
      if (rms > peak) peak = rms;
      rawRms.push(rms);
    }
    const normPeak = Math.max(0.06, peak);
    return rawRms.map((v) => {
      const n = Math.max(0, Math.min(1, (v / normPeak - 0.08) / 0.72));
      return Math.round(n * 100) / 100;
    });
  } catch {
    return [];
  }
}

const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

// Synthesises one mp3 per line and measures word timings.
// Cached by text+voice, and degrades to silence if the voice service is unreachable.
export async function synthesize(story, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const voice = story.voice || {};
  const gender = String(voice.gender || story.povGender || 'male').toLowerCase() === 'female' ? 'female' : 'male';
  const name = voice.name || (gender === 'female' ? 'en-US-AvaNeural' : 'en-US-AndrewNeural');
  const rate = voice.rate || '+10%';
  const pitch = voice.pitch || '+0Hz';
  const manifestPath = path.join(dir, 'manifest.json');
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};

  const items = story.shots.map((shot, i) => {
    const text = (shot.line || '').replace(/\*\*/g, '');
    const key = hash(`${text}|${name}|${rate}|${pitch}|${gender}`);
    const mp3 = path.join(dir, `line-${String(i).padStart(2, '0')}-${key}.mp3`);
    const json = mp3.replace(/\.mp3$/, '.json');
    const cached = manifest[i] && manifest[i].key === key && fs.existsSync(mp3) && fs.existsSync(json);
    return { i, text, key, mp3, json, cached };
  });

  const failed = new Set();
  const todo = items.filter((it) => !it.cached && it.text.trim());
  if (todo.length) {
    try {
      const payload = JSON.stringify(
        todo.map((it) => ({ text: it.text, voice: name, gender, rate, pitch, mp3: it.mp3 }))
      );
      const itemsFile = path.join(dir, 'items.json');
      fs.writeFileSync(itemsFile, payload);
      const { stdout, stderr } = await run('python3', [path.join(import.meta.dirname, 'tts.py'), itemsFile], {
        maxBuffer: 32 * 1024 * 1024,
      });
      if (stderr && stderr.trim()) console.warn(stderr.trim());
      const results = JSON.parse(stdout);
      results.forEach((res, n) => {
        const it = todo[n];
        if (!res.ok) {
          failed.add(it.i);
          console.warn(`  ! voice failed for line ${it.i}: ${res.error}`);
          return;
        }
        fs.writeFileSync(it.json, JSON.stringify(res.words));
        manifest[it.i] = { key: it.key, words: res.words.length, voice: res.voice };
      });
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
    } catch (err) {
      todo.forEach((it) => failed.add(it.i));
      console.warn(`  ! voice step failed (${err.message.split('\n')[0]})`);
    }
  }

  const voices = [];
  for (const it of items) {
    let duration = await ffprobeDuration(it.mp3);
    let words = [];
    if (fs.existsSync(it.json)) {
      try {
        words = JSON.parse(fs.readFileSync(it.json, 'utf8'));
      } catch {
        words = [];
      }
    }
    let isSilent = false;
    if (!fs.existsSync(it.mp3) || !duration) {
      isSilent = true;
      const estimate = 0.4 + it.text.split(/\s+/).filter(Boolean).length * 0.34;
      await run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', String(estimate), it.mp3]).catch(() => {});
      duration = estimate;
    }
    const loudness = isSilent ? [] : await extractFrameLoudness(it.mp3, Number(voice.fps) || 30);
    voices.push({
      mp3: fs.existsSync(it.mp3) ? it.mp3 : null,
      duration,
      words,
      loudness,
      text: it.text,
      failed: isSilent || failed.has(it.i),
    });
  }
  return voices;
}
