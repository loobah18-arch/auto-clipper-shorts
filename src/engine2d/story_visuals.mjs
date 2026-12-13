// Universal speech-to-visual synchronizer so characters act out verbs & show mentioned objects cleanly.

export const RUN_VERB_RE = /\b(ran|run|running|sprint|sprinted|sprinting|dash|dashed|rushed|bolted|fled|chased|chasing)\b/i;
export const SNEAK_VERB_RE = /\b(crept|tiptoed|snuck|slipped|ducked|unseen|stayed hidden|hiding)\b/i;
export const BOUND_VERB_RE = /\b(bound|tied|cuffed|restrained)\b/i;
export const GROUP_RUN_RE = /\b(we|they|everyone|everybody|crowd|police|guards|officers)\s+(ran|sprinted|dashed|rushed|bolted|fled)\b/i;

const NOUN_TO_PROP = [
  [/\b(flashlight|torch)\b/i, 'flashlight', true],
  [/\b(walkie|radio)\b/i, 'walkie_talkie', true],
  [/\b(phone|called|dialed)\b/i, 'phone', true],
  [/\b(badge|fake id)\b/i, 'badge', true],
  [/\b(watch|wristwatch)\b/i, 'watch', true],
  [/\b(spoon|carved)\b/i, 'spoon', true],
  [/\b(note|cipher|letter|poem|scrap)\b/i, 'note', true],
  [/\b(key|unlocked|keyhole)\b/i, 'key', true],
  [/\b(uniform|torn piece|sleeve)\b/i, 'uniform', true],
  [/\b(magnifying|clue|examined)\b/i, 'magnifying_glass', true],
  [/\b(rope|bound|tied)\b/i, 'rope', false],
  [/\b(handcuffs|cuffed)\b/i, 'handcuffs', false],
  [/\b(broken glass|glass|pigment)\b/i, 'glass', false],
  [/\b(painting|paintings|canvas|frame)\b/i, 'painting', false],
  [/\b(money|cash|ransom|dollar|million|bills)\b/i, 'money_stack', false],
  [/\b(diamond|gem|jewel)\b/i, 'diamond', false],
  [/\b(briefcase|bag)\b/i, 'briefcase', true],
  [/\b(police arrived|sirens|patrol)\b/i, 'police_car', false],
];

// Ensures characters visibly run/sneak/bind when narrated and spawns missing spoken props.
export function resolveShotVisuals(shot = {}, speaker = 'hero', t = 0) {
  const line = String(shot.line || '');
  const runningLine = RUN_VERB_RE.test(line);
  const groupRun = GROUP_RUN_RE.test(line);
  const sneakingLine = !runningLine && SNEAK_VERB_RE.test(line);
  const boundLine = BOUND_VERB_RE.test(line);

  const actorOverrides = {};
  const entries = Object.entries(shot.cast || {});
  for (const [name, s] of entries) {
    const dist = Math.hypot((s.to?.[0] || 0) - (s.from?.[0] || 0), (s.to?.[1] || 0) - (s.from?.[1] || 0));
    let anim = s.anim || (dist > 0.15 ? 'walk' : 'idle');
    let fromX = s.from?.[0] ?? 0;
    let toX = s.to?.[0] ?? 0;
    let fromZ = s.from?.[1] ?? 0;
    let toZ = s.to?.[1] ?? 0;

    if (runningLine && (name === speaker || groupRun || entries.length === 1)) {
      anim = 'run';
      if (dist <= 0.25) {
        const dir = Math.sin(s.yawTo || 0) >= -0.05 ? 1 : -1;
        fromX = toX - dir * 1.65;
        toX = toX + dir * 1.45;
      }
    } else if (sneakingLine && (name === speaker || entries.length === 1)) {
      anim = 'sneak';
      if (dist <= 0.25) {
        const dir = Math.sin(s.yawTo || 0) >= -0.05 ? 1 : -1;
        fromX = toX - dir * 0.9;
        toX = toX + dir * 0.9;
      }
    }

    actorOverrides[name] = {
      anim,
      from: [fromX, fromZ],
      to: [toX, toZ],
      moving: dist > 0.15 || anim === 'run' || anim === 'sneak',
      bound: boundLine && name !== speaker && (entries.length === 1 ? name === speaker : true),
    };
  }

  // Fill in an illustrated prop if narrator mentions a concrete item and none is staged
  const props = { ...(shot.props || {}) };
  if (Object.keys(props).length === 0) {
    for (const [re, propName, hold] of NOUN_TO_PROP) {
      if (re.test(line)) {
        props[propName] = {
          from: [1.5, 0, 1.8],
          to: [1.5, 0, 1.8],
          scale: 1,
          show: true,
          hold,
        };
        break;
      }
    }
  }
  void t;
  return { actorOverrides, props };
}
