import { spawn } from 'node:child_process';

// Lay the narration lines at their exact timeline offsets, duck music under voice
// with sidechaincompress, apply free FFmpeg grade (720p->1080p Lanczos, LUT, vignette,
// subtle film grain, motion blend, and unsharp), and mux the finished Short.
export function mixAudio({
  timeline,
  voices,
  video,
  music,
  sfx = [],
  lutFile = '',
  grade = true,
  out,
}) {
  const input = ['-y', '-v', 'error', '-i', video];
  const dubs = [];
  const voiceLabels = [];
  const otherLabels = [];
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
    const label = `v${n}`;
    dubs.push({ label, idx: idx++, at: (shot.lineStart ?? shot.start) + timeline.lead, gain: 1, isVoice: true });
    voiceLabels.push(`[${label}]`);
  }

  for (const e of sfx) {
    if (!e.file) continue;
    input.push('-i', e.file);
    const label = `s${idx}`;
    dubs.push({ label, idx: idx++, at: e.at, gain: e.gain ?? 0.35, isVoice: false });
    otherLabels.push(`[${label}]`);
  }

  if (music) input.push('-i', music);

  const filters = [];
  for (const d of dubs) {
    const ms = Math.round(d.at * 1000);
    filters.push(
      `[${d.idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${d.gain},adelay=${ms}|${ms}[${d.label}]`
    );
  }

  const mixInputs = [];
  if (voiceLabels.length && music) {
    filters.push(
      `${voiceLabels.join('')}amix=inputs=${voiceLabels.length}:normalize=0:duration=longest,highpass=f=85,equalizer=f=3200:t=q:w=1.4:g=3,acompressor=threshold=-18dB:ratio=3:attack=5:release=60,volume=1.18,asplit=2[vmain][vsc]`
    );
    filters.push(`[${idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=0.46[mraw]`);
    filters.push(`[mraw][vsc]sidechaincompress=threshold=0.025:ratio=4.5:attack=15:release=240[mduck]`);
    mixInputs.push('[vmain]', '[mduck]');
  } else {
    if (voiceLabels.length) {
      filters.push(
        `${voiceLabels.join('')}amix=inputs=${voiceLabels.length}:normalize=0:duration=longest,highpass=f=85,equalizer=f=3200:t=q:w=1.4:g=3,acompressor=threshold=-18dB:ratio=3:attack=5:release=60,volume=1.18[vbus]`
      );
      mixInputs.push('[vbus]');
    }
    if (music) {
      filters.push(`[${idx}:a]aresample=48000,volume=0.44[m]`);
      mixInputs.push('[m]');
    }
  }
  mixInputs.push(...otherLabels);

  const outW = timeline.outputSize?.[0] || timeline.width || 1080;
  const outH = timeline.outputSize?.[1] || timeline.height || 1920;
  const vFilters = [];
  if (grade) {
    if (outW !== timeline.width || outH !== timeline.height) {
      vFilters.push(`scale=${outW}:${outH}:flags=lanczos`);
    }
    vFilters.push(`tmix=frames=2:weights='3 1'`);
    if (lutFile) {
      const safeLut = String(lutFile).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
      vFilters.push(`lut3d='${safeLut}'`);
    }
    vFilters.push('vignette=PI/5', 'noise=alls=5:allf=t', 'unsharp=5:5:0.45:5:5:0.0');
  }
  vFilters.push('format=yuv420p');

  if (!mixInputs.length) {
    return run([
      ...input,
      '-vf', vFilters.join(','),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
      '-movflags', '+faststart', out,
    ]);
  }

  filters.push(
    `${mixInputs.join('')}amix=inputs=${mixInputs.length}:normalize=0:duration=longest,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`
  );
  filters.push(`[0:v]${vFilters.join(',')}[vout]`);

  return run([
    ...input,
    '-filter_complex', filters.join(';'),
    '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000',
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
