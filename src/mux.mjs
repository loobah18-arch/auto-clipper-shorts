import { spawn } from 'node:child_process';

// Lay the narration lines at their exact timeline offsets, add the effects,
// bed it all under the music, and mux with the silent picture.
export function mixAudio({ timeline, voices, video, music, sfx = [], out }) {
  const input = ['-y', '-v', 'error', '-i', video];
  const dubs = [];
  let idx = 1;

  // one dub per written line: a line split into two shots still has one mp3
  const seen = new Set();
  for (const shot of timeline.shots) {
    const n = shot.voice ?? shot.index;
    if (seen.has(n)) continue;
    seen.add(n);
    const v = voices[n];
    if (!v || !v.mp3) continue;
    input.push('-i', v.mp3);
    dubs.push({ label: `v${n}`, idx: idx++, at: (shot.lineStart ?? shot.start) + timeline.lead, gain: 1 });
  }

  for (const e of sfx) {
    if (!e.file) continue;
    input.push('-i', e.file);
    dubs.push({ label: `s${idx}`, idx: idx++, at: e.at, gain: e.gain ?? 0.4 });
  }

  if (music) input.push('-i', music);

  const filters = [];
  const labels = [];
  for (const d of dubs) {
    const ms = Math.round(d.at * 1000);
    filters.push(
      `[${d.idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${d.gain},adelay=${ms}|${ms}[${d.label}]`
    );
    labels.push(`[${d.label}]`);
  }
  if (music) {
    filters.push(`[${idx}:a]volume=0.8[m]`);
    labels.push('[m]');
  }

  if (!labels.length) {
    return run(['-y', '-v', 'error', '-i', video, '-c', 'copy', out]);
  }

  filters.push(
    `${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=longest,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`
  );
  return run([
    ...input,
    '-filter_complex', filters.join(';'),
    '-map', '0:v', '-map', '[aout]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000',
    '-t', timeline.duration.toFixed(3),
    '-movflags', '+faststart',
    out,
  ]);
}

function run(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: 'inherit' });
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
  });
}
