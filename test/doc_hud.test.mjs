import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveHudState, formatTimecode, selectEvidenceForTimeline } from '../src/engine/doc_hud_state.mjs';
import { selectCutawaysForTimeline, drawCutawayPanel } from '../src/engine/cutaway_panel.mjs';
import { resolveScultaPropKey, SCULTA_PROP_RECIPES, buildScultaAssetsForStory } from '../src/sculta_models.mjs';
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

test('Sculta prop resolver maps crime props cleanly and compiles valid GLBs whenever sculta-3d is installed', async () => {
  assert.ok(SCULTA_PROP_RECIPES.vault_door && SCULTA_PROP_RECIPES.badge);
  assert.equal(resolveScultaPropKey('custom_clue', 'A torn police badge on the desk'), 'badge');
  assert.equal(resolveScultaPropKey('custom_watch', 'My partner watch stopped'), 'watch');
  const sampleProps = Object.fromEntries(Object.keys(SCULTA_PROP_RECIPES).map((k) => [k, { at: [0, 0, 0] }]));
  const assets = await buildScultaAssetsForStory({ shots: [{ line: 'Vault', props: sampleProps }] });
  let hasSculta = false;
  try { await import('sculta-3d'); hasSculta = true; } catch {}
  if (hasSculta) {
    for (const k of Object.keys(SCULTA_PROP_RECIPES)) {
      assert.ok(assets[k] && assets[k].length > 100, `Sculta recipe '${k}' must compile cleanly to GLB`);
    }
  } else {
    assert.equal(typeof assets, 'object');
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
    { index: 3, start: 6, line: 'The fake badge was on the desk' },
  ], { caseInfo: { year: 1990 } });
  assert.equal(cuts.get(1)?.kind, 'cctv_feed');
  assert.equal(cuts.has(2), false, 'never cuts away on sprint shots');
  assert.equal(cuts.get(3)?.kind, 'badge_evidence');

  const ctx = makeMockCtx();
  for (const kind of ['cctv_feed', 'route_map', 'badge_evidence', 'watch_clue', 'document_cipher', 'sky_escape', 'prison_dig', 'forensics_scan', 'vault_case']) {
    drawCutawayPanel(ctx, 540, 960, { kind, label: 'BOSTON' }, { start: 0, duration: 2 }, { caseInfo: { year: 1990 } }, 0.6);
  }
});
