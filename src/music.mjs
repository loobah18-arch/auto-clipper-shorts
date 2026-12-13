import fs from 'node:fs';

// Upbeat sneaky-mystery groove for storytelling Shorts (~118-124 BPM):
// Karplus-style plucked pizzicato strings, woody marimba melody, bouncy upright bass,
// soft muted thumb-kick and crisp rim-ticks over Cm - Ab - Fm - G.
const SR = 44100;

const CHORDS = [
  { bass: 130.81, root: 261.63, triad: [261.63, 311.13, 392.0], mel: [523.25, 622.25, 783.99, 622.25, 739.99, 783.99, 932.33, 783.99] }, // Cm
  { bass: 103.83, root: 207.65, triad: [207.65, 261.63, 311.13], mel: [415.30, 523.25, 622.25, 523.25, 622.25, 783.99, 622.25, 523.25] }, // Ab
  { bass: 87.31,  root: 174.61, triad: [174.61, 207.65, 261.63], mel: [349.23, 415.30, 523.25, 622.25, 523.25, 415.30, 523.25, 349.23] }, // Fm
  { bass: 98.00,  root: 196.00, triad: [196.00, 246.94, 293.66], mel: [392.00, 493.88, 587.33, 493.88, 587.33, 739.99, 783.99, 587.33] }, // G
];

function add(buf, at, seconds, fn) {
  const start = Math.floor(at * SR);
  const n = Math.floor(seconds * SR);
  for (let i = 0; i < n; i++) {
    const idx = (start + i) * 2;
    if (idx + 1 >= buf.length) return;
    const v = fn(i / SR, i / n);
    buf[idx] += v * 0.96;
    buf[idx + 1] += v * 1.04;
  }
}

const noise = () => Math.random() * 2 - 1;

function pizzicato(buf, at, freq, amp, len = 0.24) {
  add(buf, at, len, (t) => {
    const bend = 1 + 0.024 * Math.exp(-t * 95);
    const f = freq * bend;
    const env = Math.exp(-t * 16) * (1 - Math.exp(-t * 420));
    const bright = Math.exp(-t * 36);
    const wave =
      Math.sin(2 * Math.PI * f * t) +
      0.52 * Math.sin(4 * Math.PI * f * t) * bright +
      0.24 * Math.sin(6 * Math.PI * f * t) * bright +
      0.08 * noise() * Math.exp(-t * 240);
    return wave * env * amp;
  });
}

function marimba(buf, at, freq, amp, len = 0.28) {
  add(buf, at, len, (t) => {
    const env = Math.exp(-t * 14) * (1 - Math.exp(-t * 600));
    const overtone = Math.sin(2 * Math.PI * (freq * 3.98) * t) * 0.24 * Math.exp(-t * 48);
    return (Math.sin(2 * Math.PI * freq * t) + overtone) * env * amp;
  });
}

function softBass(buf, at, freq, amp, len = 0.28) {
  add(buf, at, len, (t) => {
    const env = Math.exp(-t * 10) * (1 - Math.exp(-t * 260));
    return (Math.sin(2 * Math.PI * freq * t) + 0.38 * Math.sin(4 * Math.PI * freq * t) * Math.exp(-t * 22)) * env * amp;
  });
}

function softKick(buf, at, amp) {
  add(buf, at, 0.14, (t) => {
    const f = 48 + 70 * Math.exp(-t * 38);
    return Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 26) * amp;
  });
}

function rimTick(buf, at, amp) {
  add(buf, at, 0.055, (t) => {
    const tone = Math.sin(2 * Math.PI * 1120 * t) * 0.55 + Math.sin(2 * Math.PI * 1760 * t) * 0.35;
    return (tone + noise() * 0.25) * Math.exp(-t * 95) * amp;
  });
}

function shaker(buf, at, amp) {
  let prev = 0;
  add(buf, at, 0.035, (t) => {
    const n = noise();
    const hp = n - prev * 0.72;
    prev = n;
    return hp * Math.exp(-t * 140) * amp;
  });
}

const SUSPENSE_CHORDS = [
  { bass: 146.83, pad: [293.66, 349.23, 440.0], ping: [587.33, 698.46, 523.25, 440.0] }, // Dm
  { bass: 116.54, pad: [233.08, 293.66, 349.23], ping: [466.16, 587.33, 523.25, 349.23] }, // Bb
  { bass: 98.00,  pad: [196.00, 233.08, 293.66], ping: [392.00, 466.16, 587.33, 466.16] }, // Gm
  { bass: 110.00, pad: [220.00, 277.18, 329.63], ping: [440.00, 554.37, 659.25, 554.37] }, // A
];

export function makeMusic(file, duration, { bpm, level = 0.28, seed = 7, mood = 'sneaky' } = {}) {
  const s = Math.abs(Number(seed) || 7);
  const isSuspense = mood === 'suspense';
  const tempo = bpm || (isSuspense ? 96 + (s % 2) * 4 : 116 + (s % 3) * 4);
  const pitchShift = [1.0, 1.059, 0.944, 1.122][s % 4];
  const out = new Float32Array(Math.ceil(duration * SR) * 2);
  const beat = 60 / tempo;
  const bar = beat * 4;
  const L = level;

  for (let b = 0; b * bar < duration; b++) {
    const t0 = b * bar;
    if (isSuspense) {
      const chord = SUSPENSE_CHORDS[(b + s) % SUSPENSE_CHORDS.length];
      // Heartbeat thump + crisp ticking detective shaker
      softKick(out, t0, L * 0.45);
      softKick(out, t0 + beat * 0.45, L * 0.28);
      softKick(out, t0 + beat * 2, L * 0.4);
      rimTick(out, t0 + beat * 2.5, L * 0.14);
      for (let h = 0; h < 8; h++) shaker(out, t0 + h * beat * 0.5, L * (h % 2 ? 0.04 : 0.075));
      for (let i = 0; i < 4; i++) {
        const note = chord.ping[(i + (b % 2)) % chord.ping.length] * pitchShift;
        marimba(out, t0 + i * beat, note, L * 0.13, 0.38);
      }
      for (const f of chord.pad) pizzicato(out, t0, f * pitchShift, L * 0.08, 0.45);
      softBass(out, t0, chord.bass * pitchShift, L * 0.34, 0.5);
      softBass(out, t0 + beat * 2.5, chord.bass * pitchShift * 1.5, L * 0.24, 0.32);
      continue;
    }

    const chord = CHORDS[(b + s) % CHORDS.length];

    // Steady sneaky kick on 1 & 3 + crisp wood rim-tick on 2 & 4
    softKick(out, t0, L * 0.42);
    softKick(out, t0 + beat * 2, L * 0.38);
    rimTick(out, t0 + beat, L * 0.16);
    rimTick(out, t0 + beat * 3, L * 0.18);

    // Light crisp 8th shaker groove
    for (let h = 0; h < 8; h++) {
      shaker(out, t0 + h * beat * 0.5, L * (h % 2 ? 0.035 : 0.06));
    }

    // Playful staccato pizzicato triad pulses on offbeats + downbeat
    for (let p = 0; p < 8; p++) {
      const accent = p % 2 === 1 ? 0.11 : 0.075;
      for (const f of chord.triad) {
        pizzicato(out, t0 + p * beat * 0.5, f * pitchShift, L * accent, 0.19);
      }
    }

    // Sneaky marimba melody motif (syncopated 8th-note hook)
    const steps = [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5];
    steps.forEach((st, i) => {
      if (b % 2 === 1 && i === 6) return; // little playful breath
      const note = chord.mel[(i + (s % 2)) % chord.mel.length] * pitchShift;
      marimba(out, t0 + st * beat, note, L * (i % 2 === 0 ? 0.15 : 0.1), 0.24);
    });

    // Bouncy upright bassline
    for (const [at, mult] of [[0, 1], [1.5, 1.5], [2, 1], [3, 1.25], [3.5, 2]]) {
      softBass(out, t0 + at * beat, chord.bass * pitchShift * mult, L * 0.26, 0.25);
    }
  }

  const pcm = Buffer.alloc(out.length * 2);
  for (let i = 0; i < out.length; i++) {
    const v = Math.max(-1, Math.min(1, out[i] * 0.85));
    pcm.writeInt16LE((v * 32767) | 0, i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(SR, 24);
  header.writeUInt32LE(SR * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(file, Buffer.concat([header, pcm]));
  return file;
}
