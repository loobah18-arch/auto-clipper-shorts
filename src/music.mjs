import fs from 'node:fs';

// A pop-groove bed for shorts: four-on-the-floor kick, clap on 2 and 4, hats,
// a bouncy bass and a bright arpeggio over a i-VI-III-VII loop in A minor.
// No samples, no licences: every sound is a sine or noise burst.
const SR = 44100;

const CHORDS = [
  { bass: 110.0, pad: [220.0, 261.63, 329.63], arp: [440, 523.25, 659.26, 880] }, // Am
  { bass: 87.31, pad: [174.61, 220.0, 261.63], arp: [349.23, 440, 523.25, 698.46] }, // F
  { bass: 130.81, pad: [196.0, 261.63, 329.63], arp: [392, 523.25, 659.26, 784] }, // C
  { bass: 98.0, pad: [196.0, 246.94, 293.66], arp: [392, 493.88, 587.33, 784] }, // G
];

function add(buf, at, seconds, fn) {
  const start = Math.floor(at * SR);
  const n = Math.floor(seconds * SR);
  for (let i = 0; i < n; i++) {
    const idx = (start + i) * 2;
    if (idx + 1 >= buf.length) return;
    const v = fn(i / SR, i / n);
    buf[idx] += v;
    buf[idx + 1] += v;
  }
}

const noise = () => Math.random() * 2 - 1;

function pluck(buf, at, freq, amp, len = 0.32) {
  add(buf, at, len, (t, p) => {
    const env = Math.exp(-t * 11) * (1 - p * 0.4);
    return (Math.sin(2 * Math.PI * freq * t) + Math.sin(4 * Math.PI * freq * t) * 0.28) * env * amp;
  });
}

function pad(buf, at, seconds, freqs, amp) {
  add(buf, at, seconds, (t, p) => {
    const env = Math.min(1, p * 4) * Math.min(1, (1 - p) * 4);
    let s = 0;
    for (const f of freqs) {
      s += Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * 1.003 * t) * 0.8;
    }
    return s * env * amp;
  });
}

function kick(buf, at, amp) {
  add(buf, at, 0.18, (t) => {
    const f = 44 + 80 * Math.exp(-t * 28);
    return Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 22) * amp;
  });
}

function clap(buf, at, amp) {
  let prev = 0;
  add(buf, at, 0.16, (t) => {
    const n = noise();
    const hp = n - prev * 0.85;
    prev = n;
    return hp * Math.exp(-t * 40) * amp;
  });
}

function hat(buf, at, amp) {
  let prev = 0;
  add(buf, at, 0.05, (t) => {
    const n = noise();
    const hp = n - prev * 0.6;
    prev = n;
    return hp * Math.exp(-t * 120) * amp;
  });
}

export function makeMusic(file, duration, { bpm = 92, level = 0.3 } = {}) {
  const out = new Float32Array(Math.ceil(duration * SR) * 2);
  const beat = 60 / bpm;
  const bar = beat * 4;
  const L = level;

  // vinyl hiss under everything: the mellow, worn-in feel of a lo-fi bed
  let lp = 0;
  add(out, 0, duration, () => {
    lp += (noise() - lp) * 0.22;
    return lp * 0.01;
  });

  for (let b = 0; b * bar < duration; b++) {
    const chord = CHORDS[b % CHORDS.length];
    const t0 = b * bar;
    pad(out, t0, bar, chord.pad, L * 0.12);

    for (let k = 0; k < 4; k++) {
      kick(out, t0 + k * beat, L * 0.5);
      if (k === 2) clap(out, t0 + k * beat, L * 0.1);
    }
    for (let h = 0; h < 8; h++) hat(out, t0 + h * beat * 0.5, L * (h % 2 ? 0.035 : 0.055));
    for (let s = 0; s < 8; s++) {
      pluck(out, t0 + s * beat * 0.5, chord.arp[s % chord.arp.length], L * 0.09, 0.3);
    }
    // bouncy bass: root on the beat, octave push between
    for (const [at, mult] of [[0, 1], [1.5, 1], [2, 1], [3.5, 2], [3, 1]]) {
      pluck(out, t0 + at * beat, chord.bass * mult, L * 0.2, 0.26);
    }
  }

  const pcm = Buffer.alloc(out.length * 2);
  for (let i = 0; i < out.length; i++) {
    const v = Math.max(-1, Math.min(1, out[i] * 0.8));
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
