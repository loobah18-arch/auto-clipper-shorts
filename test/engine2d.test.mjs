import test from 'node:test';
import assert from 'node:assert/strict';
import { projectWorldPoint, compute2DCamera } from '../src/engine2d/camera2d.mjs';
import { drawScene2D } from '../src/engine2d/scenes2d.js';
import { drawCharacter2D } from '../src/engine2d/character2d.js';
import { drawProp2D } from '../src/engine2d/props2d.js';
import { drawDocOverlay2D } from '../src/engine2d/doc2d.js';
import { drawCaptions2D } from '../src/engine2d/captions2d.js';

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

test('projectWorldPoint maps depth and stage height cleanly', () => {
  const back = projectWorldPoint(0, -6, 0, 540, 960);
  const front = projectWorldPoint(0, 4, 0, 540, 960);
  assert.ok(front.y > back.y, 'foreground floor sits lower on screen than horizon');
  assert.ok(front.scale > back.scale, 'foreground actor scales larger than distant actor');
});

test('compute2DCamera keeps zoom >= 1 and frames two-shots cleanly', () => {
  const actors = {
    hero: { x: -1.2, z: 2.0, y0: 0, h: 2.9 },
    guard: { x: 1.4, z: 1.5, y0: 0, h: 3.1 },
  };
  for (const type of ['wide', 'close', 'two', 'crashzoom', 'pullback', 'whip', 'pan']) {
    const cam = compute2DCamera({ type, a: 'hero', b: 'guard', shake: true, roll: 4 }, actors, 0.85, 2.5, 540, 960);
    assert.ok(cam.zoom >= 1.0, `${type} zoom ${cam.zoom} stays >= 1.0`);
    assert.ok(Number.isFinite(cam.focusX) && Number.isFinite(cam.focusY), `${type} focus coordinates valid`);
  }
});

test('all 2D scenes, characters, props, overlays, captions, and studio runtime execute cleanly', async () => {
  const ctx = makeMockCtx();
  for (const place of ['museum', 'vault', 'prison', 'precinct', 'courtroom', 'cabin', 'alley', 'diner', 'room', 'school', 'park', 'city', 'plaza']) {
    drawScene2D(ctx, 540, 960, { place, lighting: 'night' }, 1.2);
  }
  for (const anim of ['idle', 'walk', 'run', 'sneak', 'point', 'cheer', 'cower', 'shrug', 'sit']) {
    const a = drawCharacter2D(ctx, { hairStyle: 'cap', accessory: 'glasses', topKind: 'suit', jacket: '#c0392b' }, {
      screenX: 270, floorY: 700, scale: 1, yaw: 0.5, anim, face: 'shock', talking: 0.4, t: 1.2, phase: 0,
    });
    assert.ok(Number.isFinite(a.handX) && Number.isFinite(a.handY));
  }
  for (const prop of ['flashlight', 'diamond', 'evidence_file', 'briefcase', 'money_stack', 'key', 'magnifying_glass', 'police_car', 'caution_tape', 'cctv', 'clock']) {
    drawProp2D(ctx, prop, { x: 250, y: 500, scale: 1, rot: 0.1, facing: 1, t: 1.2 });
  }
  drawDocOverlay2D(ctx, 540, 960, {
    story: { caseInfo: { year: 1990, title: 'Midnight Museum Heist', pov: 'guard' } },
    shot: { index: 0, start: 0, line: 'Two men stole everything.' },
    env: { place: 'museum', lighting: 'night' },
    t: 0.3,
  });
  drawCaptions2D(ctx, 540, 960, [{ text: 'stolen', active: true }, { text: 'paintings', active: false }], 1.05);

  const mockCanvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toDataURL: (mime) => `data:${mime};base64,ok`,
  };
  globalThis.window = globalThis;
  globalThis.document = {
    createElement: () => mockCanvas,
    body: { appendChild() {} },
    fonts: { add() {} },
  };
  globalThis.FontFace = class { async load() {} };
  await import('../src/engine2d/main.js');
  const story = {
    title: 'Test Case',
    caseInfo: { title: 'Test Case', year: 1990, pov: 'guard' },
    env: { place: 'museum', lighting: 'night' },
    cast: { hero: { hairStyle: 'cap' } },
  };
  const timeline = {
    width: 540,
    height: 960,
    fps: 30,
    shots: [{
      index: 0, start: 0, duration: 2,
      cam: { type: 'wide', a: 'hero' },
      cast: { hero: { from: [0, 0], to: [1, 0], yawFrom: 0, yawTo: 0, anim: 'walk' } },
      props: { flashlight: { from: [0, 0, 0], to: [0, 0, 0], show: true } },
      captions: [{ start: 0.2, end: 1.8, words: [{ text: 'stolen', start: 0.2, end: 1.0 }] }],
      line: 'stolen gem',
    }],
  };
  await globalThis.studio.init({ story, timeline });
  assert.equal(globalThis.studio.frame(0.5, 'jpeg'), 'data:image/jpeg;base64,ok');
});
