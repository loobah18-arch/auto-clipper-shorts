import test from 'node:test';
import assert from 'node:assert/strict';
import { projectWorldPoint, separateActors2D, compute2DCamera } from '../src/engine2d/camera2d.mjs';
import { drawScene2D } from '../src/engine2d/scenes2d.js';
import { drawCharacter2D } from '../src/engine2d/character2d.js';
import { drawProp2D } from '../src/engine2d/props2d.js';
import { drawDocOverlay2D, selectEvidenceForTimeline } from '../src/engine2d/doc2d.js';
import { drawCaptions2D } from '../src/engine2d/captions2d.js';
import { selectCutawaysForTimeline, drawCutaway2D } from '../src/engine2d/cutaways2d.mjs';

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

test('projectWorldPoint and separateActors2D prevent crowd overlapping', () => {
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
  crowd.sort((x, y) => x.screenX - y.screenX);
  assert.ok(crowd[1].screenX - crowd[0].screenX >= 80);
  assert.ok(crowd[2].screenX - crowd[1].screenX >= 80);
});

test('compute2DCamera delivers tight closeups and keeps zoom >= 1', () => {
  const actors = {
    hero: { x: -1.2, z: 2.0, y0: 0, h: 2.9 },
    guard: { x: 1.4, z: 1.5, y0: 0, h: 3.1 },
  };
  const closeCam = compute2DCamera({ type: 'close', a: 'hero' }, actors, 0.5, 1.0, 540, 960);
  assert.ok(closeCam.zoom >= 1.85 && closeCam.isCloseup);
  for (const type of ['wide', 'close', 'two', 'crashzoom', 'pullback', 'whip', 'pan']) {
    const cam = compute2DCamera({ type, a: 'hero', b: 'guard', shake: true, roll: 4 }, actors, 0.85, 2.5, 540, 960);
    assert.ok(cam.zoom >= 1.0, `${type} zoom ${cam.zoom} stays >= 1.0`);
  }
});

test('selectCutawaysForTimeline and selectEvidenceForTimeline generalize across any case without spamming', () => {
  const alcatrazShots = [
    { index: 0, start: 0, line: 'In 1962 three inmates escaped Alcatraz.' },
    { index: 1, start: 2, line: 'They carved concrete vents with a sharpened spoon.' },
    { index: 2, start: 4, line: 'Guards checked the hallway security camera tape.' },
    { index: 3, start: 6, line: 'Wait until you hear this.' },
    { index: 4, start: 8, line: 'Nothing left inside.' },
    { index: 5, start: 10, line: 'They paddled out from San Francisco toward the dark bay.' },
    { index: 6, start: 12, line: 'Another beat.' },
    { index: 7, start: 14, line: 'Stolen raincoats glued together.' },
    { index: 8, start: 16, line: 'The fingerprint match changed everything.' },
  ];
  const cuts = selectCutawaysForTimeline(alcatrazShots, { caseInfo: { year: 1962 }, env: { place: 'prison' } });
  assert.equal(cuts.has(0), false, 'never cuts away from opening hook');
  assert.ok(cuts.size >= 2, 'detects forensics/cctv/map beats automatically for future cases');
  const keys = [...cuts.keys()];
  for (let i = 1; i < keys.length; i++) assert.ok(keys[i] - keys[i - 1] >= 3, 'respects cooldown between cutaways');

  const notes = selectEvidenceForTimeline(alcatrazShots, cuts);
  assert.ok(notes.size <= 4, 'evidence cards stay capped and non-repetitive');
});

test('all 2D scenes, variants, cutaways, props, overlays, and studio runtime execute cleanly', async () => {
  const ctx = makeMockCtx();
  for (const place of ['museum', 'vault', 'prison', 'precinct', 'courtroom', 'cabin', 'alley', 'diner', 'room', 'school', 'park', 'city', 'plaza']) {
    for (let v = 0; v < 3; v++) drawScene2D(ctx, 540, 960, { place, lighting: 'night' }, 1.2, v);
  }
  for (const anim of ['idle', 'walk', 'run', 'sneak', 'point', 'cheer', 'cower', 'shrug', 'sit']) {
    const a = drawCharacter2D(ctx, { hairStyle: 'cap', accessory: 'glasses', topKind: 'suit', jacket: '#c0392b' }, {
      screenX: 270, floorY: 700, scale: 1, yaw: 0.5, anim, face: 'shock', talking: 0.4, t: 1.2, phase: 0, moving: anim === 'walk',
    });
    assert.ok(Number.isFinite(a.handX) && Number.isFinite(a.handY));
  }
  for (const prop of ['flashlight', 'diamond', 'evidence_file', 'briefcase', 'money_stack', 'key', 'magnifying_glass', 'police_car', 'caution_tape', 'cctv', 'walkie_talkie', 'handcuffs', 'vault_door', 'phone', 'clock']) {
    drawProp2D(ctx, prop, { x: 250, y: 500, scale: 1, rot: 0.1, facing: 1, t: 1.2, stageW: 540, stageH: 960 });
  }
  for (const kind of ['cctv_feed', 'route_map', 'forensics_scan', 'vault_case']) {
    drawCutaway2D(ctx, 540, 960, { kind, label: 'SAN FRANCISCO', secondaryLabel: '1962' }, { start: 0, duration: 2 }, { caseInfo: { year: 1962 } }, 0.8);
  }
  drawDocOverlay2D(ctx, 540, 960, {
    story: { caseInfo: { year: 1990, title: 'Midnight Museum Heist', pov: 'guard' } },
    shot: { index: 0, start: 0, line: 'Two men stole everything.' },
    env: { place: 'museum', lighting: 'night' },
    t: 0.3,
    evidenceLabel: 'KEY',
  });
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
      { index: 0, start: 0, duration: 2, cam: { type: 'wide', a: 'hero' }, cast: { hero: { from: [0, 0], to: [1, 0], yawFrom: 0, yawTo: 0, anim: 'walk' } }, props: { walkie_talkie: { from: [0, 0, 0], to: [0, 0, 0], show: true } }, captions: [{ start: 0.2, end: 1.8, words: [{ text: 'stolen', start: 0.2, end: 1.0 }] }], line: 'In 1990 they walked in.' },
      { index: 1, start: 2, duration: 2, cam: { type: 'close', a: 'hero' }, cast: { hero: { from: [1, 0], to: [1, 0], yawFrom: 0, yawTo: 0, anim: 'idle' } }, props: {}, captions: [], line: 'CCTV showed a shadowy thief near Boston.' },
    ],
  };
  await globalThis.studio.init({ story: { title: 'Test', caseInfo: { title: 'Test', year: 1990, pov: 'guard' }, env: { place: 'museum', lighting: 'night' }, cast: { hero: { hairStyle: 'cap' } } }, timeline });
  assert.equal(globalThis.studio.frame(0.5, 'jpeg'), 'data:image/jpeg;base64,ok');
  assert.equal(globalThis.studio.frame(2.5, 'jpeg'), 'data:image/jpeg;base64,ok');
});
