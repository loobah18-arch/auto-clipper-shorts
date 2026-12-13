import test from 'node:test';
import assert from 'node:assert/strict';
import { projectWorldPoint, separateActors2D, compute2DCamera } from '../src/engine2d/camera2d.mjs';
import { drawScene2D } from '../src/engine2d/scenes2d.js';
import { drawCharacter2D } from '../src/engine2d/character2d.js';
import { drawProp2D, resolvePropName2D } from '../src/engine2d/props2d.js';
import { drawDocOverlay2D, selectEvidenceForTimeline } from '../src/engine2d/doc2d.js';
import { drawCaptions2D } from '../src/engine2d/captions2d.js';
import { selectCutawaysForTimeline, drawCutaway2D } from '../src/engine2d/cutaways2d.mjs';
import { resolveShotVisuals } from '../src/engine2d/story_visuals.mjs';

function makeMockCtx() {
  const grad = { addColorStop() {} };
  const noop = () => {};
  return new Proxy({
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineJoin: 'round',
    lineCap: 'round',
    miterLimit: 2,
    globalAlpha: 1,
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetY: 0,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    measureText: (txt) => ({ width: String(txt || '').length * 10 }),
  }, {
    get(target, prop) {
      return prop in target ? target[prop] : noop;
    },
  });
}

test('projectWorldPoint and separateActors2D prevent crowd overlapping cleanly', () => {
  const back = projectWorldPoint(0, -6, 0, 540, 960);
  const front = projectWorldPoint(0, 4, 0, 540, 960);
  assert.ok(front.y > back.y);
  assert.ok(front.scale > back.scale);

  const crowd = [
    { name: 'a', screenX: 270 },
    { name: 'b', screenX: 274 },
    { name: 'c', screenX: 278 },
  ];
  separateActors2D(crowd, 82);
  crowd.sort((x, y) => x.screenX - x.screenX);
  assert.ok(crowd[1].screenX - crowd[0].screenX >= 80);
  assert.ok(crowd[2].screenX - crowd[1].screenX >= 80);
});

test('both left and right hands remain visible outside torso on every character pose', () => {
  const ctx = makeMockCtx();
  for (const anim of ['idle', 'walk', 'run', 'sneak', 'point', 'cheer', 'cower', 'shrug', 'sit']) {
    const a = drawCharacter2D(ctx, { hairStyle: 'cap', accessory: 'glasses', topKind: 'vest', shirt: '#3b82f6' }, {
      screenX: 270, floorY: 700, scale: 1, yaw: 0.5, anim, face: 'shock', talking: 0.4, t: 1.2, phase: 0, moving: anim === 'walk', bound: true,
    });
    assert.ok(a.headX - a.lHandX >= 28, `${anim} keeps left hand clearly outside torso`);
    assert.ok(a.handX - a.headX >= 28, `${anim} keeps right hand clearly outside torso`);
  }
});

test('resolveShotVisuals makes characters run when narration says ran and spawns spoken props', () => {
  const weRan = resolveShotVisuals({
    line: 'We ran down the dark hallway together!',
    cast: {
      hero: { from: [0, 0], to: [0, 0], anim: 'idle', yawTo: 0 },
      keeper: { from: [1, 0], to: [1, 0], anim: 'idle', yawTo: 0 },
    },
  }, 'hero', 1.0);
  assert.equal(weRan.actorOverrides.hero.anim, 'run');
  assert.equal(weRan.actorOverrides.keeper.anim, 'run');
  assert.ok(Math.abs(weRan.actorOverrides.hero.to[0] - weRan.actorOverrides.hero.from[0]) > 1.0);

  const bound = resolveShotVisuals({
    line: 'They bound my partner and flashed a badge.',
    cast: { hero: { from: [0, 0], to: [0, 0] }, partner: { from: [1, 0], to: [1, 0] } },
  }, 'hero', 1.0);
  assert.equal(bound.actorOverrides.partner.bound, true);
  assert.ok(bound.props.badge, 'spawns badge prop automatically when mentioned');
  assert.equal(resolvePropName2D('custom_clue', 'The fake badge was cracked'), 'badge');
});

test('compute2DCamera delivers tight closeups and keeps zoom >= 1', () => {
  const actors = { hero: { x: -1.2, z: 2.0, y0: 0, h: 2.9 }, guard: { x: 1.4, z: 1.5, y0: 0, h: 3.1 } };
  const closeCam = compute2DCamera({ type: 'close', a: 'hero' }, actors, 0.5, 1.0, 540, 960);
  assert.ok(closeCam.zoom >= 1.85 && closeCam.isCloseup);
});

test('selectCutawaysForTimeline works universally across Flight 305, Alcatraz, Cipher, and Museum without blocking runs', () => {
  const mixedShots = [
    { index: 0, start: 0, line: 'In 1971 Dan Cooper boarded Flight 305.' },
    { index: 1, start: 2, line: 'He lowered the rear airstairs with a parachute in stormy skies.' },
    { index: 2, start: 4, line: 'I ran toward the cockpit!' },
    { index: 3, start: 6, line: 'Inmates carved vents at Alcatraz with a sharpened spoon.' },
    { index: 4, start: 8, line: 'Another calm beat.' },
    { index: 5, start: 10, line: 'Detectives opened the secret cipher note.' },
    { index: 6, start: 12, line: 'Another calm beat.' },
    { index: 7, start: 14, line: 'His partner watch was missing.' },
  ];
  const cuts = selectCutawaysForTimeline(mixedShots, { caseInfo: { year: 1971 }, env: { place: 'city' } });
  assert.equal(cuts.has(0), false);
  assert.equal(cuts.has(2), false, 'never hides character during running shot');
  assert.equal(cuts.get(1)?.kind, 'sky_escape');
  assert.equal(cuts.get(3)?.kind, 'prison_dig');
  assert.equal(cuts.get(5)?.kind, 'document_cipher');
  assert.equal(cuts.get(7)?.kind, 'watch_clue');

  const notes = selectEvidenceForTimeline([{ index: 2, start: 10, props: { custom_clue: { show: true } }, line: 'I found the torn fake badge.' }], new Map());
  assert.equal(notes.get(2), 'BADGE');
});

test('all 2D scenes, cutaways, props, overlays, and studio runtime execute cleanly', async () => {
  const ctx = makeMockCtx();
  for (const place of ['museum', 'vault', 'prison', 'precinct', 'courtroom', 'cabin', 'alley', 'diner', 'room', 'school', 'park', 'city', 'plaza']) {
    for (let v = 0; v < 3; v++) drawScene2D(ctx, 540, 960, { place, lighting: 'night' }, 1.2, v);
  }
  for (const prop of ['flashlight', 'diamond', 'evidence_file', 'briefcase', 'money_stack', 'key', 'magnifying_glass', 'police_car', 'caution_tape', 'cctv', 'walkie_talkie', 'handcuffs', 'vault_door', 'phone', 'clock', 'badge', 'watch', 'rope', 'painting', 'spoon', 'note', 'glass', 'uniform']) {
    drawProp2D(ctx, prop, { x: 250, y: 500, scale: 1, rot: 0.1, facing: 1, t: 1.2, stageW: 540, stageH: 960 });
  }
  for (const kind of ['cctv_feed', 'route_map', 'forensics_scan', 'vault_case', 'badge_evidence', 'watch_clue', 'document_cipher', 'sky_escape', 'prison_dig']) {
    drawCutaway2D(ctx, 540, 960, { kind, label: 'SAN FRANCISCO', secondaryLabel: '1962' }, { start: 0, duration: 2 }, { caseInfo: { year: 1962 } }, 0.8);
  }
  drawDocOverlay2D(ctx, 540, 960, { story: { caseInfo: { year: 1990, title: 'Midnight Museum Heist', pov: 'guard' } }, shot: { index: 0, start: 0, line: 'x' }, env: { place: 'museum', lighting: 'night' }, t: 0.3, evidenceLabel: 'BADGE' });
  drawCaptions2D(ctx, 540, 960, [{ text: 'stolen', active: true }, { text: 'paintings', active: false }], 1.05);

  const mockCanvas = { width: 0, height: 0, getContext: () => ctx, toDataURL: (mime) => `data:${mime};base64,ok` };
  globalThis.window = globalThis;
  globalThis.document = { createElement: () => mockCanvas, body: { appendChild() {} }, fonts: { add() {} } };
  globalThis.FontFace = class { async load() {} };
  await import('../src/engine2d/main.js');
  const timeline = {
    width: 540,
    height: 960,
    fps: 30,
    shots: [
      { index: 0, start: 0, duration: 2, cam: { type: 'wide', a: 'hero' }, cast: { hero: { from: [0, 0], to: [1, 0], yawFrom: 0, yawTo: 0, anim: 'walk' } }, props: { walkie_talkie: { from: [0, 0, 0], to: [0, 0, 0], show: true } }, captions: [{ start: 0.2, end: 1.8, words: [{ text: 'stolen', start: 0.2, end: 1.0 }] }], line: 'In 1990 we ran into the museum.' },
      { index: 1, start: 2, duration: 2, cam: { type: 'close', a: 'hero' }, cast: { hero: { from: [1, 0], to: [1, 0], yawFrom: 0, yawTo: 0, anim: 'idle' } }, props: {}, captions: [], line: 'CCTV showed a shadowy thief near Boston.' },
    ],
  };
  await globalThis.studio.init({ story: { title: 'Test', caseInfo: { title: 'Test', year: 1990, pov: 'guard' }, env: { place: 'museum', lighting: 'night' }, cast: { hero: { hairStyle: 'cap' } } }, timeline });
  assert.equal(globalThis.studio.frame(0.5, 'jpeg'), 'data:image/jpeg;base64,ok');
  assert.equal(globalThis.studio.frame(2.5, 'jpeg'), 'data:image/jpeg;base64,ok');
});
