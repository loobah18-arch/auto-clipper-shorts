// Stateful Sculta-Pipe 3D modeling, studio PNG cutaway rendering, & craftsmanship linter for Three.js.

export const SCULTA_PROP_RECIPES = {
  // --- Core Crime & Investigation Props ---
  vault_door: `
_frame = box(3.2, 0.55, 3.2, at=(0, 0, 1.6)) | bevel("all", 0.08) | cut(cyl(1.18, 0.9, axis=y, segs=32), at=(0, 0, 1.6))
frame = _frame | mat("vd_steel", color=(0.18, 0.22, 0.29), metallic=0.88, roughness=0.32)
door = cyl(1.12, 0.44, axis=y, segs=32, at=(0, 0, 1.6)) | bevel("all", 0.05) | mat("vd_door", color=(0.48, 0.55, 0.64), metallic=0.92, roughness=0.22)
hub = gear(10, module=0.055, h=0.14) | rot(90, 0, 0) | move(0, -0.26, 1.6) | mat("vd_gear", color=(0.92, 0.72, 0.22), metallic=0.90, roughness=0.22)
wheel = torus(0.42, 0.05, segs=24) | rot(90, 0, 0) | move(0, -0.34, 1.6) | mat("vd_wheel", color=(0.96, 0.76, 0.24), metallic=0.92, roughness=0.18)
bolts = cyl(0.05, 0.08, axis=y, segs=10) | rot(0, 0, 0) | pattern_radial(8, r=0.94, axis=y) | move(0, -0.22, 1.6) | mat("vd_bolts", color=(0.75, 0.80, 0.86), metallic=0.9, roughness=0.25)
`,
  badge: `
shield = extrude2d([(-0.34, 0.42), (0.0, 0.52), (0.34, 0.42), (0.30, -0.20), (0.0, -0.52), (-0.30, -0.20)], -0.05, 0.05) | rot(90, 0, 0) | move(0, 0, 0.55) | bevel("all", 0.018) | mat("bg_gold", color=(0.98, 0.78, 0.16), metallic=0.92, roughness=0.20)
crest = cyl(0.16, 0.13, axis=y, segs=24, at=(0, 0, 0.55)) | mat("bg_enamel", color=(0.11, 0.26, 0.58), metallic=0.35, roughness=0.35)
star = gear(5, module=0.024, h=0.15) | rot(90, 0, 0) | move(0, -0.02, 0.55) | mat("bg_star", color=(0.99, 0.88, 0.35), metallic=0.95, roughness=0.16)
`,
  watch: `
strap = box(0.24, 0.08, 0.92, at=(0, 0, 0.46)) | bevel("all", 0.02) | mat("wt_leather", color=(0.36, 0.20, 0.11), metallic=0.05, roughness=0.75)
case_ring = torus(0.22, 0.05, segs=24) | rot(90, 0, 0) | move(0, -0.03, 0.46) | mat("wt_gold", color=(0.95, 0.76, 0.20), metallic=0.92, roughness=0.18)
dial = cyl(0.19, 0.07, axis=y, segs=24, at=(0, -0.02, 0.46)) | mat("wt_dial", color=(0.96, 0.94, 0.86), metallic=0.1, roughness=0.4)
crown_knob = cyl(0.04, 0.08, axis=x, segs=12, at=(0.24, -0.03, 0.46)) | mat("wt_crown", color=(0.95, 0.76, 0.20), metallic=0.92, roughness=0.2)
`,
  flashlight: `
body = cyl(0.10, 0.52, axis=y, segs=20, at=(0, 0, 0.14)) | bevel("all", 0.02) | mat("fl_body", color=(0.14, 0.18, 0.24), metallic=0.65, roughness=0.42)
grip = pipe(0.11, 0.09, 0.26) | rot(90, 0, 0) | move(0, -0.08, 0.14) | mat("fl_grip", color=(0.08, 0.10, 0.14), metallic=0.2, roughness=0.8)
head = cone(0.10, 0.16, 0.18, segs=20) | rot(-90, 0, 0) | move(0, 0.34, 0.14) | mat("fl_brass", color=(0.92, 0.65, 0.16), metallic=0.85, roughness=0.25)
lens = cyl(0.13, 0.04, axis=y, segs=20, at=(0, 0.43, 0.14)) | mat("fl_glow", color=(1.0, 0.95, 0.65), emissive=(1.0, 0.92, 0.50), emissive_strength=1.4, roughness=0.15)
`,
  walkie_talkie: `
chassis = box(0.24, 0.13, 0.46, at=(0, 0, 0.25)) | bevel("all", 0.025) | mat("wk_body", color=(0.12, 0.16, 0.22), metallic=0.25, roughness=0.65)
antenna = cyl(0.022, 0.32, segs=12, at=(0.07, 0, 0.62)) | mat("wk_ant", color=(0.35, 0.40, 0.48), metallic=0.8, roughness=0.35)
screen = box(0.16, 0.03, 0.14, at=(0, -0.068, 0.34)) | mat("wk_glow", color=(0.15, 0.85, 0.45), emissive=(0.15, 0.9, 0.45), emissive_strength=1.2, roughness=0.25)
grill = box(0.15, 0.02, 0.02, at=(0, -0.068, 0.14)) | pattern_linear(3, step=(0, 0, 0.04)) | mat("wk_grill", color=(0.04, 0.05, 0.08), roughness=0.8)
`,
  magnifying_glass: `
handle = cyl(0.048, 0.38, segs=16, at=(0, 0, 0.19)) | bevel("all", 0.015) | mat("mg_walnut", color=(0.34, 0.20, 0.12), metallic=0.05, roughness=0.72)
ferrule = cyl(0.054, 0.07, segs=16, at=(0, 0, 0.36)) | mat("mg_collar", color=(0.92, 0.74, 0.22), metallic=0.92, roughness=0.22)
rim = torus(0.23, 0.042, segs=24) | rot(90, 0, 0) | move(0, 0, 0.58) | mat("mg_brass", color=(0.92, 0.74, 0.22), metallic=0.92, roughness=0.20)
glass = cyl(0.20, 0.03, axis=y, segs=24, at=(0, 0, 0.58)) | mat("mg_glass", color=(0.72, 0.92, 1.0), transmission=0.65, roughness=0.06, ior=1.5)
`,
  key: `
bow = torus(0.16, 0.045, segs=20) | rot(90, 0, 0) | move(0, 0, 0.22) | mat("ky_gold1", color=(0.98, 0.78, 0.18), metallic=0.94, roughness=0.20)
blade = box(0.06, 0.46, 0.07, at=(0, 0.36, 0.22)) | bevel("all", 0.01) | mat("ky_gold2", color=(0.98, 0.78, 0.18), metallic=0.94, roughness=0.20)
teeth = box(0.055, 0.06, 0.09, at=(0, 0.40, 0.15)) | pattern_linear(3, step=(0, 0.08, 0)) | mat("ky_gold3", color=(0.98, 0.78, 0.18), metallic=0.94, roughness=0.20)
`,
  diamond: `
crown_cone = cone(0.32, 0.18, 0.18, segs=8) | move(0, 0, 0.46) | mat("dm_top", color=(0.28, 0.84, 0.99), emissive=(0.15, 0.55, 0.90), emissive_strength=0.65, metallic=0.2, roughness=0.06, transmission=0.35, ior=2.4)
pavilion = cone(0.02, 0.32, 0.34, segs=8) | move(0, 0, 0.20) | mat("dm_bot", color=(0.18, 0.68, 0.95), emissive=(0.12, 0.45, 0.85), emissive_strength=0.55, metallic=0.2, roughness=0.08)
`,
  handcuffs: `
cuff_l = torus(0.16, 0.036, segs=20) | rot(90, 0, 0) | move(-0.22, 0, 0.22) | mat("hc_steel1", color=(0.78, 0.82, 0.88), metallic=0.92, roughness=0.22)
cuff_r = torus(0.16, 0.036, segs=20) | rot(90, 0, 0) | move(0.22, 0, 0.22) | mat("hc_steel2", color=(0.78, 0.82, 0.88), metallic=0.92, roughness=0.22)
chain_1 = torus(0.05, 0.015, segs=12) | move(-0.04, 0, 0.22) | mat("hc_chain1", color=(0.65, 0.70, 0.78), metallic=0.88, roughness=0.28)
chain_2 = torus(0.05, 0.015, segs=12) | rot(90, 0, 0) | move(0.04, 0, 0.22) | mat("hc_chain2", color=(0.65, 0.70, 0.78), metallic=0.88, roughness=0.28)
`,
  briefcase: `
shell_case = box(0.76, 0.24, 0.54, at=(0, 0, 0.29)) | bevel("all", 0.04) | mat("bc_leather", color=(0.26, 0.15, 0.09), metallic=0.08, roughness=0.68)
handle = arc_tube(center=(0, 0, 0.56), rx=0.14, rz=0.10, start=0, end=180, r=0.028) | mat("bc_handle", color=(0.75, 0.78, 0.84), metallic=0.9, roughness=0.25)
latch = box(0.09, 0.26, 0.07, at=[(-0.20, 0, 0.44), (0.20, 0, 0.44)]) | mat("bc_brass", color=(0.94, 0.76, 0.22), metallic=0.92, roughness=0.2)
`,
  evidence_file: `
folder = box(0.48, 0.08, 0.62, at=(0, 0, 0.31)) | bevel("all", 0.015) | mat("ef_kraft", color=(0.82, 0.54, 0.22), metallic=0.05, roughness=0.82)
paper = box(0.40, 0.095, 0.52, at=(0.02, 0, 0.33)) | mat("ef_sheets", color=(0.96, 0.95, 0.90), metallic=0.02, roughness=0.85)
stamp = box(0.28, 0.11, 0.10, at=(0, 0, 0.42)) | mat("ef_red", color=(0.86, 0.16, 0.16), emissive=(0.55, 0.06, 0.06), emissive_strength=0.45, roughness=0.5)
case_txt = text3d("CASE", height=0.065, depth=0.02) | rot(90, 0, 0) | move(-0.11, -0.055, 0.39) | mat("ef_txt", color=(0.98, 0.96, 0.90), roughness=0.3)
`,
  spoon: `
handle = tube([(0, -0.08, 0.12), (0, 0.12, 0.14), (0, 0.36, 0.12)], r=0.028) | mat("sp_silver1", color=(0.80, 0.84, 0.88), metallic=0.92, roughness=0.24)
bowl = sphere(0.09, segs=16) | scale(0.9, 1.35, 0.42) | move(0, 0.46, 0.10) | mat("sp_silver2", color=(0.82, 0.86, 0.90), metallic=0.92, roughness=0.20)
`,
  painting: `
_outer = box(1.05, 0.10, 1.25, at=(0, 0, 0.65)) | bevel("all", 0.03)
frame = _outer | cut(box(0.82, 0.14, 1.02, at=(0, 0, 0.65))) | mat("pt_gold", color=(0.88, 0.68, 0.18), metallic=0.88, roughness=0.26)
backboard = box(0.84, 0.04, 1.04, at=(0, 0.02, 0.65)) | mat("pt_canvas", color=(0.12, 0.16, 0.26), roughness=0.85)
accent = box(0.32, 0.05, 0.38, at=(-0.12, 0.01, 0.72)) | mat("pt_art", color=(0.92, 0.56, 0.18), roughness=0.7)
`,
  note: `
page = sheet([[(-0.21, -0.01, 0.02), (0, 0.02, 0.02), (0.21, -0.01, 0.02)], [(-0.21, 0.01, 0.28), (0, -0.02, 0.28), (0.21, 0.01, 0.28)], [(-0.21, -0.01, 0.54), (0, 0.03, 0.54), (0.21, -0.01, 0.54)]], t=0.025) | mat("nt_paper", color=(0.96, 0.90, 0.72), roughness=0.85)
seal = cyl(0.06, 0.03, axis=y, segs=16, at=(0, -0.015, 0.14)) | mat("nt_wax", color=(0.78, 0.14, 0.14), roughness=0.45)
`,
  cctv: `
mount = tube([(0, 0.28, 0.25), (0, 0.05, 0.28), (0, -0.02, 0.32)], r=0.035) | mat("cc_arm", color=(0.24, 0.28, 0.34), metallic=0.8, roughness=0.4)
housing = box(0.28, 0.52, 0.22, at=(0, -0.06, 0.34)) | bevel("all", 0.03) | mat("cc_body", color=(0.88, 0.90, 0.94), metallic=0.35, roughness=0.4)
lens_ring = cyl(0.08, 0.09, axis=y, segs=18, at=(0, -0.34, 0.33)) | mat("cc_ring", color=(0.10, 0.12, 0.16), metallic=0.8, roughness=0.3)
lens_glass = cyl(0.06, 0.04, axis=y, segs=16, at=(0, -0.37, 0.33)) | mat("cc_lens", color=(0.2, 0.75, 0.95), emissive=(0.1, 0.55, 0.9), emissive_strength=0.9, roughness=0.1)
led = sphere(0.026, segs=10) | move(0.08, -0.33, 0.40) | mat("cc_red", color=(0.95, 0.15, 0.15), emissive=(1.0, 0.1, 0.1), emissive_strength=1.8)
`,
  money_stack: `
slab = box(0.92, 0.52, 0.42, at=(0, 0, 0.21)) | bevel("all", 0.03) | mat("mn_green", color=(0.26, 0.66, 0.35), roughness=0.75)
band = box(0.24, 0.54, 0.44, at=(0, 0, 0.21)) | bevel("all", 0.01) | mat("mn_gold", color=(0.95, 0.75, 0.20), metallic=0.65, roughness=0.3)
sign_s = text3d("100", height=0.14, depth=0.03) | move(-0.11, -0.06, 0.43) | mat("mn_ink", color=(0.10, 0.32, 0.14), roughness=0.6)
`,
  police_car: `
hull = box(2.05, 3.9, 0.74, at=(0, 0, 0.58)) | bevel("all", 0.08) | mat("pc_black", color=(0.08, 0.11, 0.17), metallic=0.35, roughness=0.35)
doors = box(2.09, 1.45, 0.68, at=(0, 0.05, 0.59)) | bevel("all", 0.04) | mat("pc_white", color=(0.96, 0.97, 0.99), roughness=0.35)
cabin = box(1.78, 1.95, 0.62, at=(0, 0.15, 1.24)) | bevel("all", 0.08) | mat("pc_roof", color=(0.96, 0.97, 0.99), roughness=0.35)
glass = box(1.62, 2.00, 0.40, at=(0, 0.15, 1.24)) | mat("pc_glass", color=(0.45, 0.80, 0.98), metallic=0.2, roughness=0.1, transmission=0.4, ior=1.5)
bar_r = box(0.55, 0.26, 0.16, at=(-0.34, 0.15, 1.63)) | bevel("all", 0.02) | mat("pc_red", color=(0.96, 0.22, 0.22), emissive=(1.0, 0.15, 0.15), emissive_strength=1.5)
bar_b = box(0.55, 0.26, 0.16, at=(0.34, 0.15, 1.63)) | bevel("all", 0.02) | mat("pc_blue", color=(0.22, 0.52, 0.98), emissive=(0.15, 0.45, 1.0), emissive_strength=1.5)
w1 = cyl(0.38, 0.26, axis=x, segs=18, at=(-0.96, -1.22, 0.38)) | bevel("all", 0.04) | mat("pc_t1", color=(0.12, 0.14, 0.17), roughness=0.85)
w2 = cyl(0.38, 0.26, axis=x, segs=18, at=(0.96, -1.22, 0.38)) | bevel("all", 0.04) | mat("pc_t2", color=(0.12, 0.14, 0.17), roughness=0.85)
w3 = cyl(0.38, 0.26, axis=x, segs=18, at=(-0.96, 1.22, 0.38)) | bevel("all", 0.04) | mat("pc_t3", color=(0.12, 0.14, 0.17), roughness=0.85)
w4 = cyl(0.38, 0.26, axis=x, segs=18, at=(0.96, 1.22, 0.38)) | bevel("all", 0.04) | mat("pc_t4", color=(0.12, 0.14, 0.17), roughness=0.85)
tag = text3d("911", height=0.28, depth=0.05) | rot(90, 0, -90) | move(1.06, -0.25, 0.46) | mat("pc_tag", color=(0.95, 0.78, 0.20), metallic=0.8)
`,
  car: `
body = box(1.98, 3.7, 0.72, at=(0, 0, 0.56)) | bevel("all", 0.10) | mat("cr_paint", color=(0.88, 0.24, 0.26), metallic=0.45, roughness=0.30)
cabin = box(1.70, 1.9, 0.62, at=(0, 0.12, 1.20)) | bevel("all", 0.09) | mat("cr_top", color=(0.92, 0.94, 0.96), roughness=0.32)
windshield = box(1.54, 1.94, 0.38, at=(0, 0.12, 1.20)) | mat("cr_glass", color=(0.48, 0.82, 0.98), roughness=0.1, transmission=0.45, ior=1.5)
lights = box(0.34, 0.12, 0.14, at=[(-0.62, -1.84, 0.58), (0.62, -1.84, 0.58)]) | mat("cr_glow", color=(1.0, 0.95, 0.65), emissive=(1.0, 0.92, 0.5), emissive_strength=1.4)
wheels = cyl(0.37, 0.25, axis=x, segs=18, at=[(-0.94, -1.16, 0.37), (0.94, -1.16, 0.37), (-0.94, 1.16, 0.37), (0.94, 1.16, 0.37)]) | bevel("all", 0.03) | mat("cr_tire", color=(0.12, 0.14, 0.18), roughness=0.85)
`,
  van: `
body = box(2.1, 4.1, 1.45, at=(0, 0, 1.05)) | bevel("all", 0.10) | mat("vn_hull", color=(0.10, 0.12, 0.16), metallic=0.45, roughness=0.38)
glass = box(1.88, 0.22, 0.52, at=(0, -1.96, 1.32)) | mat("vn_glass", color=(0.35, 0.60, 0.78), roughness=0.12, transmission=0.4, ior=1.5)
bumper = box(2.14, 0.24, 0.22, at=(0, -2.02, 0.42)) | bevel("all", 0.03) | mat("vn_chrome", color=(0.70, 0.74, 0.80), metallic=0.88, roughness=0.25)
wheels = cyl(0.40, 0.28, axis=x, segs=18, at=[(-0.98, -1.35, 0.40), (0.98, -1.35, 0.40), (-0.98, 1.35, 0.40), (0.98, 1.35, 0.40)]) | mat("vn_tire", color=(0.12, 0.13, 0.16), roughness=0.85)
`,
  caution_tape: `
posts = cone(0.24, 0.10, 1.1, segs=12) | move(0, 0, 0.55) | pattern_linear(2, step=(2.2, 0, 0)) | move(-1.1, 0, 0) | mat("ct_cone", color=(0.95, 0.52, 0.10), roughness=0.45)
banner = box(2.3, 0.04, 0.24, at=(0, 0, 0.94)) | mat("ct_yellow", color=(0.98, 0.82, 0.12), emissive=(0.6, 0.48, 0.05), emissive_strength=0.35, roughness=0.4)
stripes = box(0.18, 0.05, 0.25, at=[(-0.7, 0, 0.94), (-0.2, 0, 0.94), (0.3, 0, 0.94), (0.8, 0, 0.94)]) | mat("ct_black", color=(0.08, 0.09, 0.12), roughness=0.7)
`,
  spotlight: `
tripod = cyl(0.14, 0.95, segs=10, at=(0, 0, 0.48)) | mat("sl_stand", color=(0.24, 0.28, 0.34), metallic=0.75, roughness=0.4)
hood = cyl(0.28, 0.42, axis=y, segs=20, at=(0, 0, 1.18)) | bevel("all", 0.03) | mat("sl_hood", color=(0.14, 0.17, 0.22), metallic=0.65, roughness=0.38)
bulb = cyl(0.23, 0.05, axis=y, segs=20, at=(0, -0.21, 1.18)) | mat("sl_glow", color=(1.0, 0.97, 0.72), emissive=(1.0, 0.95, 0.6), emissive_strength=1.6)
`,
  phone: `
slab = box(0.44, 0.07, 0.86, at=(0, 0, 0.43)) | bevel("all", 0.025) | mat("ph_body", color=(0.12, 0.16, 0.22), metallic=0.7, roughness=0.28)
screen = box(0.36, 0.02, 0.72, at=(0, -0.038, 0.44)) | mat("ph_glow", color=(0.35, 0.65, 0.98), emissive=(0.25, 0.55, 0.95), emissive_strength=1.1, roughness=0.15)
`,
  laptop: `
base = box(0.76, 0.54, 0.05, at=(0, 0, 0.025)) | bevel("all", 0.015) | mat("lp_alu1", color=(0.76, 0.80, 0.86), metallic=0.85, roughness=0.28)
lid = box(0.76, 0.05, 0.52) | bevel("all", 0.015) | rot(-18, 0, 0) | move(0, 0.25, 0.30) | mat("lp_alu2", color=(0.76, 0.80, 0.86), metallic=0.85, roughness=0.28)
panel = box(0.66, 0.02, 0.42) | rot(-18, 0, 0) | move(0, 0.22, 0.30) | mat("lp_glow", color=(0.25, 0.72, 0.98), emissive=(0.18, 0.65, 0.98), emissive_strength=1.2)
`,
  crowbar: `
shaft = arc_tube(center=(0, 0, 0.48), rx=0.10, rz=0.12, start=0, end=180, r=0.035) | rot(90, 0, 0) | mat("cb_iron1", color=(0.68, 0.16, 0.16), metallic=0.65, roughness=0.38)
rod = cyl(0.035, 0.52, segs=12, at=(0.10, 0, 0.24)) | mat("cb_iron2", color=(0.75, 0.20, 0.20), metallic=0.65, roughness=0.35)
tip = box(0.08, 0.12, 0.02, at=(-0.12, 0, 0.44)) | bevel("all", 0.006) | mat("cb_steel", color=(0.82, 0.85, 0.88), metallic=0.9, roughness=0.22)
`,
  clock: `
casing = torus(0.62, 0.08, segs=24) | rot(90, 0, 0) | move(0, 0, 0.70) | mat("cl_rim", color=(0.18, 0.20, 0.26), metallic=0.6, roughness=0.35)
face = cyl(0.58, 0.12, axis=y, segs=24, at=(0, 0.02, 0.70)) | mat("cl_face", color=(0.98, 0.96, 0.90), roughness=0.5)
ticks = box(0.04, 0.04, 0.09) | pattern_radial(12, r=0.48, axis=y) | move(0, -0.05, 0.70) | mat("cl_ticks", color=(0.15, 0.16, 0.20), roughness=0.4)
hands = box(0.05, 0.05, 0.34, at=(0, -0.07, 0.82)) | add(box(0.28, 0.05, 0.05, at=(0.12, -0.07, 0.70))) | mat("cl_hand", color=(0.90, 0.25, 0.25), roughness=0.4)
`,
  stopwatch: `
case_s = cyl(0.58, 0.20, axis=y, segs=24, at=(0, 0, 0.68)) | bevel("all", 0.04) | mat("sw_steel", color=(0.24, 0.28, 0.34), metallic=0.88, roughness=0.25)
dial = cyl(0.49, 0.22, axis=y, segs=24, at=(0, 0, 0.68)) | mat("sw_face", color=(0.97, 0.98, 0.99), roughness=0.4)
crown = cyl(0.10, 0.18, segs=14, at=(0, 0, 1.34)) | mat("sw_gold", color=(0.95, 0.65, 0.14), metallic=0.9, roughness=0.2)
ring = torus(0.14, 0.03, segs=16) | rot(90, 0, 0) | move(0, 0, 1.48) | mat("sw_ring", color=(0.95, 0.65, 0.14), metallic=0.9, roughness=0.2)
`,
  uniform: `
coat = box(0.76, 0.42, 0.96, at=(0, 0, 0.50)) | bevel("all", 0.05) | mat("uf_navy", color=(0.12, 0.20, 0.44), roughness=0.78)
collar = box(0.56, 0.45, 0.18, at=(0, 0, 0.94)) | bevel("all", 0.02) | mat("uf_trim", color=(0.95, 0.78, 0.20), metallic=0.45, roughness=0.4)
buttons = sphere(0.038, segs=10) | move(0, -0.22, 0.28) | pattern_linear(3, step=(0, 0, 0.22)) | mat("uf_btn", color=(0.96, 0.80, 0.22), metallic=0.9, roughness=0.2)
`,
  rope: `
coil = thread(0.28, 0.38, 0.12, 4) | mat("rp_hemp", color=(0.78, 0.60, 0.34), roughness=0.9)
loop = torus(0.32, 0.05, segs=20) | move(0, 0, 0.48) | mat("rp_knot", color=(0.76, 0.58, 0.32), roughness=0.9)
`,
  chest: `
base = box(1.18, 0.86, 0.70, at=(0, 0, 0.35)) | bevel(vertical, 0.04) | shell(0.06, open_top=true) | mat("ch_wood", color=(0.68, 0.44, 0.20), roughness=0.72)
lid = box(1.22, 0.90, 0.22, at=(0, 0, 0.78)) | bevel("all", 0.05) | mat("ch_gold", color=(0.94, 0.74, 0.22), metallic=0.88, roughness=0.24)
`,
  cage: `
frame_b = box(2.1, 2.1, 0.10, at=(0, 0, 0.05)) | mat("cg_steel1", color=(0.22, 0.25, 0.30), metallic=0.8, roughness=0.4)
frame_t = box(2.1, 2.1, 0.10, at=(0, 0, 2.75)) | mat("cg_steel2", color=(0.22, 0.25, 0.30), metallic=0.8, roughness=0.4)
bars_f = cyl(0.04, 2.68, segs=10, at=(-0.9, -0.95, 1.40)) | pattern_linear(4, step=(0.6, 0, 0)) | mat("cg_steel3", color=(0.30, 0.34, 0.40), metallic=0.85, roughness=0.32)
bars_b = cyl(0.04, 2.68, segs=10, at=(-0.9, 0.95, 1.40)) | pattern_linear(4, step=(0.6, 0, 0)) | mat("cg_steel4", color=(0.30, 0.34, 0.40), metallic=0.85, roughness=0.32)
`,
  crown: `
band = pipe(0.44, 0.38, 0.22) | move(0, 0, 0.12) | mat("cw_gold1", color=(0.98, 0.82, 0.20), metallic=0.94, roughness=0.18)
points = cone(0.11, 0.01, 0.28, segs=6) | pattern_radial(6, r=0.40, axis=z) | move(0, 0, 0.35) | mat("cw_gold2", color=(0.98, 0.82, 0.20), metallic=0.94, roughness=0.18)
jewels = sphere(0.055, segs=10) | pattern_radial(4, r=0.43, axis=z) | move(0, 0, 0.14) | mat("cw_ruby", color=(0.95, 0.15, 0.32), emissive=(0.8, 0.08, 0.25), emissive_strength=0.9)
`,
  trophy: `
plinth = box(0.48, 0.48, 0.18, at=(0, 0, 0.09)) | bevel("all", 0.025) | mat("tr_wood", color=(0.40, 0.24, 0.12), roughness=0.7)
cup = revolve([(0.0, 0.18), (0.14, 0.20), (0.09, 0.42), (0.34, 0.62), (0.36, 0.90), (0.28, 0.90), (0.26, 0.66), (0.0, 0.60)], segs=24) | mat("tr_gold", color=(0.98, 0.80, 0.22), metallic=0.94, roughness=0.18)
handles = arc_tube(center=(0.32, 0, 0.72), rx=0.12, rz=0.14, start=-90, end=90, r=0.03) | mirror(x) | mat("tr_h", color=(0.98, 0.80, 0.22), metallic=0.94, roughness=0.18)
`,
  megaphone: `
horn = revolve([(0.06, 0.0), (0.06, 0.14), (0.34, 0.74), (0.30, 0.74), (0.05, 0.18), (0.0, 0.18)], segs=20) | rot(90, 0, 0) | move(0, 0.36, 0.40) | mat("mp_red", color=(0.94, 0.24, 0.24), roughness=0.35)
grip = box(0.10, 0.12, 0.34, at=(0, 0, 0.18)) | bevel("all", 0.02) | mat("mp_dark", color=(0.15, 0.18, 0.24), roughness=0.6)
`,
  robot: `
torso = box(0.84, 0.48, 0.88, at=(0, 0, 1.15)) | bevel("all", 0.06) | mat("rb_steel", color=(0.40, 0.48, 0.56), metallic=0.75, roughness=0.32)
head = box(0.60, 0.54, 0.54, at=(0, 0, 1.92)) | bevel("all", 0.05) | mat("rb_head", color=(0.58, 0.64, 0.72), metallic=0.7, roughness=0.3)
visor = box(0.42, 0.06, 0.14, at=(0, -0.27, 1.96)) | mat("rb_visor", color=(0.22, 0.76, 0.98), emissive=(0.18, 0.72, 1.0), emissive_strength=1.4)
ant = thread(0.02, 0.04, 0.06, 4) | align_z0(2.20) | mat("rb_ant", color=(0.95, 0.22, 0.22), emissive=(0.9, 0.1, 0.1), emissive_strength=1.1)
legs = box(0.22, 0.24, 0.70, at=[(-0.22, 0, 0.35), (0.22, 0, 0.35)]) | bevel("all", 0.03) | mat("rb_legs", color=(0.28, 0.34, 0.42), metallic=0.7, roughness=0.35)
`,
  rocket: `
hull = revolve([(0.0, 0.15), (0.50, 0.15), (0.45, 1.90), (0.0, 2.65)], segs=24) | mat("rk_white", color=(0.96, 0.98, 1.0), metallic=0.25, roughness=0.3)
nose = cone(0.45, 0.01, 0.75, segs=24) | move(0, 0, 2.28) | mat("rk_red", color=(0.94, 0.24, 0.24), roughness=0.35)
fins = box(0.10, 0.46, 0.65) | pattern_radial(3, r=0.50, axis=z) | move(0, 0, 0.35) | mat("rk_fin", color=(0.94, 0.24, 0.24), roughness=0.35)
porthole = sphere(0.18, segs=14) | move(0, -0.44, 1.35) | mat("rk_win", color=(0.22, 0.76, 0.98), emissive=(0.15, 0.7, 1.0), emissive_strength=1.2)
`,
  arcade: `
cabinet = extrude2d([(-0.48, 0), (0.46, 0), (0.46, 1.02), (0.28, 1.32), (0.28, 2.15), (-0.48, 2.15)], -0.52, 0.52) | rot(90, 0, 90) | bevel("all", 0.03) | mat("ac_body", color=(0.19, 0.18, 0.52), roughness=0.45)
crt = box(0.84, 0.08, 0.66) | rot(12, 0, 0) | move(0, -0.30, 1.54) | mat("ac_screen", color=(0.15, 0.85, 0.95), emissive=(0.12, 0.8, 0.95), emissive_strength=1.35)
deck = box(0.96, 0.34, 0.14, at=(0, -0.48, 1.04)) | bevel("all", 0.02) | mat("ac_trim", color=(0.95, 0.24, 0.38), roughness=0.4)
stick = cyl(0.025, 0.14, segs=10, at=(-0.22, -0.50, 1.15)) | mat("ac_stick", color=(0.98, 0.85, 0.20), metallic=0.8)
`,
  sandwich: `
bread_b = box(0.56, 0.46, 0.10, at=(0, 0, 0.05)) | bevel("all", 0.025) | mat("sd_crust1", color=(0.88, 0.66, 0.42), roughness=0.85)
lettuce = box(0.58, 0.48, 0.05, at=(0, 0, 0.12)) | bevel("all", 0.015) | mat("sd_green", color=(0.35, 0.72, 0.28), roughness=0.7)
tomato = cyl(0.22, 0.05, segs=16, at=(0, 0, 0.17)) | mat("sd_red", color=(0.92, 0.28, 0.28), roughness=0.45)
bread_t = box(0.56, 0.46, 0.10, at=(0, 0, 0.25)) | bevel("all", 0.025) | mat("sd_crust2", color=(0.88, 0.66, 0.42), roughness=0.85)
`,
  bottle: `
vessel = revolve([(0.0, 0.0), (0.42, 0.0), (0.42, 0.88), (0.20, 1.12), (0.20, 1.32), (0.15, 1.32), (0.15, 1.08), (0.37, 0.85), (0.37, 0.06), (0.0, 0.06)], segs=24) | mat("bt_glass", color=(0.85, 0.94, 1.0), transmission=0.65, roughness=0.08, ior=1.5)
milk = cyl(0.35, 0.72, segs=20, at=(0, 0, 0.42)) | mat("bt_milk", color=(0.99, 0.97, 0.90), roughness=0.35)
cap = cyl(0.22, 0.16, segs=18, at=(0, 0, 1.34)) | mat("bt_cap", color=(0.38, 0.64, 0.98), roughness=0.4)
`,
  balloon: `
orb = sphere(0.42, segs=20) | scale(1, 1, 1.2) | move(0, 0, 1.45) | mat("bl_red", color=(0.96, 0.25, 0.38), roughness=0.28)
string = tube([(0, 0, 0.96), (0.04, 0.02, 0.68), (-0.03, -0.02, 0.34), (0, 0, 0.0)], r=0.015) | mat("bl_str", color=(0.90, 0.92, 0.95), roughness=0.6)
`,
  portal: `
ring = torus(1.15, 0.16, segs=28) | rot(90, 0, 0) | move(0, 0, 1.35) | mat("pt_violet", color=(0.55, 0.36, 0.96), emissive=(0.45, 0.25, 0.95), emissive_strength=1.1)
glyphs = box(0.14, 0.22, 0.14) | pattern_radial(8, r=1.15, axis=y) | move(0, 0, 1.35) | mat("pt_rune", color=(0.22, 0.84, 0.98), emissive=(0.2, 0.8, 1.0), emissive_strength=1.4)
vortex = cyl(1.02, 0.04, axis=y, segs=24, at=(0, 0, 1.35)) | mat("pt_core", color=(0.22, 0.76, 0.98), emissive=(0.15, 0.68, 0.98), emissive_strength=1.2, alpha=0.65)
`,
  tile: `
slate = box(0.75, 0.60, 0.16, at=(0, 0, 0.08)) | bevel("all", 0.03) | mat("tl_clay", color=(0.72, 0.34, 0.24), roughness=0.78)
`,
  shack: `
walls = box(1.9, 1.7, 1.45, at=(0, 0, 0.725)) | bevel("all", 0.04) | mat("sk_wood", color=(0.61, 0.43, 0.27), roughness=0.82)
roof = extrude2d([(-1.05, 0), (1.05, 0), (0, 0.72)], -0.95, 0.95) | rot(90, 0, 0) | move(0, 0, 1.45) | mat("sk_roof", color=(0.43, 0.28, 0.18), roughness=0.85)
door = box(0.45, 0.10, 0.90, at=(0, -0.84, 0.45)) | mat("sk_door", color=(0.29, 0.19, 0.12), roughness=0.8)
`,
  mansion: `
hall = box(4.2, 3.6, 2.8, at=(0, 0, 1.4)) | bevel("all", 0.06) | mat("ms_stone", color=(0.98, 0.94, 0.82), roughness=0.6)
cornice = box(4.45, 3.85, 0.28, at=(0, 0, 2.88)) | bevel("all", 0.04) | mat("ms_gold", color=(0.95, 0.72, 0.20), metallic=0.82, roughness=0.25)
pillars = cyl(0.14, 2.6, segs=14, at=(-1.4, -1.9, 1.3)) | pattern_linear(4, step=(0.93, 0, 0)) | mat("ms_col", color=(0.95, 0.72, 0.20), metallic=0.82, roughness=0.28)
windows = box(0.75, 0.10, 0.75, at=[(-1.1, -1.82, 2.0), (1.1, -1.82, 2.0)]) | mat("ms_win", color=(0.54, 0.89, 1.0), emissive=(0.4, 0.8, 1.0), emissive_strength=1.0)
`,
  tower_block: `
core = box(3.2, 3.0, 1.6, at=(0, 0, 0.8)) | bevel("all", 0.04) | mat("tb_glass", color=(0.92, 0.96, 1.0), roughness=0.25)
trim = box(3.35, 3.15, 0.18, at=(0, 0, 1.62)) | mat("tb_blue", color=(0.23, 0.51, 0.96), metallic=0.5, roughness=0.3)
win = box(0.55, 0.08, 0.65, at=(-0.9, -1.52, 0.9)) | pattern_linear(3, step=(0.9, 0, 0)) | mat("tb_glow", color=(0.48, 0.84, 0.98), emissive=(0.35, 0.78, 0.98), emissive_strength=1.0)
`,
  tv: `
panel = box(2.1, 0.20, 1.3, at=(0, 0, 0.85)) | bevel("all", 0.04) | mat("tv_case", color=(0.12, 0.16, 0.22), metallic=0.35, roughness=0.4)
screen = box(1.85, 0.05, 1.05, at=(0, -0.10, 0.85)) | mat("tv_glow", color=(0.48, 0.84, 0.98), emissive=(0.35, 0.78, 0.98), emissive_strength=1.2)
stand = box(0.5, 0.4, 0.25, at=(0, 0, 0.125)) | bevel("all", 0.02) | mat("tv_foot", color=(0.22, 0.26, 0.32), metallic=0.5)
`,
  ball: `
orb = sphere(0.34, segs=24) | move(0, 0, 0.34) | smooth(angle=40) | mat("bl_ball", color=(0.91, 0.28, 0.29), roughness=0.35)
stripe = torus(0.335, 0.015, segs=24) | move(0, 0, 0.34) | mat("bl_line", color=(0.98, 0.98, 0.98), roughness=0.4)
`,
};

export function buildSignPlaqueScript(signText = 'CASE FILE') {
  const safe = String(signText || 'CASE FILE').toUpperCase().replace(/[^A-Z0-9 ._:-]/g, '').trim().slice(0, 14) || 'CASE FILE';
  const charH = safe.length > 10 ? 0.56 : 0.74;
  const boardW = Math.max(4.6, safe.length * charH * 0.68 + 1.1);
  return `
plaque = box(${boardW.toFixed(2)}, 0.32, 1.55, at=(0, 0, 0)) | bevel("all", 0.06) | mat("sg_frame", color=(0.96, 0.93, 0.84), roughness=0.65)
trim = box(${(boardW - 0.3).toFixed(2)}, 0.34, 1.25, at=(0, 0, 0)) | bevel("all", 0.02) | mat("sg_slate", color=(0.14, 0.18, 0.26), metallic=0.3, roughness=0.45)
letters = text3d("${safe}", height=${charH.toFixed(2)}, depth=0.09) | rot(90, 0, 0) | move(${(-(boardW * 0.38)).toFixed(2)}, -0.17, ${(-(charH * 0.45)).toFixed(2)}) | mat("sg_gold", color=(0.98, 0.80, 0.22), metallic=0.88, roughness=0.22)
`;
}

export function sanitizeScultaScript(raw = '') {
  const text = String(raw || '')
    .replace(/\\n/g, '\n')
    .replace(/\\"/g, '"')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/;\s*(?=[a-zA-Z_])/g, '\n')
    .trim()
    .slice(0, 3500);
  if (!text) return '';
  const kept = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const cleaned = rawLine
      .replace(/\|\s*pivot\([^)]*\)/gi, '')
      .replace(/\btransparent\s*=/gi, 'alpha=')
      .replace(/\bmetal\s*=/gi, 'metallic=')
      .replace(/\brough\s*=/gi, 'roughness=')
      .replace(/\bglow\s*=/gi, 'emissive_strength=')
      .replace(/\bspacing\s*=/gi, 'step=')
      .replace(/\bsegments\s*=/gi, 'segs=')
      .replace(/text3d\(\s*"([^"]*)"/gi, (_, s) => {
        const safeTxt = String(s || '').toUpperCase().replace(/[^A-Z0-9 ._:-]/g, '').trim().slice(0, 14) || 'CASE';
        return `text3d("${safeTxt}"`;
      })
      .replace(/\bsegs\s*=\s*(\d+)/gi, (_, n) => `segs=${Math.min(48, Math.max(4, Number(n) || 16))}`)
      .trim();
    if (!cleaned || /^pivot\s*\(/i.test(cleaned)) continue;
    kept.push(cleaned);
  }
  return kept.join('\n');
}

function hexToRgbTuple(hex = '#f2b632') {
  const clean = String(hex || '').trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '(0.95, 0.72, 0.20)';
  const r = (parseInt(clean.slice(0, 2), 16) / 255).toFixed(3);
  const g = (parseInt(clean.slice(2, 4), 16) / 255).toFixed(3);
  const b = (parseInt(clean.slice(4, 6), 16) / 255).toFixed(3);
  return `(${r}, ${g}, ${b})`;
}

export function partsToScultaScript(spec = {}) {
  const parts = Array.isArray(spec.parts) ? spec.parts : [];
  if (!parts.length) return '';
  const lines = [];
  parts.slice(0, 18).forEach((p, idx) => {
    const [sx = 0.8, sy = 0.8, sz = 0.8] = Array.isArray(p.size) ? p.size.map((n) => Math.max(0.06, Math.min(12, Number(n) || 0.8))) : [0.8, 0.8, 0.8];
    const [ax = 0, ay = sy / 2, az = 0] = Array.isArray(p.at) ? p.at.map((n) => Math.max(-10, Math.min(14, Number(n) || 0))) : [0, sy / 2, 0];
    const col = hexToRgbTuple(p.color || '#f2b632');
    const glowArgs = p.glow ? `, emissive=${col}, emissive_strength=1.1` : '';
    const matOp = `mat("cm_${idx}", color=${col}, metallic=${p.glow ? 0.2 : 0.35}, roughness=${p.glow ? 0.2 : 0.48}${glowArgs})`;

    // Map Three.js Y-up (ax, ay, az) -> Sculta Z-up (ax, -az, ay)
    const sxSc = sx.toFixed(3);
    const sySc = sz.toFixed(3);
    const szSc = sy.toFixed(3);
    const xSc = ax.toFixed(3);
    const ySc = (-az).toFixed(3);
    const zSc = Math.max(0.05, ay).toFixed(3);

    let expr;
    if (p.type === 'cylinder') {
      expr = `cyl(${(sx * 0.5).toFixed(3)}, ${szSc}, segs=20) | bevel("all", ${(Math.min(sx, sy) * 0.04).toFixed(3)}) | move(${xSc}, ${ySc}, ${zSc})`;
    } else if (p.type === 'cone') {
      expr = `cone(${(sx * 0.5).toFixed(3)}, 0.01, ${szSc}, segs=18) | move(${xSc}, ${ySc}, ${zSc})`;
    } else if (p.type === 'sphere') {
      expr = `sphere(${(Math.max(sx, sy, sz) * 0.45).toFixed(3)}, segs=18) | move(${xSc}, ${ySc}, ${zSc})`;
    } else if (p.type === 'sign') {
      const lbl = String(p.label || 'CLUE').toUpperCase().replace(/[^A-Z0-9 .-]/g, '').slice(0, 10) || 'CLUE';
      expr = `box(${sxSc}, ${Math.max(0.08, Number(sySc)).toFixed(3)}, ${szSc}, at=(${xSc}, ${ySc}, ${zSc})) | bevel("all", 0.02)`;
      lines.push(`part_${idx} = ${expr} | ${matOp}`);
      lines.push(`lbl_${idx} = text3d("${lbl}", height=${(sy * 0.45).toFixed(3)}, depth=0.03) | rot(90, 0, 0) | move(${(ax - sx * 0.35).toFixed(3)}, ${(-az - 0.06).toFixed(3)}, ${(Math.max(0.05, ay) - sy * 0.2).toFixed(3)}) | mat("cml_${idx}", color=(0.12, 0.14, 0.18), roughness=0.4)`);
      return;
    } else {
      const b = Math.min(sx, sy, sz) * 0.08;
      expr = `box(${sxSc}, ${sySc}, ${szSc}, at=(${xSc}, ${ySc}, ${zSc})) | bevel("all", ${Math.max(0.008, Math.min(0.06, b)).toFixed(3)})`;
    }
    lines.push(`part_${idx} = ${expr} | ${matOp}`);
  });
  return lines.join('\n');
}

export function resolveScultaPropKey(rawName = '', line = '', customNames = null) {
  const n = String(rawName).toLowerCase();
  const l = String(line).toLowerCase();
  if (customNames && customNames.has(rawName)) return rawName;
  if (SCULTA_PROP_RECIPES[n]) return n;
  if (/badge|shield/.test(n) || /\bbadge\b/.test(l)) return 'badge';
  if (/watch/.test(n) || /\b(watch|wristwatch)\b/.test(l)) return 'watch';
  if (/spoon/.test(n) || /\bspoon\b/.test(l)) return 'spoon';
  if (/paint|canvas|frame|art/.test(n) || /\b(painting|paintings|canvas)\b/.test(l)) return 'painting';
  if (/note|cipher|letter|poem/.test(n) || /\b(cipher|note|letter|poem)\b/.test(l)) return 'note';
  if (/radio|walkie/.test(n) || /\b(walkie|radio)\b/.test(l)) return 'walkie_talkie';
  if (/police/.test(n)) return 'police_car';
  if (/van\b/.test(n)) return 'van';
  if (/\bcar\b|sedan/.test(n)) return 'car';
  if (/cctv|cam/.test(n)) return 'cctv';
  if (/money|cash|ransom/.test(n)) return 'money_stack';
  if (/crowbar|pry/.test(n)) return 'crowbar';
  if (/laptop|computer/.test(n)) return 'laptop';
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

function compileWithSession(session, name, script, { renderCutaway = false } = {}) {
  session.tx('reset');
  let obs;
  try {
    obs = session.eval(script, { strict: true });
  } catch {
    session.tx('reset');
    obs = session.eval(script, { strict: false });
  }
  const glbBytes = session.exportSceneBytes('glb');
  let lintClean = true;
  let warningCount = 0;
  try {
    const lint = session.lint();
    lintClean = Boolean(lint?.clean);
    warningCount = (lint?.findings || []).length;
  } catch (err) {
    console.warn(`[sculta] lint unavailable for ${name}: ${err?.message || err}`);
  }

  let cutawayPng = '';
  if (renderCutaway) {
    try {
      const pngBytes = session.exportViewPngBytes({
        view: 'iso',
        size: 320,
        scene: true,
        transparent: true,
        labels: false,
      });
      cutawayPng = Buffer.from(pngBytes).toString('base64');
    } catch (err) {
      console.warn(`[sculta] cutaway PNG render failed for ${name}: ${err?.message || err}`);
    }
  }

  return {
    glb: Buffer.from(glbBytes).toString('base64'),
    cutawayPng,
    partCount: Object.keys(obs?.parts || {}).length,
    lintClean,
    warningCount,
  };
}

export async function buildScultaBundleForStory(story = {}, { withCutaways = true, skipUnused = false } = {}) {
  let loadSculta;
  try {
    ({ loadSculta } = await import('sculta-3d'));
  } catch {
    return { assets: {}, cutaways: {}, lintStats: { compiled: 0, skipped: 0 } };
  }

  const engine = await loadSculta();
  const session = engine.createSession();
  const assets = {};
  const cutaways = {};
  const lintStats = { compiled: 0, skipped: 0, aiScripts: 0, partsConverted: 0 };
  const t0 = Date.now();

  try {
    const customModelNames = new Set((story.models || []).map((m) => m?.name).filter(Boolean));
    const compileQueue = new Map();

    // 1. Custom story-specific models (optionally skip unused inventions; try AI Sculta-Pipe first, else convert parts)
    const usedProps = new Set();
    if (skipUnused) {
      for (const sh of story.shots || []) {
        for (const [rawName, p] of Object.entries(sh.props || {})) {
          if (p && p.show !== false) usedProps.add(rawName);
        }
      }
    }
    for (const m of story.models || []) {
      if (!m || !m.name) continue;
      if (skipUnused && !usedProps.has(m.name)) continue;
      const aiScript = sanitizeScultaScript(m.scultaScript || '');
      const fallbackScript = partsToScultaScript(m);
      compileQueue.set(m.name, {
        script: aiScript || fallbackScript,
        fallbackScript: aiScript ? fallbackScript : '',
        cutaway: withCutaways,
        source: aiScript ? 'ai' : 'parts',
      });
    }

    // 2. Custom story background structures
    for (const s of story.structures || []) {
      if (!s || !s.name) continue;
      const aiScript = sanitizeScultaScript(s.scultaScript || '');
      const fallbackScript = partsToScultaScript(s);
      const script = aiScript || fallbackScript;
      if (script) {
        compileQueue.set(`__struct__${s.name}`, {
          script,
          fallbackScript: aiScript ? fallbackScript : '',
          cutaway: false,
          source: aiScript ? 'ai' : 'parts',
        });
      }
    }

    // 3. Carved 3D archway marquee plaque when signText is set
    if (story.env?.signText) {
      compileQueue.set('__arch_sign', {
        script: buildSignPlaqueScript(story.env.signText),
        fallbackScript: '',
        cutaway: false,
        source: 'sign',
      });
    }

    // 4. All built-in props used across story shots
    const cutawayWanted = new Set([
      'badge', 'watch', 'vault_door', 'magnifying_glass', 'evidence_file',
      'spoon', 'painting', 'diamond', 'briefcase', 'key', 'handcuffs', 'crowbar', 'money_stack', 'note',
    ]);
    for (const sh of story.shots || []) {
      for (const [rawName, p] of Object.entries(sh.props || {})) {
        if (!p || p.show === false || compileQueue.has(rawName)) continue;
        const key = resolveScultaPropKey(rawName, sh.line || '', customModelNames);
        if (key && SCULTA_PROP_RECIPES[key]) {
          compileQueue.set(rawName, {
            script: SCULTA_PROP_RECIPES[key],
            fallbackScript: '',
            cutaway: withCutaways && cutawayWanted.has(key),
            source: 'recipe',
          });
        }
      }
    }

    for (const [name, job] of compileQueue.entries()) {
      if (!job.script) continue;
      try {
        const res = compileWithSession(session, name, job.script, { renderCutaway: job.cutaway });
        assets[name] = res.glb;
        if (res.cutawayPng) cutaways[name] = res.cutawayPng;
        lintStats.compiled++;
        if (job.source === 'ai') lintStats.aiScripts++;
        if (job.source === 'parts') lintStats.partsConverted++;
      } catch (err) {
        if (job.fallbackScript) {
          try {
            const res = compileWithSession(session, name, job.fallbackScript, { renderCutaway: job.cutaway });
            assets[name] = res.glb;
            if (res.cutawayPng) cutaways[name] = res.cutawayPng;
            lintStats.compiled++;
            lintStats.partsConverted++;
            console.warn(`[sculta] AI script repaired via parts fallback for ${name}: ${err.message}`);
            continue;
          } catch (fbErr) {
            console.warn(`[sculta] parts fallback also failed for ${name}: ${fbErr?.message || fbErr}`);
          }
        }
        lintStats.skipped++;
        console.warn(`[sculta] skipped ${name}: ${err.message}`);
      }
    }
  } finally {
    try { session.free(); } catch {}
  }

  if (lintStats.compiled > 0) {
    console.log(
      `[sculta] compiled ${lintStats.compiled} PBR GLBs (${Object.keys(cutaways).length} studio PNGs, ` +
      `ai=${lintStats.aiScripts}, parts=${lintStats.partsConverted}) in ${Date.now() - t0}ms: ${Object.keys(assets).join(', ')}`
    );
  }
  return { assets, cutaways, lintStats };
}

export async function buildScultaAssetsForStory(story = {}) {
  const { assets } = await buildScultaBundleForStory(story, { withCutaways: false });
  return assets;
}
