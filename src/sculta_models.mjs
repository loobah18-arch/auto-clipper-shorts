// Sculta-Pipe 3D procedural .glb prop recipes + WASM compiler for Three.js.

export const SCULTA_PROP_RECIPES = {
  vault_door: `
pivot("base")
_frame = box(3.2, 0.55, 3.2, at=(0, 0, 1.6)) | bevel("all", 0.08) | cut(cyl(1.18, 0.9, axis=y, segs=32), at=(0, 0, 1.6))
frame = _frame | mat("steel_dark", color=(0.18, 0.22, 0.29), metallic=0.88, roughness=0.32)
door = cyl(1.12, 0.44, axis=y, segs=32, at=(0, 0, 1.6)) | bevel("all", 0.05) | mat("brushed_steel", color=(0.45, 0.52, 0.62), metallic=0.92, roughness=0.24)
hub = gear(10, module=0.055, h=0.14) | rot(90, 0, 0) | move(0, -0.26, 1.6) | mat("brass_wheel", color=(0.92, 0.72, 0.22), metallic=0.90, roughness=0.22)
`,
  badge: `
pivot("base")
shield = extrude2d([(-0.34, 0.42), (0.0, 0.52), (0.34, 0.42), (0.30, -0.20), (0.0, -0.52), (-0.30, -0.20)], -0.05, 0.05) | rot(90, 0, 0) | move(0, 0, 0.55) | bevel("all", 0.018) | mat("gold_badge", color=(0.98, 0.78, 0.16), metallic=0.92, roughness=0.20)
crest = cyl(0.16, 0.13, axis=y, segs=24, at=(0, 0, 0.55)) | mat("enamel_blue", color=(0.11, 0.26, 0.58), metallic=0.35, roughness=0.35)
`,
  watch: `
pivot("base")
strap = box(0.24, 0.08, 0.92, at=(0, 0, 0.46)) | bevel("all", 0.02) | mat("leather", color=(0.38, 0.22, 0.12), metallic=0.05, roughness=0.75)
case_ring = torus(0.22, 0.05, segs=24) | rot(90, 0, 0) | move(0, -0.03, 0.46) | mat("gold_trim", color=(0.95, 0.76, 0.20), metallic=0.92, roughness=0.18)
dial = cyl(0.19, 0.07, axis=y, segs=24, at=(0, -0.02, 0.46)) | mat("cream_dial", color=(0.96, 0.94, 0.86), metallic=0.1, roughness=0.4)
`,
  flashlight: `
pivot("base")
body = cyl(0.10, 0.52, axis=y, segs=20, at=(0, 0, 0.14)) | bevel("all", 0.02) | mat("anodized", color=(0.14, 0.18, 0.24), metallic=0.65, roughness=0.42)
head = cone(0.10, 0.16, 0.18, segs=20) | rot(-90, 0, 0) | move(0, 0.34, 0.14) | mat("brass_head", color=(0.92, 0.65, 0.16), metallic=0.85, roughness=0.25)
lens = cyl(0.13, 0.04, axis=y, segs=20, at=(0, 0.43, 0.14)) | mat("glow_lens", color=(1.0, 0.95, 0.65), emissive=(1.0, 0.92, 0.50), emissive_strength=1.4, roughness=0.15)
`,
  walkie_talkie: `
pivot("base")
chassis = box(0.24, 0.13, 0.46, at=(0, 0, 0.25)) | bevel("all", 0.025) | mat("radio_body", color=(0.12, 0.16, 0.22), metallic=0.25, roughness=0.65)
antenna = cyl(0.022, 0.30, segs=12, at=(0.07, 0, 0.62)) | mat("ant_steel", color=(0.35, 0.40, 0.48), metallic=0.8, roughness=0.35)
screen = box(0.16, 0.03, 0.14, at=(0, -0.068, 0.34)) | mat("tx_glow", color=(0.15, 0.85, 0.45), emissive=(0.15, 0.9, 0.45), emissive_strength=1.1, roughness=0.25)
`,
  magnifying_glass: `
pivot("base")
handle = cyl(0.048, 0.38, segs=16, at=(0, 0, 0.19)) | bevel("all", 0.015) | mat("walnut", color=(0.34, 0.20, 0.12), metallic=0.05, roughness=0.72)
rim = torus(0.23, 0.042, segs=24) | rot(90, 0, 0) | move(0, 0, 0.58) | mat("brass_rim", color=(0.92, 0.74, 0.22), metallic=0.92, roughness=0.20)
glass = cyl(0.20, 0.03, axis=y, segs=24, at=(0, 0, 0.58)) | mat("optic_glass", color=(0.70, 0.90, 1.0), transmission=0.55, roughness=0.08, ior=1.5)
`,
  key: `
pivot("base")
bow = torus(0.16, 0.045, segs=20) | rot(90, 0, 0) | move(0, 0, 0.22) | mat("gold_key", color=(0.98, 0.78, 0.18), metallic=0.94, roughness=0.20)
blade = box(0.06, 0.46, 0.07, at=(0, 0.36, 0.22)) | bevel("all", 0.01) | mat("gold_key2", color=(0.98, 0.78, 0.18), metallic=0.94, roughness=0.20)
teeth = box(0.06, 0.18, 0.09, at=(0, 0.48, 0.15)) | mat("gold_key3", color=(0.98, 0.78, 0.18), metallic=0.94, roughness=0.20)
`,
  diamond: `
pivot("base")
crown_cone = cone(0.32, 0.18, 0.18, segs=6) | move(0, 0, 0.46) | mat("gem_top", color=(0.24, 0.78, 0.98), emissive=(0.15, 0.55, 0.90), emissive_strength=0.65, metallic=0.2, roughness=0.08)
pavilion = cone(0.02, 0.32, 0.34, segs=6) | move(0, 0, 0.20) | mat("gem_bot", color=(0.18, 0.68, 0.95), emissive=(0.12, 0.45, 0.85), emissive_strength=0.55, metallic=0.2, roughness=0.10)
`,
  handcuffs: `
pivot("base")
cuff_l = torus(0.16, 0.036, segs=20) | rot(90, 0, 0) | move(-0.22, 0, 0.22) | mat("steel_l", color=(0.78, 0.82, 0.88), metallic=0.92, roughness=0.22)
cuff_r = torus(0.16, 0.036, segs=20) | rot(90, 0, 0) | move(0.22, 0, 0.22) | mat("steel_r", color=(0.78, 0.82, 0.88), metallic=0.92, roughness=0.22)
link_bar = box(0.16, 0.04, 0.04, at=(0, 0, 0.22)) | bevel("all", 0.01) | mat("chain", color=(0.65, 0.70, 0.78), metallic=0.88, roughness=0.28)
`,
  briefcase: `
pivot("base")
shell_case = box(0.76, 0.24, 0.54, at=(0, 0, 0.29)) | bevel("all", 0.04) | mat("dark_leather", color=(0.26, 0.15, 0.09), metallic=0.08, roughness=0.68)
handle = arc_tube(center=(0, 0, 0.56), rx=0.14, rz=0.10, start=0, end=180, r=0.028) | mat("handle_steel", color=(0.75, 0.78, 0.84), metallic=0.9, roughness=0.25)
latch = box(0.09, 0.26, 0.07, at=[(-0.20, 0, 0.44), (0.20, 0, 0.44)]) | mat("brass_latch", color=(0.94, 0.76, 0.22), metallic=0.92, roughness=0.2)
`,
  evidence_file: `
pivot("base")
folder = box(0.48, 0.08, 0.62, at=(0, 0, 0.31)) | bevel("all", 0.015) | mat("kraft", color=(0.82, 0.54, 0.22), metallic=0.05, roughness=0.82)
paper = box(0.40, 0.095, 0.52, at=(0.02, 0, 0.33)) | mat("sheets", color=(0.96, 0.95, 0.90), metallic=0.02, roughness=0.85)
stamp = box(0.24, 0.11, 0.09, at=(0, 0, 0.42)) | mat("classified_red", color=(0.86, 0.16, 0.16), emissive=(0.55, 0.06, 0.06), emissive_strength=0.45, roughness=0.5)
`,
  spoon: `
pivot("base")
handle = box(0.06, 0.46, 0.03, at=(0, 0.22, 0.12)) | bevel("all", 0.008) | mat("silver", color=(0.80, 0.84, 0.88), metallic=0.92, roughness=0.24)
bowl = sphere(0.09, segs=16) | scale(0.9, 1.35, 0.45) | move(0, 0.48, 0.12) | mat("silver_bowl", color=(0.82, 0.86, 0.90), metallic=0.92, roughness=0.22)
`,
  painting: `
pivot("base")
_outer = box(1.05, 0.10, 1.25, at=(0, 0, 0.65)) | bevel("all", 0.03)
frame = _outer | cut(box(0.82, 0.14, 1.02, at=(0, 0, 0.65))) | mat("gilt_gold", color=(0.88, 0.68, 0.18), metallic=0.88, roughness=0.26)
backboard = box(0.84, 0.04, 1.04, at=(0, 0.02, 0.65)) | mat("dark_canvas", color=(0.12, 0.14, 0.20), roughness=0.85)
`,
  note: `
pivot("base")
page = box(0.42, 0.03, 0.54, at=(0, 0, 0.28)) | bevel("all", 0.008) | mat("parchment", color=(0.96, 0.90, 0.72), roughness=0.85)
seal = box(0.28, 0.04, 0.06, at=(0, 0, 0.40)) | mat("ink_red", color=(0.78, 0.14, 0.14), roughness=0.5)
`,
};

export function resolveScultaPropKey(rawName = '', line = '') {
  const n = String(rawName).toLowerCase();
  const l = String(line).toLowerCase();
  if (SCULTA_PROP_RECIPES[n]) return n;
  if (/badge|shield/.test(n) || /\bbadge\b/.test(l)) return 'badge';
  if (/watch/.test(n) || /\b(watch|wristwatch)\b/.test(l)) return 'watch';
  if (/spoon/.test(n) || /\bspoon\b/.test(l)) return 'spoon';
  if (/paint|canvas|frame|art/.test(n) || /\b(painting|paintings|canvas)\b/.test(l)) return 'painting';
  if (/note|cipher|letter|poem/.test(n) || /\b(cipher|note|letter|poem)\b/.test(l)) return 'note';
  if (/radio|walkie/.test(n) || /\b(walkie|radio)\b/.test(l)) return 'walkie_talkie';
  if (/vault/.test(n)) return 'vault_door';
  if (/diamond|gem|jewel/.test(n)) return 'diamond';
  if (/flash/.test(n)) return 'flashlight';
  if (/magnify/.test(n)) return 'magnifying_glass';
  if (/cuff/.test(n)) return 'handcuffs';
  if (/briefcase|bag/.test(n)) return 'briefcase';
  if (/key/.test(n)) return 'key';
  if (/custom_|clue/.test(n)) return 'evidence_file';
  return '';
}

export async function buildScultaAssetsForStory(story = {}) {
  let exportMesh;
  try {
    ({ exportMesh } = await import('sculta-3d'));
  } catch {
    return {};
  }

  const wanted = new Map();
  for (const sh of story.shots || []) {
    for (const [rawName, p] of Object.entries(sh.props || {})) {
      if (!p || p.show === false) continue;
      const key = resolveScultaPropKey(rawName, sh.line || '');
      if (key && SCULTA_PROP_RECIPES[key] && !wanted.has(rawName)) {
        wanted.set(rawName, SCULTA_PROP_RECIPES[key]);
      }
    }
  }

  const assets = {};
  const t0 = Date.now();
  for (const [propName, script] of wanted.entries()) {
    try {
      const bytes = await exportMesh(script, 'glb', { scene: true, strict: true });
      assets[propName] = Buffer.from(bytes).toString('base64');
    } catch {
      try {
        const bytes = await exportMesh(script, 'glb', { scene: true, strict: false });
        assets[propName] = Buffer.from(bytes).toString('base64');
      } catch (err) {
        console.warn(`[sculta] skipped ${propName}: ${err.message}`);
      }
    }
  }
  const count = Object.keys(assets).length;
  if (count > 0) {
    console.log(`[sculta] compiled ${count} PBR 3D GLB assets (${Date.now() - t0}ms): ${Object.keys(assets).join(', ')}`);
  }
  return assets;
}
