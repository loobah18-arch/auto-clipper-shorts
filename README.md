# 🎬 Hypit Video Engine

Hypit video workflow and domain-specific authoring framework for AI coding agents.

This project uses **SVML** (Semantic Video Markup Language) and **SVS** stylesheets to author high-impact viral shorts where cuts, captions, transitions, and audio ducking are anchored to spoken words.

---

## 🚀 Features

- **Semantic Video Markup Language (SVML)**: Declarative canvas (`<space:Canvas>`), timelines (`<time:Timeline>`), and audio/visual tracks (`<visual:Track>`, `<audio:Track>`).
- **Word-Anchored Typography**: Frame-locked, kinetic subtitles anchored to speech cues (`look.svs` styles).
- **Run Manifests (`.svrun`)**: Reusable candidate graphs linking sources, styles, and rendering targets.
- **Hypit Engine**: High-performance local and cloud compiler utilizing FFmpeg for 9:16 vertical delivery.
- **Agent Skill Integration**: Native AI agent skill installed at `.agents/skills/hypit/` and global `~/.agents/skills/hypit/`.

---

## 📁 Project Structure

```
├── .agents/skills/hypit/     <- Complete Hypit Agent skill, DSL reference & playbooks
├── .github/workflows/       <- Cloud rendering CI/CD (hypit_render.yml)
├── assets/
│   ├── fonts/               <- Design tokens & typography (Montserrat-ExtraBold)
│   ├── bgm/                 <- Curated background music tracks
│   └── sfx/                 <- Sound effects (pops, whooshes, shutters)
├── sources/
│   ├── mrbeast_yacht.svml   <- SVML authoring specification for MrBeast $1 vs $1B Yacht
│   ├── look.svs             <- Hypit stylesheet for typography and film settings
│   └── production.svrun     <- Production execution manifest
├── hypit_engine.py          <- Hypit compiler and video render pipeline
├── test_hypit_engine.py     <- Unit tests for parsing and subtitle generation
├── package.json             <- Hypit project configuration
└── requirements.txt         <- Python dependencies
```

---

## ⚡ Usage

### Validate Project
```bash
python3 hypit_engine.py --check
```

### Render Deliverable
```bash
python3 hypit_engine.py sources/production.svrun -o /storage/emulated/0/Download/hypit_mrbeast_short.mp4
```

### Run Tests
```bash
python3 test_hypit_engine.py
```


## Tested&Proved Benchmark Format (@woosclips)

The automated Shorts pipeline mirrors the top-performing benchmark format from [@woosclips](https://youtube.com/shorts/GKz-NtMJFg8):
- **Aspect Ratio**: 1080x1440 (3:4 vertical canvas) to maximize phone screen real estate without black bars.
- **Audio Architecture**:
  - **0.0s – 3.75s (Hook Window)**: Deep human baritone voiceover (`BrianMultilingualNeural`) reading the declarative hook title, with source audio dimmed in the background.
  - **3.75s – 60.0s (Main Story Arc)**: 100% authentic original video audio (`volume=1.10`) preserving the creator's real dialogue, reactions, and sound effects.
- **Story Arc**: 6-stage "Completion Compulsion" curve (`HOOK -> RISING ACTION -> CONFLICT -> COMEBACK -> RISING ACTION -> PAYOFF`) cut across the entire raw source video.
- **HUD & Packaging**: Top-left stage badges (`[ 01 · HOOK ]`, `[ 02 · RISING ACTION ]`, etc.), giant yellow title card, and cinematic transition whoosh SFX (`assets/sfx/whoosh.mp3`).

Setup: add a free Groq API key (https://console.groq.com/keys) as the repo secret `GROQ_API_KEY`.
`OPENROUTER_API_KEY` works as a backup script writer. With neither key, the workflow falls back to the classic render.


## Highlight Short format (default when GROQ_API_KEY is set)

Matches the channel's benchmark Short (GKz-NtMJFg8), with the hook read like YDOHG7UgzNc:

1. Groq Whisper transcribes the full source video with word timestamps.
2. An LLM picks a spoken curiosity hook ("Can he escape 100 real cops for $500,000?"), the upload title hook, a teaser moment and 4-7 clips that start and end on full sentences.
3. The narrator (BrianMultilingualNeural, +6%) reads the hook over the teaser with the original audio ducked, then the clips play with the creator's original audio, captions follow the real words, and a small HUD badge names each beat. Output is 1080x1440 (3:4), under 58s.

`highlight_clip.py` does the render; if it fails or no key is set, the workflow falls back to the classic `hypit_engine.py` render.


## US peak-hour publishing

Scheduled uploads go public only in a US peak-hour slot, computed in `America/New_York` with `zoneinfo` (EST/EDT handled by the tz database) in `upload_slots.py`.

- Uploads per day = what the candle gate's spacing floor allows: **1** (floor 23h20m in `candle_gate.py`, the pre-flight gate, the slot wait and `youtube_uploader.py`; at most one upload per ET day).
- Slots in order of use: 15:00, 21:00, 12:00, 18:00 ET, each with a fixed per-day jitter of ±20 min, always ≥ 2h apart. With 1/day only **15:00 ET** is active.
- Spacing floor 23h20m = 24h − 2 × 20 min: publish time = max(jittered slot, last upload + 23h20m), which always stays inside the next slot's ±20 min window (a 24h floor made ~77% of days drift past +20). On the eve of the 23-hour spring-forward day the jitter is held to −20…−10 min so that day stays in the window too.
- A run that is merely late (delayed cron, slow render) never publishes after +20 min; it gives that day's slot up. Only the spacing floor may push past +20 (by ≤ 30 min), which no longer happens in normal operation.
- 11 odd-minute crons (13:37–19:27 UTC) fire before the slot in EST and EDT, because GitHub drops or delays scheduled runs. The pre-flight gate proceeds when the slot is ≤ 60 min away, otherwise it arms the exact-due timer (one at a time) for slot − 60 min. The render job renders, re-reads the fresh upload history, then waits for the slot (capped to its `timeout-minutes`) before publishing.
- Manual dispatches publish right away, unless **`slot_run: true`**: then the run behaves exactly like a scheduled one (pre-check, timer, slot wait, every gate; other inputs are ignored, `force_upload` included). A dispatch made between about 08:25 and 14:45 ET (render ≈ 35 min) lands on that day's slot; earlier ones do nothing, later ones skip the day. A cron run and a slot_run dispatch on the same day never double-upload (render jobs are serialised, the second re-reads the fresh history, and the uploader re-checks the 23h20m floor) — see `test_slot_run.py`.
- `python3 upload_slots.py plan` prints the next slot.

## 🔗 YouTube Studio Connection

This repo is connected to the **woo's clips** YouTube channel (YouTube Studio) through Google OAuth, and uploads there automatically (daily slot: 3 PM ET, at most one upload per ET day).

- **Connected:** 2026-12-05. The channel's refresh token is stored encrypted in `analytics/token.enc`; the uploader uses it first and falls back to the `REFRESH_TOKEN` secret (set `IGNORE_STORED_TOKEN=1` to skip it).
- **Reconnect:** run the `yt_auth.yml` workflow with `mode=link`, open the consent link from its artifact, pick the **woo's clips** channel, then run it again with `mode=exchange` and paste the full `http://localhost:8080/?code=...` address. Each code works once. Don't use the OAuth Playground.
- **Google verification pages:** home `https://loobah18-arch.github.io/`, privacy `https://loobah18-arch.github.io/privacy.html` (authorized domain `loobah18-arch.github.io`). The OAuth app should be **Published** (In production) so tokens don't expire after 7 days.
- Each repo posts to a different channel with its own Google Cloud project.
