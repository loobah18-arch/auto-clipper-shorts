// Mapping from autoclipper cast defs (skin/shirt/pants/topKind/hairStyle/face)
// to Drive CharSpec fields (coat/trousers/hat/outfit/eyes/mouth/brow).
// Skin tone is preserved from the def (user choice: keep diverse tones).

export type MoodDef = {
  eyes: string; mouth: string; brow: number;
  headRot?: number; headDY?: number; look?: number; sweat?: boolean; tearDrops?: number;
};

export const MOODS: Record<string, MoodDef> = {
  smile:   { eyes: 'dot',   mouth: 'smile',    brow: 0.08 },
  grin:    { eyes: 'arc',   mouth: 'grin',     brow: -0.15, headRot: -0.06 },
  angry:   { eyes: 'half',  mouth: 'line',     brow: 0.65,  headRot: 0.03, headDY: 8 },
  shock:   { eyes: 'ring',  mouth: 'o',        brow: -0.5,  headDY: -6 },
  scared:  { eyes: 'ring',  mouth: 'o',        brow: -0.45 },
  sweat:   { eyes: 'dot',   mouth: 'squiggle', brow: -0.25, sweat: true },
  cry:     { eyes: 'shut',  mouth: 'squiggle', brow: -0.5,  headRot: 0.1, headDY: 10, tearDrops: 2 },
  flat:    { eyes: 'half',  mouth: 'line',     brow: 0.02 },
  deadpan: { eyes: 'half',  mouth: 'line',     brow: 0.05,  headRot: 0.14, headDY: 5 },
  intent:  { eyes: 'half',  mouth: 'line',     brow: 0.5,   look: 0.5 },
  puzzled: { eyes: 'dot',   mouth: 'squiggle', brow: -0.45, headRot: 0.2,  headDY: 7 },
  bored:   { eyes: 'line',  mouth: 'line',     brow: -0.1,  headRot: 0.16, headDY: 7 },
  smug:    { eyes: 'half',  mouth: 'smirk',    brow: 0.3,   headRot: -0.15, headDY: -4 },
  smirk:   { eyes: 'half',  mouth: 'smirk',    brow: 0.3,   headRot: -0.15, headDY: -4 },
  laugh:   { eyes: 'arc',   mouth: 'grin',     brow: -0.2,  headRot: -0.1 },
  worried: { eyes: 'dot',   mouth: 'squiggle', brow: -0.4 },
};

export const moodFor = (face?: string): MoodDef => MOODS[face || 'smile'] || MOODS.smile;

// autoclipper topKind/jacket -> Drive outfit name (custom hoodie/stripes/vest/tee
// branches live in draw.ts; undefined outfit = plain coat).
export function outfitFor(def: any): string | undefined {
  const tk = def?.topKind || (def?.jacket ? 'suit' : undefined);
  if (def?.jacket || tk === 'suit') return 'suit';
  if (tk === 'hoodie' || tk === 'stripes' || tk === 'vest' || tk === 'tee' || tk === 'uniform') return tk;
  return undefined;
}

// autoclipper hairStyle -> Drive hat + hairStyle fields.
export function hatFor(def: any): { hat?: string; hairStyle?: string } {
  switch (def?.hairStyle) {
    case 'cap': return { hat: 'cap' };
    case 'tophat': return { hat: 'top' };
    case 'beanie': return { hat: 'beanie' };
    case 'crown': return { hat: 'crown' };
    case 'hood': return { hat: 'hood' };
    case 'bun': return { hairStyle: 'bun' };
    case 'curly': return { hairStyle: 'curls' };
    case 'short': return { hairStyle: 'side' };
    case 'spiky': return { hat: 'spiky' };
    case 'mohawk': return { hat: 'mohawk' };
    case 'bob': return { hat: 'bob' };
    case 'headphones': return { hat: 'headphones' };
    case 'baby_curl': return { hat: 'baby_curl' };
    case 'headband': return { hat: 'headband' };
    default: return { hairStyle: 'side' };
  }
}

export function headShapeFor(def: any): string {
  const h = Number(def?.height) || 1;
  return h < 0.75 ? 'squircle' : 'egg';
}
