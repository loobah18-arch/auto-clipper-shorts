import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCamera } from '../remotion/src/camera.js';
import { buildTimeline } from '../src/timeline.mjs';
import { generateStory, HERO_LOOK } from '../src/storygen.mjs';

test('medium camera frames the subject tighter than the old engine', () => {
  const actors = { hero: { x: 0, z: 0, y0: 0, h: 2.4, yaw: 0 } };
  const cam = computeCamera({ type: 'medium', a: 'hero' }, actors, 0.5, 1);
  // old default was H*1.9 (focus ~4.4 units); directed template uses H*1.55
  assert.ok(cam.focus < 2.4 * 1.7, `focus distance ${cam.focus} should be tighter`);
  const wide = computeCamera({ type: 'wide', a: 'hero' }, actors, 0, 0);
  assert.ok(wide.pos[2] < 2.4 * 3.4, `wide camera z ${wide.pos[2]} should sit closer`);
});

test('timeline assigns beat faces when a shot names none', () => {
  const story = {
    title: 'x',
    fps: 30,
    voice: { lead: 0.2, tail: 0.3 },
    start: { hero: [0, 0] },
    shots: [
      { line: 'he slipped on the steps', cast: { hero: { at: [0, 0], anim: 'collapse' } } },
      { line: 'suddenly the tile fell', cast: { hero: { at: [0, 0] } } },
      { line: 'all is well now', cast: { hero: { at: [0, 0] } } },
    ],
  };
  const voices = story.shots.map(() => ({ mp3: 'v.mp3', duration: 1.2, words: [] }));
  const tl = buildTimeline(story, voices);
  assert.equal(tl.shots[0].cast.hero.face, 'scared');
  assert.equal(tl.shots[1].cast.hero.face, 'shock');
  assert.equal(tl.shots[2].cast.hero.face, 'smile');
});

test('explicit story faces always win over beat faces', () => {
  const story = {
    title: 'x',
    fps: 30,
    voice: { lead: 0.2, tail: 0.3 },
    start: { hero: [0, 0] },
    shots: [{ line: 'suddenly it fell', cast: { hero: { at: [0, 0], face: 'smug' } } }],
  };
  const tl = buildTimeline(story, [{ mp3: 'v.mp3', duration: 1.2, words: [] }]);
  assert.equal(tl.shots[0].cast.hero.face, 'smug');
});

test('townday template family plays dawn to lamplight in six shots', () => {
  let found = null;
  for (let seed = 1; seed <= 120 && !found; seed++) {
    const s = generateStory(seed);
    if (s.family === 'townday') found = s;
  }
  assert.ok(found, 'townday family should appear within 120 seeds');
  assert.equal(found.shots.length, 9);
  assert.deepEqual(found.shots.map((s) => s.env?.lighting), ['dawn', 'dawn', 'dawn', 'noon', 'noon', 'dusk', 'dusk', 'night', 'night']);
  assert.equal(found.env.place, 'plaza');
  // channel hero identity is preserved inside the template
  assert.equal(found.cast.hero.skin, HERO_LOOK.skin);
  assert.equal(found.cast.hero.shirt, HERO_LOOK.shirt);
  assert.equal(found.cast.hero.hairStyle, HERO_LOOK.hairStyle);
});
