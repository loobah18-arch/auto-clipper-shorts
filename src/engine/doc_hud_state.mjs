const CLUE_KEYWORDS_RE = /\b(vault|diamond|key|clue|dna|tape|cctv|evidence|fingerprint|cipher|code|note|ransom|alcatraz|museum|guard|tunnel|stolen|missing|vanished|million|police|fbi|secret|locked|flashlight|walkie|briefcase)\b/i;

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
};

export function formatTimecode(t = 0) {
  const safe = Math.max(0, Number(t) || 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe * 30) % 30);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function deriveHudState(story = {}, shot = {}, activeEnv = {}, t = 0) {
  const c = story.caseInfo || {};
  const year = c.year ? String(c.year) : '';
  const place = String(activeEnv.place || story.env?.place || 'plaza').toUpperCase();
  const lighting = String(activeEnv.lighting || story.env?.lighting || 'morning');
  const title = String(c.title || story.title || 'CASE FILE').toUpperCase();
  const pov = String(c.pov || 'EYEWITNESS POV').toUpperCase();
  const shotIndex = Number(shot.index || 0);
  const shotAge = Math.max(0, (Number(t) || 0) - Number(shot.start || 0));

  const visibleProps = Object.entries(shot.props || {})
    .filter(([, p]) => p && p.show !== false)
    .map(([name]) => name);

  const clueProp = visibleProps.find((p) => PROP_LABELS[p]) || visibleProps[0] || '';
  const lineMatch = String(shot.line || '').match(CLUE_KEYWORDS_RE);
  const clueLabel = clueProp
    ? (PROP_LABELS[clueProp] || clueProp.replace(/_/g, ' ').toUpperCase())
    : (lineMatch ? lineMatch[1].toUpperCase() : '');

  const showDossier = shotIndex <= 1 && shotAge < 5.5;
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
    clueIcon: clueProp || (lineMatch ? lineMatch[1].toLowerCase() : 'clue'),
    tenseCamera,
    blinkOn: Math.floor((Number(t) || 0) * 2) % 2 === 0,
  };
}
