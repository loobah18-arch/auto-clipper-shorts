# Blocktown Auto Shorts (`auto-clipper-shorts`)

Fully automated cloud 3D story Shorts factory and YouTube uploader for `@woosclips`.

Every day on GitHub Actions, this repo:
1. Checks `upload_history.json` so it posts at most once per US Eastern day (with at least 20 hours between uploads).
2. Invents an original `"In This Town..."` story, custom 3D props, environment, and character motions using free AI (`GROQ_API_KEY` -> free keyless Pollinations -> 7 built-in story families fallback).
3. Renders a 1080x1920 vertical 3D Short with Edge-TTS narration, music, sound effects, and word-by-word yellow captions.
4. Uploads the finished Short to `@woosclips` on YouTube and records it in `upload_history.json`.
