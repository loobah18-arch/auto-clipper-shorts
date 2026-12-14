import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateAndRepairStory, generateStoryAsync, extractJson } from '../src/ai_story.mjs';
import { pickDailyTrend } from '../src/trends.mjs';
import { pickRealCase } from '../src/cases.mjs';
import { makeMusic } from '../src/music.mjs';
import { HERO_LOOK, VALID_PLACES, BUILTIN_PROPS } from '../src/storygen.mjs';
import { buildTimeline } from '../src/timeline.mjs';
import { computeCamera } from '../src/engine/camera.js';

test('pickDailyTrend picks evergreen fallback and avoids repeats offline', async () => {
  const t1 = await pickDailyTrend(1, { allowNetwork: false });
  assert.ok(t1.topic.length > 5);
  assert.equal(t1.mode, 'trending-evergreen');
});

test('extractJson handles trailing text or second JSON objects cleanly', () => {
  const parsed = extractJson('Here you go:\n{"title":"Test","ok":true,} trailing note {ignored}');
  assert.deepEqual(parsed, { title: 'Test', ok: true });
});

test('extractJson recovers complete shots from token-truncated JSON', () => {
  const shots = Array.from({ length: 9 }, (_, i) => `{"line":"Shot ${i}"}`).join(',');
  const truncated = `{"title":"Cut","shots":[${shots},{"line":"Unterminated`;
  const parsed = extractJson(truncated);
  assert.equal(parsed.shots.length, 9);
});

test('validateAndRepairStory fixes noisy AI output and keeps custom models + motions', () => {
  const raw = {
    title: 'Sky Gravity Flip',
    env: { theme: 'tower', lighting: 'space', groundMode: 'void' },
    cast: {
      hero: { skin: '#000000', height: 99 }, // should stay HERO_LOOK
      giant_boss: { skin: '#f6c9a0', shirt: '#e8474b', hairStyle: 'crown', height: 2.8, accessory: 'cape' },
    },
    models: [
      {
        name: 'floating_sofa',
        parts: [
          { type: 'box', size: [2, 0.6, 1], at: [0, 0.3, 0], color: '#3b82f6' },
          { type: 'sign', size: [1.2, 0.5, 0.1], at: [0, 1.0, 0], color: '#fff', label: 'UP' },
        ],
      },
    ],
    shots: [
      { line: 'gravity flips at six every night.', cam: { type: 'wide' }, cast: { giant_boss: { at: [0, 0], anim: 'float' } } },
      { line: 'everyone floated straight toward the moon!', cam: { type: 'close', a: 'giant_boss' }, cast: { giant_boss: { at: [0, 0], yFrom: 0, y0: 4, anim: 'float' } }, props: { floating_sofa: { at: [1, 3, 1], scaleFrom: 0.5, scale: 2 } } },
      { line: 'nobody remembered to tie down their shoes.', cam: { type: 'close', a: 'giant_boss' }, cast: { hero: { at: [1, 2], anim: 'laugh' } } },
      { line: 'the boss laughed until he hit a cloud.', cam: { type: 'medium', a: 'giant_boss' }, cast: { giant_boss: { at: [0, 0], anim: 'collapse' } }, env: { groundMode: 'lava', lighting: 'redalert' } },
      { line: 'I grabbed my backpack and sat tight.', cam: { type: 'orbit', a: 'hero' }, cast: { hero: { at: [1, 2], anim: 'sit' } } },
      { line: 'then gravity snapped back all at once.', cam: { type: 'wide', shake: true }, cast: { giant_boss: { at: [0, 0], yFrom: 4, y0: 0, anim: 'cower' } } },
      { line: 'nobody stayed inside the dark room for long.', place: 'room', cam: { type: 'dolly', a: 'hero', roll: 6 }, cast: { hero: { at: [1, 2], anim: 'run' } } },
      { line: 'now everybody wears heavy boots before dinner', cam: { type: 'pullback', a: 'hero' }, cast: { hero: { at: [1, 2], anim: 'eat' } } },
    ],
  };

  const story = validateAndRepairStory(raw, 42);
  assert.equal(story.family, 'ai');
  assert.equal(story.cast.hero.shirt, HERO_LOOK.shirt);
  assert.equal(story.cast.giant_boss.height, 2.8);
  assert.equal(story.models[0].name, 'floating_sofa');
  assert.match(story.shots[0].line, /^In this town,/);
  assert.match(story.shots[story.shots.length - 1].line, /\.$/);
  // duplicate close angle on shot 2 & 3 must be repaired
  assert.notEqual(story.shots[1].cam.type, story.shots[2].cam.type);
  assert.equal(story.shots[3].env.groundMode, 'lava');
  assert.equal(story.shots[6].env.place, 'room');
  assert.equal(story.shots[6].cam.roll, 6);

  const voices = story.shots.map(() => ({ mp3: 'v.mp3', duration: 1.5, words: [] }));
  const tl = buildTimeline(story, voices);
  assert.ok(tl.duration > 10);
  assert.equal(tl.shots[1].cast.giant_boss.yFrom, 0);
  assert.equal(tl.shots[1].cast.giant_boss.y0, 4);
  assert.equal(tl.shots[1].props.floating_sofa.scaleFrom, 0.5);
  assert.equal(tl.shots[1].props.floating_sofa.scale, 2);
});

test('generateStoryAsync falls back cleanly when offline/builtin', async () => {
  const story = await generateStoryAsync({ seed: 101, mode: 'builtin' });
  assert.match(story.shots[0].line, /^In this town,/);
  assert.ok(story.shots.length >= 9);
});

test('validateAndRepairStory separates overlapping actors, replaces dead idle, and handles world + buildingScale', () => {
  const raw = {
    title: 'Tiny Suburb Chaos',
    env: { place: 'suburb', palette: 'pastel', lighting: 'morning' },
    cast: {
      keeper: { shirt: '#ff0000', topKind: 'suit', hairStyle: 'beanie' },
      crowd1: { skin: '#ddffcc', shirt: '#00ff00', hairStyle: 'headphones' },
    },
    models: [{ name: 'solo_device', parts: [{ type: 'box', size: [1, 0.5, 1], at: [0, 0.25, 0], color: '#ff00ff' }] }],
    structures: [{ name: 'clock_tower', x: -2, z: -2, parts: [{ type: 'box', size: [3, 8, 3], at: [0, 4, 0], color: '#ccc' }] }],
    shots: [
      { line: 'houses shrink fast.', place: 'suburb', cam: { type: 'wide' }, cast: { hero: { at: [0, 0], anim: 'idle' }, keeper: { at: [0, 0], anim: 'idle' } } },
      { line: 'the houses shrank into tiny blocks!', place: 'park', cam: { type: 'low', a: 'hero' }, cast: { hero: { at: [1, 1], anim: 'cower' } } },
      { line: 'In this town, two kids ran!', cam: { type: 'close', a: 'hero' }, cast: { hero: { at: [1, 1], anim: 'point' } } },
      { line: 'Crowd1 and Crowd2 hid the custom gadget.', cam: { type: 'medium', a: 'keeper' }, cast: { keeper: { at: [-1, 1], anim: 'laugh' } } },
      { line: 'four', cam: { type: 'orbit', a: 'hero' }, cast: { hero: { at: [1, 1], anim: 'run' } } },
      { line: 'five', cam: { type: 'dolly', a: 'keeper' }, cast: { keeper: { at: [-1, 1], anim: 'shrug' } } },
      { line: 'six', cam: { type: 'pan', a: 'hero' }, cast: { hero: { at: [1, 1], anim: 'jump' } } },
      { line: 'seven.', cam: { type: 'pullback', a: 'hero' }, cast: { hero: { at: [1, 1], anim: 'cheer' } } },
    ],
  };
  const story = validateAndRepairStory(raw, 7);
  assert.equal(story.env.place, 'suburb');
  assert.equal(story.env.palette, 'pastel');
  assert.equal(story.cast.keeper.hairStyle, 'beanie');
  assert.equal(story.structures[0].name, 'clock_tower');
  assert.ok(story.structures[0].z <= -7.5, 'foreground structure moved out of acting stage');
  assert.ok(story.structures[0].parts.length >= 3, 'single-box structure upgraded');
  assert.ok(story.models[0].parts.length >= 3, 'single-box prop upgraded');
  assert.notEqual(story.cast.crowd1.skin, '#ddffcc', 'unnatural green skin rejected');
  assert.doesNotMatch(story.shots[2].line, /^In this town,/i, 'shot 2+ does not repeat opening hook');
  assert.equal(story.shots[3].line, 'Maya and Leo hid the glowing gadget.');
  assert.notEqual(story.shots[0].cast.hero.anim, 'idle');
  const dist = Math.hypot(
    story.shots[0].cast.hero.at[0] - story.shots[0].cast.keeper.at[0],
    story.shots[0].cast.hero.at[1] - story.shots[0].cast.keeper.at[1]
  );
  assert.ok(dist >= 1.4, `actors overlapped: ${dist}`);
  assert.equal(story.shots[1].env.place, 'park');
  assert.equal(story.shots[1].buildingScale, 0.28);

  const voices = story.shots.map(() => ({ mp3: 'v.mp3', duration: 1.4, words: [] }));
  const tl = buildTimeline(story, voices);
  assert.equal(tl.shots[1].buildingScale.to, 0.28);
});

test('pickRealCase, 16 worlds, 43 assets, and suspense BGM work offline cleanly', async () => {
  assert.equal(VALID_PLACES.length, 16);
  assert.equal(BUILTIN_PROPS.length, 43);
  const c1 = await pickRealCase(3, { allowNetwork: false });
  assert.ok(c1.title && c1.facts && c1.world);
  assert.equal(c1.mode, 'real-case-bank');

  const rawCrime = {
    title: '1990 Museum Mystery',
    mood: 'suspense',
    env: { place: 'museum', lighting: 'night' },
    cast: { keeper: { shirt: '#1e293b', topKind: 'suit', hairStyle: 'cap' } },
    shots: [
      { line: 'In 1990, fake cops buzzed the locked museum.', place: 'museum', cam: { type: 'wide', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'run' } }, props: { flashlight: { at: [0, 0, 0] } } },
      { line: 'Everybody missed it except me.', place: 'vault', cam: { type: 'close', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'point' } }, props: { vault_door: { at: [0, 0, -3] } } },
      { line: 'The log didn’t match.', place: 'precinct', cam: { type: 'medium', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'cower' } }, props: { evidence_file: { at: [0, 0, 0] } } },
      { line: 'I ran inside.', place: 'prison', cam: { type: 'orbit', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'run' } } },
      { line: 'He grabbed the diamond.', place: 'cabin', cam: { type: 'low', a: 'keeper' }, cast: { keeper: { at: [0, 0], anim: 'sneak' } }, props: { diamond: { at: [0, 0, 0] } } },
      { line: 'Police arrived outside.', place: 'courtroom', cam: { type: 'pan', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'point' } }, props: { police_car: { at: [0, 0, -2] } } },
      { line: 'Only clues remained.', cam: { type: 'dolly', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'shrug' } } },
      { line: 'Case stays open.', cam: { type: 'pullback', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'flat' } } },
    ],
  };
  const checked = validateAndRepairStory(rawCrime, 9);
  assert.equal(checked.mood, 'suspense');
  assert.equal(checked.env.place, 'museum');
  assert.match(checked.shots[0].line, /^In 1990,/);

  const tmpRoot = process.env.TMPDIR || os.tmpdir();
  const wav = path.join(tmpRoot, 'test_suspense_bgm.wav');
  makeMusic(wav, 3, { mood: 'suspense', seed: 5 });
  assert.ok(fs.statSync(wav).size > 10000);
  fs.rmSync(wav, { force: true });
});

test('validateAndRepairStory preserves and sanitizes AI scultaScript models and structures', () => {
  const shots = Array.from({ length: 8 }, (_, i) => ({
    line: `Line ${i}`,
    cam: { type: i % 2 ? 'close' : 'medium', a: 'hero' },
    cast: { hero: { at: [0, 0], anim: 'point' } },
  }));
  const repaired = validateAndRepairStory({
    title: 'Sculta AI Test',
    models: [{ name: 'cipher_dial', scultaScript: 'base = cyl(0.2, 0.1) | pivot("base"); gear_part = gear(8)' }],
    structures: [{ name: 'vault_portal', x: 0, z: -10, scultaScript: 'arch = box(3, 1, 3)' }],
    shots,
  }, 11);
  assert.equal(repaired.models[0].name, 'cipher_dial');
  assert.equal(repaired.models[0].scultaScript, 'base = cyl(0.2, 0.1)\ngear_part = gear(8)');
  assert.equal(repaired.structures[0].scultaScript, 'arch = box(3, 1, 3)');

  const scrubbed = validateAndRepairStory({
    title: 'Plain Talk Test',
    shots: [
      { line: 'In 1971 he walked off the plane, heart pounding like a drum.', cam: { type: 'wide', a: 'hero' }, cast: { hero: { at: [0, 0] } } },
      { line: 'I ran past the Aviacionavion door, shadows swallowing me.', cam: { type: 'close', a: 'hero' }, cast: { hero: { at: [0, 0] } } },
      ...shots.slice(2),
    ],
  }, 12);
  assert.doesNotMatch(scrubbed.shots[0].line, /heart pounding/i);
  assert.doesNotMatch(scrubbed.shots[1].line, /aviacionavion|shadows swallowing/i);

  const aligned = validateAndRepairStory({
    title: 'Scene Sync Test',
    shots: [
      { line: 'On Flight 305 I boarded the plane.', place: 'precinct', cam: { type: 'wide', a: 'hero' }, cast: { hero: { at: [0, 0] } } },
      { line: 'Detective Keeper checked the woods near the river.', place: 'museum', cam: { type: 'close', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'idle' } } },
      { line: 'Keeper smirked at the judge in the courtroom.', place: 'city', cam: { type: 'medium', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'idle' } } },
      ...shots.slice(3),
    ],
  }, 15);
  assert.equal(aligned.shots[0].env?.place, 'plane');
  assert.doesNotMatch(aligned.shots[1].line, /detective keeper/i);
  assert.equal(aligned.shots[1].env?.groundMode, 'water');
  assert.doesNotMatch(aligned.shots[2].line, /^keeper\b/i);
  assert.equal(aligned.shots[2].env?.place, 'courtroom');

  const cam = computeCamera({ type: 'pullback', a: 'hero', at: [12, 9, 14] }, { hero: { x: 0, z: 0, y0: 0, h: 2.9, yaw: 0 } }, 1, 0, 'room');
  assert.ok(cam.pos[0] <= 5.5 && cam.pos[1] <= 5.8 && cam.pos[2] <= 5.4, 'camera stays strictly inside room walls');

  const planeCam = computeCamera({ type: 'orbit', a: 'hero', from: -65, to: 65 }, { hero: { x: 0, z: 0, y0: 0, h: 2.9, yaw: 0 } }, 0, 0, 'plane');
  assert.ok(Math.abs(planeCam.pos[0]) <= 1.55, 'plane camera stays inside center aisle');

  const auditChecks = validateAndRepairStory({
    title: 'Audit Regression Test',
    env: { place: 'plane', lighting: 'night', groundMode: 'void' },
    shots: [
      { line: 'In 1971 he left the Coopermap, the map.', place: 'vault', cam: { type: 'wide', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'sit' } } },
      { line: 'The airstair model showed the door.', place: 'vault', cam: { type: 'close', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'sit' } } },
      ...shots.slice(2),
    ],
  }, 19);
  assert.equal(auditChecks.env.groundMode, 'paving', 'void ground blocked outside space');
  assert.equal(auditChecks.shots[0].line, 'In 1971 he left the map.');
  assert.equal(auditChecks.shots[0].cast.hero.anim, 'point', 'no floating sit inside plane/room');
  assert.equal(auditChecks.shots[1].env?.place, 'plane', 'singular airstair routes to plane');

  const planeCrowd = validateAndRepairStory({
    title: 'Plane Aisle Check',
    env: { place: 'plane', lighting: 'night' },
    cast: { crowd1: { shirt: '#555' } },
    models: [{ name: 'coin_stack', scultaScript: 'coin = torus(0.02, 0.005, segments=24)\nrow = pattern_linear(coin, count=3, spacing=0.05)' }],
    shots: [
      { line: 'In 1971 he boarded the plane.', place: 'plane', cam: { type: 'wide', a: 'hero' }, cast: { hero: { at: [0, 0] }, crowd1: { at: [-2.4, 0.5] } } },
      ...shots.slice(1),
    ],
  }, 21);
  assert.ok(Math.abs(planeCrowd.shots[0].cast.crowd1.at[0]) <= 0.65);
  assert.ok(planeCrowd.shots[0].cast.crowd1.at[1] <= -2.0, 'secondary actor pushed behind hero in narrow plane aisle');
  assert.match(planeCrowd.models[0].scultaScript, /segs=24/);
  assert.match(planeCrowd.models[0].scultaScript, /step=0\.05/);
});
