// Shared cues: types, lighting presets (from the old Three engine, extended
// with the Drive locked-light starting values) and small math helpers.
export type V3 = [number, number, number];

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (v: number) => clamp(v, 0, 1);

export type LightPreset = {
  sun: string; sunI: number; sunPos: V3;
  hemiSky: string; hemiGround: string; hemiI: number; ambI: number;
  expo: number; cardLevel: number; rim: number; bloom: number;
};

export const LIGHT_PRESETS: Record<string, LightPreset> = {
  // dawn: low warm sun behind the houses (in-this-town main palette, adapted)
  dawn:      { sun: '#FFD9A8', sunI: 2.2,  sunPos: [8, 3.2, -14], hemiSky: '#8C9CFF', hemiGround: '#7A5A6E', hemiI: 0.75, ambI: 0.42, expo: 1.15, cardLevel: 1.25, rim: 1.4, bloom: 0.2 },
  morning:   { sun: '#fff1d6', sunI: 2.15, sunPos: [10, 16, 12],  hemiSky: '#cdeaff', hemiGround: '#cdbf9b', hemiI: 1.0,  ambI: 0.28, expo: 1.14, cardLevel: 1.3,  rim: 0.6, bloom: 0.16 },
  noon:      { sun: '#fff6e0', sunI: 2.3,  sunPos: [6, 26, 8],    hemiSky: '#cdeaff', hemiGround: '#cdbf9b', hemiI: 1.05, ambI: 0.3,  expo: 1.12, cardLevel: 1.3,  rim: 0,   bloom: 0.14 },
  afternoon: { sun: '#ffecca', sunI: 2.05, sunPos: [16, 18, 10],  hemiSky: '#cdeaff', hemiGround: '#c9b48f', hemiI: 0.95, ambI: 0.26, expo: 1.05, cardLevel: 1.25, rim: 0.8, bloom: 0.16 },
  dusk:      { sun: '#ffb37a', sunI: 1.55, sunPos: [18, 8, 12],   hemiSky: '#b8c4ea', hemiGround: '#a8896b', hemiI: 0.8,  ambI: 0.22, expo: 0.98, cardLevel: 1.25, rim: 1.2, bloom: 0.24 },
  night:     { sun: '#9cb8ff', sunI: 1.05, sunPos: [-10, 16, 10], hemiSky: '#5a6fae', hemiGround: '#2e2a3d', hemiI: 0.8,  ambI: 0.34, expo: 0.92, cardLevel: 1.08, rim: 0.7, bloom: 0.3 },
  space:     { sun: '#dbe8ff', sunI: 1.35, sunPos: [12, 20, 10],  hemiSky: '#7d94c9', hemiGround: '#3a3f5e', hemiI: 0.6,  ambI: 0.28, expo: 0.9,  cardLevel: 1.0,  rim: 0.6, bloom: 0.22 },
  redalert:  { sun: '#ff8a5b', sunI: 1.8,  sunPos: [10, 14, 10],  hemiSky: '#8a6a7a', hemiGround: '#4a2c26', hemiI: 0.75, ambI: 0.3,  expo: 0.97, cardLevel: 1.05, rim: 0.9, bloom: 0.26 },
};

export const presetOf = (name?: string): LightPreset => LIGHT_PRESETS[name || 'morning'] || LIGHT_PRESETS.morning;

export function sunDirOf(p: LightPreset): V3 {
  const [x, y, z] = p.sunPos;
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

// Depth-of-field aperture by shot type (Drive starting values).
export function apertureOf(camType?: string): number {
  switch (camType) {
    case 'close': return 15;
    case 'low': return 12;
    case 'orbit': case 'crashzoom': case 'whip': return 12;
    case 'medium': case 'two': case 'over': case 'dolly': case 'follow': return 11;
    case 'wide': case 'pullback': case 'pan': return 9;
    case 'top': return 10;
    default: return 11;
  }
}
