import test from 'node:test';
import assert from 'node:assert/strict';
import { projectWorldPoint, compute2DCamera } from '../src/engine2d/camera2d.mjs';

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
