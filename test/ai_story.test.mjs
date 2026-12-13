import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAndRepairStory, generateStoryAsync, extractJson } from '../src/ai_story.mjs';
import { pickDailyTrend } from '../src/trends.mjs';
import { HERO_LOOK } from '../src/storygen.mjs';
import { buildTimeline } from '../src/timeline.mjs';

test('pickDailyTrend picks evergreen fallback and avoids repeats offline', async () => {
  const t1 = await pickDailyTrend(1, { allowNetwork: false });
  assert.ok(t1.topic.length > 5);
  assert.equal(t1.mode, 'trending-evergreen');
});

test('extractJson handles trailing text or second JSON objects cleanly', () => {
  const parsed = extractJson('Here you go:\n{"title":"Test","ok":true,} trailing note {ignored}');
  assert.deepEqual(parsed, { title: 'Test', ok: true });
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
