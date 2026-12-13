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

const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

// Synthesises one mp3 per line and measures word timings.
// Cached by text+voice, and degrades to silence if the voice service is unreachable.
export async function synthesize(story, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const voice = story.voice || {};
  const name = voice.name || 'en-US-BrianMultilingualNeural';
  const rate = voice.rate || '+8%';
  const pitch = voice.pitch || '+0Hz';
  const manifestPath = path.join(dir, 'manifest.json');
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};

  const items = story.shots.map((shot, i) => {
    const text = (shot.line || '').replace(/\*\*/g, '');
    const key = hash(`${text}|${name}|${rate}|${pitch}`);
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
        todo.map((it) => ({ text: it.text, voice: name, rate, pitch, mp3: it.mp3 }))
      );
      const itemsFile = path.join(dir, 'items.json');
      fs.writeFileSync(itemsFile, payload);
      const { stdout } = await run('python3', [path.join(import.meta.dirname, 'tts.py'), itemsFile], {
        maxBuffer: 32 * 1024 * 1024,
      });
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
    voices.push({
      mp3: fs.existsSync(it.mp3) ? it.mp3 : null,
      duration,
      words,
      text: it.text,
      failed: isSilent || failed.has(it.i),
    });
  }
  return voices;
}
