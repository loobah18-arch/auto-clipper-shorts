// Universal 3D prop sizing, grounding, hold-mode, and placeholder-safety policy.
// Works across all future videos, stories, characters, and worlds without per-case hardcoding.

export const PROP_TARGET_SIZES = Object.freeze({
  // Vehicles & structures
  police_car: 4.0,
  car: 3.8,
  van: 4.2,
  mansion: 4.6,
  tower_block: 3.6,
  vault_door: 3.4,
  cage: 2.8,
  rocket: 2.7,
  portal: 2.5,
  arcade: 2.2,
  robot: 2.2,
  caution_tape: 2.2,
  spotlight: 2.1,
  tv: 2.1,
  shack: 2.0,
  balloon: 1.8,
  // Medium / room props
  painting: 1.2,
  bottle: 0.42,
  chest: 1.0,
  clock: 1.05,
  rope: 0.55,
  cctv: 0.65,
  uniform: 0.65,
  trophy: 0.48,
  crown: 0.34,
  sandwich: 0.24,
  ball: 0.32,
  tile: 0.55,
  // Bags / worn packs
  briefcase: 0.46,
  parachute: 0.48,
  // Handheld documents / cash / devices
  money_stack: 0.34,
  evidence_file: 0.32,
  note: 0.26,
  ticket: 0.24,
  phone: 0.19,
  // Handheld tools / clues
  flashlight: 0.28,
  walkie_talkie: 0.24,
  magnifying_glass: 0.28,
  handcuffs: 0.24,
  stopwatch: 0.18,
  badge: 0.20,
  key: 0.18,
  watch: 0.16,
  spoon: 0.22,
  diamond: 0.16,
  megaphone: 0.36,
  __arch_sign: 7.4,
});

const LARGE_NAME_RE = /\b(car|van|truck|plane|jet|helicopter|boat|raft|ship|table|desk|cabinet|safe|vault|statue|altar|pedestal|door|wall|gate|rack|machine|urn|house|building|tower|cage|arch)\b/i;
const CARRY_NAME_RE = /\b(briefcase|parachute|chute|bag|backpack|duffel|suitcase|luggage|satchel|pack|case|crate|box)\b/i;
const PAPER_NAME_RE = /\b(note|ticket|boarding|letter|document|evidence|file|folder|money|cash|bill|dollar|phone|map|blueprint|photo|passport|card|id|ledger|receipt|newspaper|journal|book|diary|clue)\b/i;
const TOOL_NAME_RE = /\b(key|badge|flashlight|torch|radio|walkie|handcuff|watch|clock|stopwatch|magnify|lens|spoon|knife|diamond|gem|ring|coin|trophy|crown|megaphone|mic|usb|drive|pill|vial|syringe|gun|pistol|camera)\b/i;
const NO_CONE_PLACEHOLDER_RE = /\b(parachute|chute|bag|backpack|briefcase|suitcase|duffel|note|ticket|letter|paper|document|money|cash|bill|phone|badge|key|card|file|folder|watch|laptop|tablet|wallet)\b/i;

export const MAX_HELD_SIZES = Object.freeze({
  carry: 0.52,
  paper: 0.34,
  tool: 0.36,
});

/**
 * Classifies how a prop should attach to a character's hand/side, or '' for floor/world objects.
 */
export function inferPropHoldMode(name = '') {
  const n = String(name || '').toLowerCase();
  if (!n || LARGE_NAME_RE.test(n)) return '';
  if (CARRY_NAME_RE.test(n)) return 'carry';
  if (PAPER_NAME_RE.test(n)) return 'paper';
  if (TOOL_NAME_RE.test(n)) return 'tool';
  return '';
}

/**
 * Resolves a realistic human-scale target size (meters) for any built-in or custom Sculta prop.
 * Prevents tiny handheld props from ever inflating into 1-meter blocks/cones.
 */
export function resolvePropTargetSize(name = '', rawMaxDim = 1) {
  const key = String(name || '').toLowerCase();
  if (Object.prototype.hasOwnProperty.call(PROP_TARGET_SIZES, key)) {
    return PROP_TARGET_SIZES[key];
  }
  const cleanMax = Number.isFinite(Number(rawMaxDim)) && Number(rawMaxDim) > 0 ? Number(rawMaxDim) : 1;
  if (LARGE_NAME_RE.test(key)) {
    return Math.min(4.2, Math.max(1.1, cleanMax > 1.5 ? cleanMax : 2.2));
  }
  const hm = inferPropHoldMode(key);
  if (hm === 'carry') return 0.44;
  if (hm === 'paper') return 0.28;
  if (hm === 'tool') return 0.26;
  // Unknown custom case prop: modest tabletop/handheld scale instead of giant 0.85m+ slab
  return Math.min(0.62, Math.max(0.28, cleanMax <= 0.75 ? cleanMax : 0.42));
}

/**
 * Returns a safe multiplier cap so no held prop exceeds realistic proportions in a character's hand.
 */
export function clampHeldScaleFactor(rawMaxDim = 0.3, holdMode = 'tool', requestedScale = 1) {
  const req = Number.isFinite(Number(requestedScale)) ? Math.max(0.25, Math.min(2.5, Number(requestedScale))) : 1;
  const maxAllowed = MAX_HELD_SIZES[holdMode] || MAX_HELD_SIZES.tool;
  const dim = Math.max(0.01, Number(rawMaxDim) || 0.01);
  if (dim * req > maxAllowed) {
    return maxAllowed / dim;
  }
  return req;
}

/**
 * Blocks lazy cone placeholders for real-world bags, parachutes, papers, tickets, and handheld props.
 */
export function isBlockedPlaceholderScript(name = '', scultaScript = '') {
  const n = String(name || '').toLowerCase();
  const s = String(scultaScript || '').toLowerCase();
  if (!s) return false;
  if (NO_CONE_PLACEHOLDER_RE.test(n) && /\bcone\s*\(/.test(s)) {
    return true;
  }
  // Reject trivial single-primitive cone props regardless of name
  const lines = s.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 1 && /\bcone\s*\(/.test(lines[0])) {
    return true;
  }
  return false;
}
