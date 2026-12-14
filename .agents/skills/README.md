# Installed Agent Skills (`option-c`)

Curated open-source `SKILL.md` playbooks vendored into `option-c` and wired directly into the story, 3D scene, lighting, prop, caption, and audio rendering pipeline so every future video benefits automatically.

| Skill | Source Repo | License | Wired Into |
| :--- | :--- | :--- | :--- |
| `threejs-lighting` | `CloudAI-X/threejs-skills` | MIT | `src/engine/main.js` (balanced 3-point + `RoomEnvironment` IBL lighting presets) |
| `threejs-materials` | `CloudAI-X/threejs-skills` | MIT | `src/engine/props.js`, `src/engine/realistic_props.js` (cached PBR `MeshStandardMaterial` pool) |
| `threejs-animation` | `CloudAI-X/threejs-skills` | MIT | `src/engine/rocketbox_avatar.js` (`frustumCulled = false` on skinned meshes, mixer blending) |
| `threejs-performance` | `CloudAI-X/threejs-skills` | MIT | `src/engine/prop_policy.mjs`, `src/engine/props.js`, `src/engine/main.js` (material reuse, shadow culling on micro-props, bounded prop scaling) |
| `viral-youtube-shorts` | `vyralcontent/content-skills` | MIT | `src/retention_rules.mjs`, `src/ai_story.mjs`, `src/engine/captions.js` (3s hook, loop ending, Shorts safe zone) |
| `viral-hooks` | `vyralcontent/content-skills` | MIT | `src/retention_rules.mjs`, `src/ai_story.mjs` (curiosity/stakes opening beats) |
| `doc-storyteller` | `vidmoat/skills` | CC-BY-4.0 / Apache-2.0 | `src/retention_rules.mjs`, `src/ai_story.mjs` (radio-cut clarity, noun-matched props) |
| `camera-motion` | `vidmoat/skills` | CC-BY-4.0 / Apache-2.0 | `src/engine/camera.js` (single motivated move per shot, smooth easing, narrow-interior safety) |
| `audio-ducking` | `vidmoat/skills` | CC-BY-4.0 / Apache-2.0 | `src/mux.mjs` (non-pumping sidechain ducking, 2.8 kHz music vocal-pocket cut, `-14 LUFS` / `-1 dBTP`) |
| `caption-styling` | `vidmoat/skills` | CC-BY-4.0 / Apache-2.0 | `src/engine/captions.js` (Shorts safe-zone positioning & high-contrast stroke) |
| `cinematic-film` | `Moh4696/cinematic-skill` | MIT | `src/retention_rules.mjs`, `src/engine/main.js` (one hero prop per line, no placeholder cones) |
| `humanizer` (v5.0) | `blader/humanizer` | MIT | `src/humanizer.mjs`, `src/ai_story.mjs` (direct rule integration + editor pass) |
