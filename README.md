# Blocktown Auto Shorts (`auto-clipper-shorts`)

Fully automated cloud 3D story Shorts factory and YouTube uploader for `@woosclips`.

Every day on GitHub Actions, this repo:
1. Checks `upload_history.json` so it posts at most once per US Eastern day (with at least 20 hours between uploads).
2. Invents an original `"In This Town..."` story, custom 3D props, environment, and character motions using free AI (`GROQ_API_KEY` -> free keyless Pollinations -> 7 built-in story families fallback).
3. Renders a 1080x1920 vertical 3D Short with Edge-TTS narration, music, sound effects, and word-by-word yellow captions.
4. Uploads the finished Short to `@woosclips` on YouTube and records it in `upload_history.json`.

## Look & motion

Characters are painted cartoon cards (midwest "locked look" body plan: ink outlines, expressive mood faces, painted costumes/hats) standing in the 3D town — see `src/engine/cartoon.js`. Movement uses deterministic physics (`src/engine/physics.js`): ballistic prop falls with bounces, projectile jumps with landing squash, and walk cycles driven by distance travelled so feet never slide. The town re-dresses per shot: fog, lit windows and lamp light pools change with the time of day. Story invention, voices, music, captions and upload are unchanged — the daily automation renders the new look on its own.
