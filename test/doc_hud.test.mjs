import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveHudState, formatTimecode } from '../src/engine/doc_hud_state.mjs';

test('formatTimecode formats mm:ss:ff deterministically', () => {
  assert.equal(formatTimecode(0), '00:00:00');
  assert.equal(formatTimecode(62.5), '01:02:15');
});

test('deriveHudState shows dossier on opening hook and clue tags later', () => {
  const story = {
    title: '1990 Midnight Museum Heist',
    env: { place: 'museum', lighting: 'night' },
    caseInfo: { title: '1990 Midnight Museum Heist', year: 1990, pov: 'museum night security guard' },
  };
  const hook = deriveHudState(story, { index: 0, start: 0, line: 'Two officers walked through my side door.' }, { place: 'museum', lighting: 'night' }, 0.3);
  assert.equal(hook.recLabel, 'CASE #1990 • MUSEUM');
  assert.equal(hook.showDossier, true);
  assert.equal(hook.tenseCamera, true);

  const clue = deriveHudState(story, { index: 3, start: 8, props: { diamond: { show: true } }, line: 'They cut it out.' }, { place: 'vault', lighting: 'redalert' }, 8.5);
  assert.equal(clue.showDossier, false);
  assert.equal(clue.showClue, true);
  assert.equal(clue.clueLabel, 'STOLEN GEM');
});
