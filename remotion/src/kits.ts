// Stubbed film-specific kits from the Drive source painter (genie / civil-war /
// mongol / sea outfits and props). Autoclipper stories never set their spec
// fields, so every guard returns false / no-op and the core Drive painter in
// draw.ts runs unchanged. Replace a stub with the real kit file from
// references/source/src/ if a future story ever needs one.
type G = CanvasRenderingContext2D;

export const isKit = (_s: any): boolean => false;
export const kitTail = (_g: G, _s: any, _line: string) => {};
export const kitBody = (_g: G, _s: any, _line: string) => {};
export const kitHat = (_g: G, _s: any, _hx: number, _hy: number, _line: string, _headPath: () => void): boolean => false;
export const kitFace = (_g: G, _s: any, _ex: number[], _ey: number, _line: string) => {};
export const kitHands = (_g: G, _s: any, lx: number, ly: number, rx: number, ry: number, _line: string): [number, number, number, number] => [lx, ly, rx, ry];
export const kitProp = (_g: G, _p: string, _x: number, _y: number, _side: number, _line: string, _s: any): boolean => false;

export const isAcw = (_s: any): boolean => false;
export const acwBody = (_g: G, _s: any, _line: string) => {};
export const acwHat = (_g: G, _s: any, _hx: number, _hy: number, _line: string): boolean => false;
export const acwProp = (_g: G, _p: string, _x: number, _y: number, _side: number, _line: string, _s: any): boolean => false;

export const isDeel = (_s: any): boolean => false;
export const mongolSkirt = (_g: G, _s: any, _line: string) => {};
export const mongolBody = (_g: G, _s: any, _line: string) => {};
export const mongolOver = (_g: G, _s: any, _line: string) => {};
export const gutal = (_g: G, _b: any, _fx: number, _fy: number, _col: string, _line: string, _side: number) => {};
export const seatLeg = (_g: G, _s: any, _line: string, _dir: number) => {};
export const braids = (_g: G, _s: any, _hx: number, _hy: number, _line: string) => {};
export const chinBeard = (_g: G, _s: any, _hx: number, _hy: number, _hr: number, _line: string) => {};
export const mongolHat = (_g: G, _s: any, _hx: number, _hy: number, _line: string): boolean => false;
export const mongolProp = (_g: G, _p: string, _x: number, _y: number, _side: number, _line: string): boolean => false;

export const isSea = (_s: any): boolean => false;
export const seaBody = (_g: G, _s: any, _line: string) => {};
export const seaHat = (_g: G, _s: any, _hx: number, _hy: number, _line: string): boolean => false;
