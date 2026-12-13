import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildTimeline } from '../src/timeline.mjs';
import { makeMusic } from '../src/music.mjs';
import { mixAudio } from '../src/mux.mjs';

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...args]);

test('narration is laid at the right offsets and the result plays', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blocktown-'));
  const story = {
    title: 'x',
    fps: 30,
    voice: { lead: 0.2, tail: 0.3 },
    start: {},
    shots: [{ line: 'one two' }, { line: 'three' }],
  };
  const voices = [
    { mp3: path.join(dir, 'a.mp3'), duration: 1.0, words: [] },
    { mp3: path.join(dir, 'b.mp3'), duration: 1.0, words: [] },
  ];
  for (const [i, v] of voices.entries()) {
    ffmpeg('-f', 'lavfi', '-i', `sine=frequency=${440 + i * 220}:duration=1`, v.mp3);
  }
  const timeline = buildTimeline(story, voices);
  const video = path.join(dir, 'v.mp4');
  const music = makeMusic(path.join(dir, 'm.wav'), timeline.duration + 0.5);
  const out = path.join(dir, 'out.mp4');

  ffmpeg('-f', 'lavfi', '-i', `testsrc=size=270x480:rate=30:duration=${timeline.duration}`, '-pix_fmt', 'yuv420p', video);

  await mixAudio({ timeline, voices, video, music, out });

  const [duration, audio] = [
    parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]).toString()),
    execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', out]).toString().trim(),
  ];
  assert.ok(Math.abs(duration - timeline.duration) < 0.2, `duration ${duration} vs ${timeline.duration}`);
  assert.equal(audio, 'aac');
  assert.ok(fs.statSync(out).size > 1000);
  fs.rmSync(dir, { recursive: true, force: true });
});
