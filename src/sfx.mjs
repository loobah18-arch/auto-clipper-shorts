import fs from 'node:fs';
import path from 'node:path';

// Two tiny sound effects, generated the same way as the music: no samples,
// no licences.
const SR = 44100;

function noise() {
  return Math.random() * 2 - 1;
}

function whoosh(seconds = 0.28) {
  const n = Math.floor(seconds * SR);
  const out = new Float32Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    // a band that opens and closes fast, plus a slow downward sweep
    const env = Math.sin(Math.PI * t) ** 2;
    const k = 0.04 + 0.5 * Math.sin(Math.PI * t);
    lp += (noise() - lp) * k;
    out[i] = lp * env * 0.55;
  }
  return out;
}

function thud(seconds = 0.22) {
  const n = Math.floor(seconds * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.exp(-t * 22);
    const f = 52 + 80 * Math.exp(-t * 30);
    out[i] = (Math.sin(2 * Math.PI * f * t) * 0.9 + noise() * 0.12 * Math.exp(-t * 90)) * env;
  }
  return out;
}

function pop(seconds = 0.12) {
  const n = Math.floor(seconds * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.exp(-t * 38);
    const f = 320 + 520 * Math.min(1, t * 25);
    out[i] = Math.sin(2 * Math.PI * f * t) * env * 0.7;
  }
  return out;
}

function ding(seconds = 0.35) {
  const n = Math.floor(seconds * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.exp(-t * 10);
    out[i] = (Math.sin(2 * Math.PI * 880 * t) * 0.65 + Math.sin(2 * Math.PI * 1320 * t) * 0.3) * env;
  }
  return out;
}

function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => {
    buf.writeInt16LE(Math.max(-1, Math.min(1, v)) * 32767, 44 + i * 2);
  });
  return buf;
}

export function makeSfx(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const files = {};
  for (const [name, samples] of Object.entries({ whoosh: whoosh(), thud: thud(), pop: pop(), ding: ding() })) {
    const file = path.join(dir, `${name}.wav`);
    fs.writeFileSync(file, wav(samples));
    files[name] = file;
  }
  return files;
}
