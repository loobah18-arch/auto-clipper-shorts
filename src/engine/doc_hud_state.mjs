const TANGIBLE_CLUE_RE = /\b(fingerprint|dna|swab|cipher|code|badge|tape|cctv|watch|ransom|diamond|key|tunnel|spoon|note|letter|flashlight|uniform|painting)\b/i;

const PROP_LABELS = {
  vault_door: 'VAULT DOOR',
  evidence_file: 'CASE EVIDENCE',
  diamond: 'STOLEN GEM',
  key: 'MASTER KEY',
  cctv: 'CCTV CAMERA',
  flashlight: 'FLASHLIGHT',
  briefcase: 'BRIEFCASE',
  money_stack: 'RANSOM CASH',
  handcuffs: 'CUSTODY',
  caution_tape: 'CRIME SCENE',
  magnifying_glass: 'FORENSICS',
  walkie_talkie: 'INTERCEPTED RADIO',
  police_car: 'PATROL UNIT',
  phone: 'CALL TRACE',
  clock: 'TIMELINE',
  stopwatch: 'COUNTDOWN',
  badge: 'POLICE BADGE',
  watch: 'WRISTWATCH',
  rope: 'BINDING ROPE',
  painting: 'ARTWORK',
  spoon: 'PRISON SPOON',
  note: 'SECRET NOTE',
  uniform: 'TORN UNIFORM',
};

export function formatTimecode(t = 0) {
  const safe = Math.max(0, Number(t) || 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe * 30) % 30);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function selectEvidenceForTimeline(shots = [], cutaways = new Map()) {
  const notes = new Map();
  const seen = new Set();
  let lastT = -99;
  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i];
    const idx = sh.index ?? i;
    if (idx < 2 || cutaways.has(idx)) continue;
    if ((sh.start || 0) - lastT < 8.5) continue;
    const props = Object.entries(sh.props || {}).filter(([, p]) => p && p.show !== false).map(([n]) => n);
    let label = '';
    if (props[0] && !/^custom_/i.test(props[0])) {
      label = PROP_LABELS[props[0]] || props[0].replace(/_/g, ' ').toUpperCase();
    }
    if (!label) {
      const m = String(sh.line || '').match(TANGIBLE_CLUE_RE);
      if (m) label = m[1].toUpperCase();
    }
    if (label && !seen.has(label)) {
      seen.add(label);
      notes.set(idx, label);
      lastT = sh.start || 0;
      if (notes.size >= 4) break;
    }
  }
  return notes;
}

export function deriveHudState(story = {}, shot = {}, activeEnv = {}, t = 0, evidenceLabel = '') {
  const c = story.caseInfo || {};
  const year = c.year ? String(c.year) : '';
  const place = String(activeEnv.place || story.env?.place || 'plaza').toUpperCase();
  const lighting = String(activeEnv.lighting || story.env?.lighting || 'morning');
  const title = String(c.title || story.title || 'CASE FILE').toUpperCase();
  const pov = String(c.pov || 'EYEWITNESS POV').toUpperCase();
  const shotIndex = Number(shot.index || 0);
  const shotAge = Math.max(0, (Number(t) || 0) - Number(shot.start || 0));

  const showDossier = shotIndex <= 1 && shotAge < 5.5;
  const visibleProps = Object.entries(shot.props || {}).filter(([, p]) => p && p.show !== false).map(([name]) => name);
  const lineMentionsClue = TANGIBLE_CLUE_RE.test(String(shot.line || ''));
  const fallbackProp = lineMentionsClue ? visibleProps.find((n) => PROP_LABELS[n]) : '';
  const clueLabel = evidenceLabel || (fallbackProp ? PROP_LABELS[fallbackProp] : '');
  const showClue = !showDossier && Boolean(clueLabel);
  const tenseCamera = lighting === 'night' || lighting === 'redalert' || lighting === 'space'
    || ['vault', 'prison', 'museum', 'precinct', 'alley'].includes(place.toLowerCase());

  return {
    recLabel: year ? `CASE #${year} • ${place}` : `FILE • ${place}`,
    timecode: formatTimecode(t),
    title,
    pov,
    showDossier,
    dossierProgress: Math.min(1, shotAge / 0.45),
    showClue,
    clueLabel,
    tenseCamera,
    blinkOn: Math.floor((Number(t) || 0) * 2) % 2 === 0,
  };
}
