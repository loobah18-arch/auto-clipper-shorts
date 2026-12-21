import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateStory,
  VALID_CAMS,
  VALID_HAIR,
  VALID_ACCESSORIES,
  VALID_THEMES,
  VALID_LIGHTING,
  VALID_PLACES,
  VALID_PALETTES,
  VALID_TOP_KINDS,
  BUILTIN_PROPS,
} from '../src/storygen.mjs';
import { buildTimeline } from '../src/timeline.mjs';

const lines = (story) => story.shots.map((s) => s.line).join(' ');

test('the same seed invents the same story', () => {
  assert.deepEqual(generateStory(1234), generateStory(1234));
});

test('a different run gets a different story', () => {
  const a = generateStory(11);
  const b = generateStory(12);
  assert.notEqual(a.title + lines(a), b.title + lines(b));
});

test('the writer uses all nine story families', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 120; seed++) seen.add(generateStory(seed).family);
  assert.deepEqual([...seen].sort(), ['giants', 'ground', 'lava', 'loud', 'share', 'townday', 'trending', 'wealth', 'word']);
});

test('the channel hero is the same person in every episode', () => {
  const looks = new Set();
  for (let seed = 1; seed <= 10; seed++) {
    const { hero } = generateStory(seed).cast;
    looks.add([hero.skin, hero.shirt, hero.pants, hero.hairStyle].join('|'));
  }
  assert.equal(looks.size, 1);
});

test('invented stories are complete and readable', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const story = generateStory(seed);
    assert.ok(story.title.length > 4);
    assert.ok(story.shots.length >= 9 && story.shots.length <= 18, `${seed}: ${story.shots.length} shots`);
    // the hook is the rule, said plainly, on the first line
    assert.match(story.shots[0].line, /^In this town,/);
    for (const shot of story.shots) {
      assert.ok(shot.line.trim().length > 0);
      assert.doesNotMatch(shot.line, /[{}]/);
      assert.ok(shot.line.split(/\s+/).length <= 13, `long line: ${shot.line}`);
      assert.ok(VALID_CAMS.includes(shot.cam.type), `unknown camera: ${shot.cam.type}`);
      assert.doesNotMatch(shot.line, /\bthe kid\b/);
      for (const [name, spec] of Object.entries(shot.cast || {})) {
        assert.ok(story.cast[name], `${name} is in the cast list`);
        assert.ok(spec.at || spec.from, `${name} has a position`);
      }
      for (const [name, spec] of Object.entries(shot.props || {})) {
        assert.ok(BUILTIN_PROPS.includes(name), `unknown prop ${name}`);
        for (const key of ['from', 'at']) {
          if (spec[key]) assert.equal(spec[key].length, 3, `${seed}: ${name}.${key} is xyz`);
        }
        assert.ok(spec.from || spec.at || typeof spec.show === 'boolean', `${seed}: ${name} does something`);
      }
      const framed = shot.cam.a || shot.cam.b;
      if (framed) assert.ok(story.cast[framed], `${framed} exists`);
      if (shot.cam.type === 'two') assert.ok(shot.cam.b, 'a two shot needs a second person');
    }
    // every episode re-dresses the town for its own story
    assert.ok(VALID_THEMES.includes(story.env?.theme), `${seed}: env theme ${story.env?.theme}`);
    assert.ok(VALID_LIGHTING.includes(story.env?.lighting), `${seed}: env lighting ${story.env?.lighting}`);
    if (story.env?.place) assert.ok(VALID_PLACES.includes(story.env.place), `${seed}: env place ${story.env.place}`);
    if (story.env?.palette) assert.ok(VALID_PALETTES.includes(story.env.palette), `${seed}: env palette ${story.env.palette}`);
    for (const member of Object.values(story.cast)) {
      if (member.accessory) assert.ok(VALID_ACCESSORIES.includes(member.accessory));
      if (member.topKind) assert.ok(VALID_TOP_KINDS.includes(member.topKind));
      assert.ok(VALID_HAIR.includes(member.hairStyle), `unknown hair ${member.hairStyle}`);
    }
    // every episode ends on a closing beat, not on a cut-off sentence
    const last = story.shots[story.shots.length - 1];
    assert.ok(last.line.split(/\s+/).length >= 4, `weak ending: ${last.line}`);
    assert.match(last.line, /[.!]$/);
  }
});

test('no two shots in a row use the same camera angle', () => {
  const key = (shot) => [shot.cam.type, shot.cam.a || '', (shot.cam.at || []).join()].join('|');
  for (let seed = 1; seed <= 30; seed++) {
    const shots = generateStory(seed).shots;
    for (let i = 1; i < shots.length; i++) {
      assert.notEqual(key(shots[i]), key(shots[i - 1]), `seed ${seed}, shot ${i + 1} repeats the angle`);
    }
  }
});

test('an invented story turns into a playable timeline', () => {
  for (const seed of [7, 12, 21, 33]) {
    const story = generateStory(seed);
    const voices = story.shots.map((shot) => ({
      mp3: 'voice.mp3',
      duration: 0.32 * shot.line.split(/\s+/).length + 0.4,
      words: [],
    }));
    const timeline = buildTimeline(story, voices);
    assert.ok(timeline.duration > 20 && timeline.duration < 90, `${seed}: ${timeline.duration}s`);
    for (const shot of timeline.shots) assert.ok(shot.duration > 0.2);
  }
});
