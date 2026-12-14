import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveHudState, formatTimecode, selectEvidenceForTimeline } from '../src/engine/doc_hud_state.mjs';
import { selectCutawaysForTimeline, drawCutawayPanel } from '../src/engine/cutaway_panel.mjs';
import { resolveScultaPropKey, SCULTA_PROP_RECIPES, buildScultaAssetsForStory, buildScultaBundleForStory, sanitizeScultaScript } from '../src/sculta_models.mjs';
import { validateAndRepairStory } from '../src/ai_story.mjs';

function makeMockCtx() {
  const grad = { addColorStop() {} };
  const noop = () => {};
  return new Proxy({
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '16px sans-serif',
    textAlign: 'left',
    measureText: (s) => ({ width: String(s || '').length * 8 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
  }, {
    get(target, prop) { return prop in target ? target[prop] : noop; },
  });
}

test('formatTimecode formats mm:ss:ff deterministically', () => {
  assert.equal(formatTimecode(0), '00:00:00');
  assert.equal(formatTimecode(62.5), '01:02:15');
});

test('deriveHudState and selectEvidenceForTimeline avoid generic custom placeholders', () => {
  const story = {
    title: '1990 Midnight Museum Heist',
    env: { place: 'museum', lighting: 'night' },
    caseInfo: { title: '1990 Midnight Museum Heist', year: 1990, pov: 'museum night security guard' },
  };
  const hook = deriveHudState(story, { index: 0, start: 0, line: 'Two officers walked in.' }, { place: 'museum', lighting: 'night' }, 0.3);
  assert.equal(hook.recLabel, 'CASE #1990 • MUSEUM');
  assert.equal(hook.showDossier, true);

  const notes = selectEvidenceForTimeline([
    { index: 2, start: 6, props: { custom_clue: { show: true } }, line: 'I found the fake badge!' },
    { index: 3, start: 8, props: { diamond: { show: true } }, line: 'Too close in time' },
  ], new Map());
  assert.equal(notes.get(2), 'BADGE');
  assert.equal(notes.has(3), false, 'respects cooldown between cards');
});

test('Sculta prop resolver maps crime props cleanly and compiles all recipes + custom AI scripts + PNG cutaways when sculta-3d is installed', async () => {
  assert.ok(SCULTA_PROP_RECIPES.vault_door && SCULTA_PROP_RECIPES.badge && SCULTA_PROP_RECIPES.police_car);
  assert.equal(resolveScultaPropKey('custom_clue', 'A torn police badge on the desk'), 'badge');
  assert.equal(resolveScultaPropKey('custom_watch', 'My partner watch stopped'), 'watch');
  assert.equal(resolveScultaPropKey('laser_cutter', 'He cut the lock', new Set(['laser_cutter'])), 'laser_cutter');
  assert.equal(sanitizeScultaScript('a = box(1,1,1) | pivot("base"); b = cyl(0.2,1)'), 'a = box(1,1,1)\nb = cyl(0.2,1)');
  assert.equal(
    sanitizeScultaScript('a = box(1,1,1) | mat("m", color=(1,0,0), transparent=0.5, metal=0.8)\nt = text3d("CASH $100!")'),
    'a = box(1,1,1) | mat("m", color=(1,0,0), alpha=0.5, metallic=0.8)\nt = text3d("CASH 100")'
  );

  const sampleProps = Object.fromEntries(Object.keys(SCULTA_PROP_RECIPES).map((k) => [k, { at: [0, 0, 0] }]));
  sampleProps.laser_cutter = { at: [1, 0, 1] };
  const sampleStory = {
    env: { signText: 'CASE ARCHIVE' },
    models: [
      {
        name: 'laser_cutter',
        scultaScript: 'base = box(0.4, 0.3, 0.25, at=(0,0,0.12)) | bevel("all", 0.02) | mat("lc1", color=(0.2,0.2,0.25))\ntip = cone(0.08, 0.01, 0.22, segs=12) | rot(-90,0,0) | move(0,0.24,0.12) | mat("lc2", color=(0.9,0.2,0.2))',
      },
      {
        name: 'legacy_box_clue',
        parts: [
          { type: 'box', size: [0.5, 0.5, 0.5], at: [0, 0.25, 0], color: '#2563eb' },
          { type: 'sign', size: [0.6, 0.3, 0.1], at: [0, 0.7, 0], color: '#fef08a', label: 'CLUE' },
        ],
      },
    ],
    structures: [
      { name: 'watchtower', x: -8, z: -9, parts: [{ type: 'box', size: [2, 5, 2], at: [0, 2.5, 0], color: '#475569' }] },
    ],
    shots: [{ line: 'Vault scene', props: sampleProps }],
  };
  const assets = await buildScultaAssetsForStory({ shots: [{ line: 'Vault', props: sampleProps }] });
  const bundle = await buildScultaBundleForStory(sampleStory, { withCutaways: true });
  let hasSculta = false;
  try { await import('sculta-3d'); hasSculta = true; } catch {}
  if (hasSculta) {
    assert.equal(bundle.lintStats.skipped, 0, 'Zero Sculta recipes may fail or be skipped');
    for (const k of Object.keys(SCULTA_PROP_RECIPES)) {
      assert.ok(assets[k] && assets[k].length > 100, `Sculta recipe '${k}' must compile cleanly to GLB`);
    }
    assert.ok(bundle.assets.laser_cutter?.length > 100, 'AI Sculta-Pipe script compiles to GLB');
    assert.ok(bundle.assets.legacy_box_clue?.length > 100, 'Parts fallback compiles to beveled Sculta GLB');
    assert.ok(bundle.assets.__struct__watchtower?.length > 100, 'Custom structure compiles to Sculta GLB');
    assert.ok(bundle.assets.__arch_sign?.length > 100, '3D text3d sign plaque compiles to Sculta GLB');
    assert.ok(bundle.cutaways.laser_cutter?.length > 100, 'Custom AI Sculta prop renders studio PNG cutaway');
    assert.ok(bundle.cutaways.magnifying_glass?.length > 100, 'Forensic prop renders studio PNG cutaway');
  } else {
    assert.equal(typeof assets, 'object');
    assert.equal(typeof bundle.assets, 'object');
  }
});

test('selectCutawaysForTimeline and validateAndRepairStory enforce run verbs, bound props, and outdoor transitions', () => {
  const repaired = validateAndRepairStory({
    title: 'Alcatraz Test',
    shots: [
      { line: 'In 1962 we ran toward the prison roof ladder!', cam: { type: 'wide', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'idle' } } },
      { line: 'They bound my hands with rope and left a custom clue box behind!', cam: { type: 'close', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'idle' } } },
      { line: 'The guards flashed a badge at the water bay raft.', cam: { type: 'medium', a: 'hero' }, cast: { hero: { at: [0, 0], anim: 'walk' } } },
      { line: 'beat 4', cam: { type: 'low', a: 'hero' }, cast: { hero: { at: [0, 0] } } },
      { line: 'beat 5', cam: { type: 'top', a: 'hero' }, cast: { hero: { at: [0, 0] } } },
      { line: 'beat 6', cam: { type: 'orbit', a: 'hero' }, cast: { hero: { at: [0, 0] } } },
      { line: 'beat 7', cam: { type: 'pan', a: 'hero' }, cast: { hero: { at: [0, 0] } } },
      { line: 'beat 8', cam: { type: 'whip', a: 'hero' }, cast: { hero: { at: [0, 0] } } },
    ],
  }, 42, null);

  assert.equal(repaired.shots[0].cast.hero.anim, 'run');
  assert.ok(repaired.shots[0].cast.hero.from, 'sprint shot adds horizontal travel');
  assert.equal(repaired.shots[1].cast.hero.bound, true);
  assert.ok(!/custom clue box/i.test(repaired.shots[1].line), 'scrubs placeholder custom clue phrases');
  assert.ok(repaired.shots[2].props.badge, 'spawns spoken badge prop');
  assert.equal(repaired.shots[2].env?.groundMode, 'water', 'switches ground to water when rafting across bay');

  const cuts = selectCutawaysForTimeline([
    { index: 0, start: 0, line: 'In 1990 I ran out the door' },
    { index: 1, start: 2, line: 'CCTV footage showed the suspect' },
    { index: 2, start: 4, line: 'I ran toward the exit' },
    { index: 3, start: 6, line: 'They bound my wrists with rope' },
    { index: 4, start: 8, line: 'The fake badge was on the desk' },
    { index: 6, start: 12, line: 'A hidden cutter sliced the glass', props: { laser_cutter: { show: true } } },
  ], { caseInfo: { year: 1990 }, models: [{ name: 'laser_cutter' }] });
  assert.equal(cuts.get(1)?.kind, 'cctv_feed');
  assert.equal(cuts.has(2), false, 'never cuts away on sprint shots');
  assert.equal(cuts.has(3), false, 'never hides bound wrists behind cutaway panels');
  assert.equal(cuts.get(4)?.kind, 'badge_evidence');
  assert.equal(cuts.get(4)?.propKey, 'badge');
  assert.equal(cuts.get(6)?.kind, 'evidence_3d');
  assert.equal(cuts.get(6)?.propKey, 'laser_cutter');

  const ctx = makeMockCtx();
  for (const kind of ['cctv_feed', 'route_map', 'badge_evidence', 'watch_clue', 'document_cipher', 'sky_escape', 'prison_dig', 'forensics_scan', 'vault_case', 'evidence_3d']) {
    drawCutawayPanel(ctx, 540, 960, { kind, propKey: 'laser_cutter', label: 'BOSTON' }, { start: 0, duration: 2 }, { caseInfo: { year: 1990 } }, 0.6, { laser_cutter: {} });
  }
});
