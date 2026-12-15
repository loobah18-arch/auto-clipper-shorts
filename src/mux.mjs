import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

// Lay the narration lines at their exact timeline offsets, duck music under voice
// with non-pumping sidechaincompress + 2.8 kHz vocal-pocket cut, master audio with
// TRUE two-pass linear EBU R128 loudnorm (-14 LUFS / -1.0 dBTP / 48 kHz), apply
// free FFmpeg grade (720p->1080p Lanczos, LUT, contrast/sat, vignette, grain, unsharp),
// and mux the finished Short.
export async function mixAudio({
  timeline,
  voices,
  video,
  music,
  sfx = [],
  lutFile = '',
  grade = true,
  out,
}) {
  const audioInputs = [];
  const dubs = [];
  const voiceLabels = [];
  const otherLabels = [];
  let idx = 0;

  // one dub per written line: a line split into two shots still has one mp3
  const seen = new Set();
  for (const shot of timeline.shots) {
    const n = shot.voice ?? shot.index;
    if (seen.has(n)) continue;
    seen.add(n);
    const v = voices[n];
    if (!v || !v.mp3) continue;
    audioInputs.push('-i', v.mp3);
    const label = `v${n}`;
    dubs.push({ label, idx: idx++, at: (shot.lineStart ?? shot.start) + timeline.lead, gain: 1, isVoice: true });
    voiceLabels.push(`[${label}]`);
  }

  for (const e of sfx) {
    if (!e.file) continue;
    audioInputs.push('-i', e.file);
    const label = `s${idx}`;
    dubs.push({ label, idx: idx++, at: e.at, gain: e.gain ?? 0.35, isVoice: false });
    otherLabels.push(`[${label}]`);
  }

  if (music) audioInputs.push('-i', music);

  const outW = timeline.outputSize?.[0] || timeline.width || 1080;
  const outH = timeline.outputSize?.[1] || timeline.height || 1920;
  const vFilters = [];
  if (grade) {
    if (outW !== timeline.width || outH !== timeline.height) {
      vFilters.push(`scale=${outW}:${outH}:flags=lanczos`);
    }
    if (lutFile) {
      const safeLut = String(lutFile).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
      vFilters.push(`lut3d='${safeLut}'`);
    }
    vFilters.push('eq=contrast=1.04:saturation=1.06', 'vignette=PI/8', 'noise=alls=1:allf=t', 'unsharp=5:5:0.42:5:5:0.0');
  }
  vFilters.push('format=yuv420p');

  if (!voiceLabels.length && !music && !otherLabels.length) {
    return run([
      '-y', '-v', 'error', '-i', video,
      '-vf', vFilters.join(','),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22',
      '-movflags', '+faststart', out,
    ]);
  }

  const aFilters = [];
  for (const d of dubs) {
    const ms = Math.round(d.at * 1000);
    aFilters.push(
      `[${d.idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${d.gain},adelay=${ms}|${ms}[${d.label}]`
    );
  }

  const mixInputs = [];
  if (voiceLabels.length && music) {
    aFilters.push(
      `${voiceLabels.join('')}amix=inputs=${voiceLabels.length}:normalize=0:duration=longest,highpass=f=85,equalizer=f=3200:t=q:w=1.4:g=3,acompressor=threshold=-18dB:ratio=3:attack=5:release=60,volume=1.18,asplit=2[vmain][vsc]`
    );
    aFilters.push(`[${idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,equalizer=f=2800:t=q:w=1.2:g=-3,volume=0.46[mraw]`);
    aFilters.push(`[mraw][vsc]sidechaincompress=threshold=0.028:ratio=4:attack=35:release=450[mduck]`);
    mixInputs.push('[vmain]', '[mduck]');
  } else {
    if (voiceLabels.length) {
      aFilters.push(
        `${voiceLabels.join('')}amix=inputs=${voiceLabels.length}:normalize=0:duration=longest,highpass=f=85,equalizer=f=3200:t=q:w=1.4:g=3,acompressor=threshold=-18dB:ratio=3:attack=5:release=60,volume=1.18[vbus]`
      );
      mixInputs.push('[vbus]');
    }
    if (music) {
      aFilters.push(`[${idx}:a]aresample=48000,volume=0.44[m]`);
      mixInputs.push('[m]');
    }
  }
  mixInputs.push(...otherLabels);
  aFilters.push(
    `${mixInputs.join('')}amix=inputs=${mixInputs.length}:normalize=0:duration=longest,alimiter=limit=0.95[apremix]`
  );

  // Two-pass linear loudnorm (audio-ducking skill rule: avoids dynamic pumping & 192 kHz resampling)
  const tmpPremix = path.join(path.dirname(out), `._premix_${process.pid}.wav`);
  try {
    await run([
      '-y', '-v', 'error',
      ...audioInputs,
      '-filter_complex', aFilters.join(';'),
      '-map', '[apremix]',
      '-t', timeline.duration.toFixed(3),
      '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le',
      tmpPremix,
    ]);

    let loudnormFilter = 'loudnorm=I=-14:TP=-1.0:LRA=11';
    try {
      const statsText = await runCapture([
        '-hide_banner', '-nostats',
        '-i', tmpPremix,
        '-af', 'loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json',
        '-f', 'null', '-',
      ]);
      const m = statsText.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
      if (m) {
        const s = JSON.parse(m[0]);
        if (s.input_i && s.input_i !== '-inf' && s.input_tp && s.input_lra && s.input_thresh && s.target_offset) {
          loudnormFilter = `loudnorm=I=-14:TP=-1.0:LRA=11:measured_I=${s.input_i}:measured_TP=${s.input_tp}:measured_LRA=${s.input_lra}:measured_thresh=${s.input_thresh}:offset=${s.target_offset}:linear=true`;
          console.log(`[audio] two-pass linear loudnorm measured_I=${s.input_i} TP=${s.input_tp}`);
        }
      }
    } catch {
      // Safe fallback to single-pass loudnorm
    }

    await run([
      '-y', '-v', 'error',
      '-i', video,
      '-i', tmpPremix,
      '-filter_complex', `[0:v]${vFilters.join(',')}[vout];[1:a]${loudnormFilter},aresample=48000[aout]`,
      '-map', '[vout]', '-map', '[aout]',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
      '-t', timeline.duration.toFixed(3),
      '-movflags', '+faststart',
      out,
    ]);
  } finally {
    fs.rmSync(tmpPremix, { force: true });
  }
}

function run(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: 'inherit' });
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
  });
}

function runCapture(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (chunk) => { err += chunk.toString(); });
    p.on('close', (code) => (code === 0 ? resolve(err) : reject(new Error(`ffmpeg exited ${code}`))));
  });
}
