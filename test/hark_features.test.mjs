import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { attachDepthMapsToPhotos, buildFallbackDepthGrid } from '../src/depth_map.mjs';
import { writeDocWarmCube } from '../src/lut.mjs';
import { extractFrameLoudness } from '../src/voice.mjs';
import { validateAndRepairStory } from '../src/ai_story.mjs';
import { buildTimeline } from '../src/timeline.mjs';
import { selectCutawaysForTimeline, drawCutawayPanel } from '../src/engine/cutaway_panel.mjs';
import { humanizeLine, humanizeLinesSequence, buildHumanizerEditorPrompt } from '../src/humanizer.mjs';
import { resolvePovGender, pickRocketboxIdForRole, resolveCastRocketboxMap, ensureRocketboxAssets } from '../src/rocketbox_assets.mjs';
import { resolvePropTargetSize, inferPropHoldMode, clampHeldScaleFactor, isBlockedPlaceholderScript } from '../src/engine/prop_policy.mjs';
import { isAbstractOpeningMention } from '../src/retention_rules.mjs';
import { computeCamera } from '../src/engine/camera.js';

const run = promisify(execFile);

test('humanizer strips AI tells, stock words, and repeated openers while keeping direct quotes & facts', () => {
  assert.equal(humanizeLine("Here's the thing: It was not just a heist, but a milestone — let that sink in!"), 'It was a milestone');
  assert.equal(humanizeLine('The gallery serves as a testament to "delve deeply" quietly.'), 'The gallery is a proof to "delve deeply".');
  const seq = humanizeLinesSequence(['He checked the lock carefully.', 'He opened the drawer fast.']);
  assert.match(seq[1], /^Next, he /i);
});

test('depth_map builds valid geometric depth grid offline for 2.5D photo parallax', async () => {
  const g = buildFallbackDepthGrid(16, 16);
  assert.equal(g.w, 16);
  assert.equal(g.h, 16);
  assert.equal(Buffer.from(g.data, 'base64').length, 256);

  const photos = {
    rp_1: { dataUrl: 'data:image/jpeg;base64,/9j/4AAQ', caption: 'Test Photo' },
  };
  await attachDepthMapsToPhotos(photos, { allowModel: false });
  assert.equal(photos.rp_1.depthGrid.w, 48);
  assert.equal(photos.rp_1.depthGrid.mode, 'geometric');
});

test('writeDocWarmCube produces a valid 17x17x17 3D .cube LUT file', () => {
  const tmpDir = process.env.TMPDIR || os.tmpdir();
  const lutPath = path.join(tmpDir, 'test_doc_warm.cube');
  writeDocWarmCube(lutPath, 17);
  const txt = fs.readFileSync(lutPath, 'utf8');
  assert.match(txt, /LUT_3D_SIZE 17/);
  const dataLines = txt.trim().split('\n').filter((l) => /^[01]\./.test(l));
  assert.equal(dataLines.length, 17 * 17 * 17);
  fs.rmSync(lutPath, { force: true });
});

test('extractFrameLoudness measures per-frame 30Hz RMS audio loudness from WAV/MP3', async () => {
  const tmpDir = process.env.TMPDIR || os.tmpdir();
  const wav = path.join(tmpDir, 'test_loudness.wav');
  await run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', wav]);
  const env = await extractFrameLoudness(wav, 30);
  assert.ok(env.length >= 28 && env.length <= 31, `expected ~30 frames, got ${env.length}`);
  assert.ok(env.some((v) => v > 0.7), 'loud tone produces high normalized RMS');
  fs.rmSync(wav, { force: true });
});

test('hark story validation enforces distinct role styles, prop whitelist, framing anti-repeat, and 720p->1080p scaling', () => {
  const raw = {
    title: 'Hark Shot Director Test',
    cast: {
      detective: {},
      guard: {},
      thief: {},
    },
    shots: [
      { line: 'In 1971 detectives arrived at the bank vault.', framing: 'medium', subject: 'detective', prop: 'invalid_hallucinated_prop', evidenceCard: { title: 'VAULT LOG', body: 'Door opened without alarm.' }, cast: { detective: { at: [0, 0] } } },
      { line: 'Guard checked the hallway.', framing: 'medium', subject: 'detective', prop: 'flashlight', cast: { guard: { at: [1, 0] } } },
      { line: 'A key clue appeared in the record.', framing: 'insert', subject: 'hero', cast: { hero: { at: [0, 0] } } },
      { line: 'Four', framing: 'wide', subject: 'hero', cast: { hero: { at: [0, 0] } } },
      { line: 'Five', framing: 'close', subject: 'thief', cast: { thief: { at: [0, 0] } } },
      { line: 'Six', framing: 'over', subject: 'witness', cast: { witness: { at: [0, 0] } } },
      { line: 'Seven', framing: 'wide', subject: 'hero', cast: { hero: { at: [0, 0] } } },
      { line: 'Eight.', framing: 'close', subject: 'hero', cast: { hero: { at: [0, 0] } } },
    ],
  };
  const repaired = validateAndRepairStory(raw, 42);
  assert.deepEqual(repaired.size.final, [720, 1280]);
  assert.deepEqual(repaired.size.output, [1080, 1920]);
  assert.notEqual(repaired.cast.detective.hairStyle, repaired.cast.guard.hairStyle);
  assert.equal(repaired.shots[0].props?.invalid_hallucinated_prop, undefined, 'unlisted prop rejected');
  assert.equal(repaired.shots[0].evidenceCard?.title, 'VAULT LOG');
  assert.ok(!(repaired.shots[1].cam.type === 'medium' && repaired.shots[1].cam.a === 'detective'), 'no 2 consecutive medium shots of same character');
  assert.equal(repaired.shots[1].props?.flashlight?.show, true);

  const tl = buildTimeline(repaired, repaired.shots.map(() => ({ duration: 1.5, words: [], loudness: [0.2, 0.8] })));
  assert.deepEqual([tl.width, tl.height], [720, 1280]);
  assert.deepEqual(tl.outputSize, [1080, 1920]);
  assert.ok(Array.isArray(tl.voiceLoudness[0]));

  const cuts = selectCutawaysForTimeline(tl.shots, repaired);
  assert.equal(cuts.get(0), undefined);
  const grad = { addColorStop() {} };
  const mockCtx = new Proxy({ fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '16px sans-serif', textAlign: 'left', measureText: (s) => ({ width: String(s).length * 8 }), createLinearGradient: () => grad }, { get: (t, p) => (p in t ? t[p] : () => {}) });
  drawCutawayPanel(mockCtx, 720, 1280, { kind: 'text_evidence', title: 'VAULT LOG', body: 'Door opened without alarm.' }, { start: 0, duration: 2 }, repaired, 0.5, {}, {});
});

test('option-c rocketbox role selection, offline fallback, and human-proportion whip/insert camera', async () => {
  const story = {
    title: 'Flight 305 Case',
    seed: 123,
    caseInfo: { pov: 'flight attendant witness' },
    cast: {
      hero: { hairStyle: 'bun' },
      keeper: { role: 'pilot' },
      crowd1: {},
      crowd2: {},
    },
  };
  const map = resolveCastRocketboxMap(story);
  assert.match(map.hero.id, /Female/);
  assert.equal(map.hero.gender, 'female');
  assert.ok(map.keeper.id && map.crowd1.id && map.crowd2.id);
  assert.equal(new Set(Object.values(map).map((x) => x.id)).size, 4, 'distinct Rocketbox human per role');

  const tmpWork = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'rb-off-'));
  const offRes = await ensureRocketboxAssets({ story, root: tmpWork, workDir: tmpWork, allowDownload: false });
  assert.equal(offRes, null, 'graceful null when offline and uncached');
  fs.rmSync(tmpWork, { recursive: true, force: true });

  const camWhip = computeCamera({ type: 'whip', a: 'hero' }, { hero: { x: 0, z: 0, y0: 0, h: 2.1, yaw: 0, headFrac: 0.88 } }, 0.1, 1.0, 'plane');
  assert.ok(camWhip.whipBlur > 0.5, 'whip transition produces directional blur intensity');
  assert.ok(camWhip.target[1] > 1.6, 'targets real human head height (~0.88*H)');

  const camInsert = computeCamera({ type: 'insert', a: 'hero' }, { hero: { x: 0, z: 0, y0: 0, h: 2.1, yaw: 0, headFrac: 0.88 } }, 0.5, 1.0, 'plane');
  assert.ok(camInsert.fov <= 40, 'insert frames close on hand prop without cropping head');
});

test('pov gender strictly aligns hero avatar, narrator voice, and humanizer v5.0 cleans melodrama', () => {
  assert.equal(resolvePovGender({ caseInfo: { pov: 'female flight attendant witness (stewardess)' } }), 'female');
  assert.equal(resolvePovGender({ caseInfo: { pov: 'male flight attendant' } }), 'male');
  assert.equal(resolvePovGender({ caseInfo: { pov: 'museum night security guard' } }), 'male');

  const fMap = resolveCastRocketboxMap({
    title: 'Flight 305',
    seed: 7,
    caseInfo: { pov: 'female flight attendant witness (stewardess)' },
    shots: [{ line: 'A man hijacked the plane and demanded cash.' }],
    cast: { hero: { hairStyle: 'short' }, keeper: {} },
  });
  assert.equal(fMap.hero.gender, 'female');
  assert.match(fMap.hero.id, /Female/);
  assert.equal(fMap.keeper.gender, 'male');
  assert.doesNotMatch(fMap.keeper.id, /Female/);

  const camOverPlane = computeCamera(
    { type: 'over', a: 'hero', b: 'keeper' },
    { hero: { x: 0.6, z: 0, y0: 0, h: 2.1, yaw: 0, headFrac: 0.88 }, keeper: { x: -0.5, z: -2.9, y0: 0, h: 2.1, yaw: 0, headFrac: 0.88 } },
    0.5,
    1.0,
    'plane'
  );
  assert.ok(camOverPlane.pos[2] > -2.5, 'over camera in narrow plane aisle avoids clipping shoulder behind keeper');

  const camTwoWide = computeCamera(
    { type: 'two', a: 'hero', b: 'keeper', fov: 40 },
    { hero: { x: 1.5, z: 0.5, y0: 0, h: 2.1, yaw: 0, headFrac: 0.88 }, keeper: { x: -1.5, z: 0, y0: 0, h: 2.1, yaw: 0, headFrac: 0.88 } },
    0.5,
    1.0,
    'museum'
  );
  assert.ok(camTwoWide.pos[2] > 2.0, 'two-shot always stays on front (+Z) side and frames speaker instead of empty back wall');

  const mMap = resolveCastRocketboxMap({
    title: 'Museum Heist',
    seed: 7,
    caseInfo: { pov: 'museum night security guard' },
    cast: { hero: { hairStyle: 'bun' }, keeper: {} },
  });
  assert.equal(mMap.hero.gender, 'male');
  assert.match(mMap.hero.id, /Security_Male|Police_Male/, 'security guard hero gets uniformed rig, never casual shorts');
  assert.doesNotMatch(mMap.hero.id, /Female/);

  assert.equal(humanizeLine('That night, the sky kept the secret forever.'), 'That night, nobody knows where he went.');
  assert.equal(humanizeLine('Even after decades, the mystery haunts every aviation fan.'), 'Decades later, the case is still unsolved.');
  assert.equal(humanizeLine('Passengers panicked, cabin filled with tension.'), 'Passengers panicked, everyone got nervous.');
  assert.equal(humanizeLine('The plane dropped lower, dark clouds swallowing the open door.'), 'The plane dropped lower, heavy clouds outside the open door.');
  assert.equal(humanizeLine('The mystery stays open, puzzling flight enthusiasts everywhere.'), 'The case is still open, and nobody solved it.');
  assert.equal(humanizeLine('I still hear the rain on those empty stairs sometimes.'), 'To this day, nobody knows what happened next.');
  const ed = buildHumanizerEditorPrompt(['Line one.', 'Line two.'], { caseFacts: '1971.', pov: 'stewardess', povGender: 'female' });
  assert.match(ed, /blader\/humanizer/);
  assert.match(ed, /\(female\)/);

  const sanitized = validateAndRepairStory({
    title: 'Flight 305',
    env: { theme: 'plane', place: 'plane', groundMode: 'paving', lighting: 'morning' },
    models: [{ name: 'note_prop', scultaScript: 'base=box(0.22,0.12,0.01)', parts: [] }],
    shots: [
      { line: 'On Flight 305, a passenger handed me a note.', cast: { hero: { at: [0, 0] } }, cam: { type: 'medium', a: 'hero' }, props: { note_prop: { at: [1.05, 0, 0.8], hold: true, show: true } } },
      { line: 'Bills sat on the floor.', cast: { keeper: { at: [0, -1] } }, cam: { type: 'wide', a: 'keeper' }, props: { money_stack: { at: [1.05, 0, 0.8], show: true } } },
      { line: 'We landed in Seattle.', cast: { hero: { at: [0, 0] } }, cam: { type: 'close', a: 'hero' } },
      { line: 'He grabbed the bag.', cast: { keeper: { at: [0, -1] } }, cam: { type: 'medium', a: 'keeper' } },
      { line: 'We flew south.', cast: { hero: { at: [0, 0] } }, cam: { type: 'wide', a: 'hero' } },
      { line: 'He opened the rear door.', cast: { keeper: { at: [0, -1] } }, cam: { type: 'over', a: 'keeper', b: 'hero' } },
      { line: 'He jumped out.', cast: { keeper: { at: [0, -1] } }, cam: { type: 'close', a: 'keeper' } },
      { line: 'FBI agents searched the woods.', cast: { hero: { at: [0, 0] } }, cam: { type: 'medium', a: 'hero' } },
    ],
  });
  assert.equal(sanitized.models.length, 0, 'drops note_prop duplicating built-in realistic note');
  assert.ok(sanitized.shots[0].props.note && !sanitized.shots[0].props.note_prop, 'normalizes note_prop to realistic note');
  assert.ok(Math.abs(sanitized.shots[1].props.money_stack.at[0]) <= 0.35, 'keeps plane floor props inside visible aisle');
});

test('prop policy enforces realistic scales, blocks cone placeholders, and guards Shot 0 abstract props', () => {
  assert.equal(inferPropHoldMode('parachute'), 'carry');
  assert.equal(inferPropHoldMode('ticket'), 'paper');
  assert.equal(inferPropHoldMode('badge'), 'tool');
  assert.equal(inferPropHoldMode('police_car'), '');
  assert.ok(resolvePropTargetSize('unknown_gadget', 1.2) <= 0.62, 'unknown custom prop never inflates to >=0.85m slab');
  assert.ok(resolvePropTargetSize('ticket', 2.0) <= 0.28, 'ticket stays pocket-sized');
  assert.ok(clampHeldScaleFactor(1.0, 'paper', 1.0) <= 0.35, 'clamps oversized handheld paper prop');
  assert.equal(isBlockedPlaceholderScript('parachute_prop', 'can=cone(0.12,0.02,0.3)|mat("p",color=(0.8,0.1,0.1))'), true);
  assert.equal(isBlockedPlaceholderScript('traffic_cone', 'base=cone(0.3,0.02,0.5)'), true);
  assert.equal(isBlockedPlaceholderScript('safe_dial', 'b=box(0.4,0.4,0.3)\nd=cyl(0.1,0.05)\nh=box(0.2,0.05,0.06)'), false);
  assert.equal(isAbstractOpeningMention(0, 'In 1971 a man boarded demanding ransom.', 'money_stack'), true);
  assert.equal(isAbstractOpeningMention(0, 'In 1971 a man slipped me a note.', 'note'), false);
  assert.equal(isAbstractOpeningMention(3, 'Then he demanded cash.', 'money_stack'), false);

  const cleaned = validateAndRepairStory({
    title: 'Flight 305',
    env: { theme: 'plane', place: 'plane', groundMode: 'paving', lighting: 'morning' },
    models: [{ name: 'mystery_chute', scultaScript: 'can=cone(0.2,0.02,0.4)|mat("p",color=(0.8,0.1,0.1))', parts: [] }],
    shots: [
      { line: 'In November 1971 a man boarded demanding ransom.', cast: { hero: { at: [0, 0] } }, cam: { type: 'wide', a: 'hero' } },
      { line: 'He showed his torn flight ticket.', cast: { hero: { at: [0, 0] } }, cam: { type: 'medium', a: 'hero' } },
      { line: 'He grabbed the parachutes.', cast: { keeper: { at: [0, -1] } }, cam: { type: 'close', a: 'keeper' } },
      { line: 'We landed in Seattle.', cast: { hero: { at: [0, 0] } }, cam: { type: 'wide', a: 'hero' } },
      { line: 'He flew south.', cast: { hero: { at: [0, 0] } }, cam: { type: 'medium', a: 'hero' } },
      { line: 'He lowered the rear stairs.', cast: { keeper: { at: [0, -1] } }, cam: { type: 'close', a: 'keeper' } },
      { line: 'Rain blew inside.', cast: { hero: { at: [0, 0] } }, cam: { type: 'wide', a: 'hero' } },
      { line: 'The case remains unsolved.', cast: { hero: { at: [0, 0] } }, cam: { type: 'medium', a: 'hero' } },
    ],
  });
  assert.equal(cleaned.models.length, 0, 'blocked single-cone Sculta placeholder');
  assert.ok(!cleaned.shots[0].props?.money_stack, 'no premature money_stack dropped on floor in Shot 0 hook');
  assert.ok(cleaned.shots[1].props?.ticket, 'boarding pass/flight ticket uses realistic ticket prop');
  assert.ok(cleaned.shots[2].props?.parachute, 'parachute line uses realistic parachute pack prop');

  const museum = validateAndRepairStory({
    title: 'Museum Heist',
    env: { theme: 'plaza', place: 'museum', groundMode: 'paving', lighting: 'night' },
    shots: [
      { line: 'On March 18, two cops walked inside.', cast: { hero: { at: [0, 0] } }, cam: { type: 'wide', a: 'hero' } },
      { line: 'Police arrived minutes later.', cast: { hero: { at: [0, 0] } }, cam: { type: 'medium', a: 'hero' }, props: { police_car: { at: [0, 0, 0], show: true } } },
      { line: 'They stole uniforms and paintings.', cast: { keeper: { at: [0, -1] } }, cam: { type: 'close', a: 'keeper' }, props: { uniform: { at: [0, 0, 0], show: true } } },
      { line: 'The frames were empty.', cast: { hero: { at: [0, 0] } }, cam: { type: 'wide', a: 'hero' } },
      { line: 'Security cameras looped.', cast: { hero: { at: [0, 0] } }, cam: { type: 'medium', a: 'hero' } },
      { line: 'I grabbed my radio.', cast: { hero: { at: [0, 0] } }, cam: { type: 'close', a: 'hero' } },
      { line: 'No arrests were made.', cast: { hero: { at: [0, 0] } }, cam: { type: 'wide', a: 'hero' } },
      { line: 'The case stays open.', cast: { hero: { at: [0, 0] } }, cam: { type: 'medium', a: 'hero' } },
    ],
  });
  assert.ok(!museum.shots[1].props?.police_car, 'never spawns police_car inside indoor museum');
  assert.ok(!museum.shots[2].props?.uniform, 'never spawns blocky uniform box inside indoor museum');
});
