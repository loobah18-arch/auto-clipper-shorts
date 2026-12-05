#!/usr/bin/env python3
"""
Highlight Clip Renderer (woo's clips benchmark format, Short GKz-NtMJFg8)
========================================================================

The format of the channel's best Short: a narrator reads a curiosity hook over
a teaser shot, then the creator's ORIGINAL footage and audio plays, cut down to
the best moments of the long video in story order, with captions that follow
what is actually said and a small HUD badge naming each beat.

The hook is read the way Short YDOHG7UgzNc reads it: one question in the
Tested&Proved style ("What would happen if Speed went undercover as Spider-Man
for Halloween?"), BrianMultilingualNeural at +6%.

  1. Transcribe the full source (Groq Whisper, word timestamps).
  2. An LLM picks the spoken hook, the upload title hook, a teaser moment and
     4-7 clips that start and end on sentence boundaries.
  3. Teaser shot (original audio ducked) + hook voice, then the clips with
     their original audio, captions from the real words, badges top left.

Reuses the transcription, LLM and TTS helpers in narrated_recap.py.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import narrated_recap as nr

ROOT_DIR = Path(__file__).resolve().parent
FONTS_DIR = ROOT_DIR / "assets" / "fonts"

_ASPECTS = {"3:4": (1080, 1440), "9:16": (1080, 1920), "1:1": (1080, 1080), "4:5": (1080, 1350)}
ASPECT = os.environ.get("HIGHLIGHT_ASPECT", "3:4").strip() or "3:4"
OUT_W, OUT_H = _ASPECTS.get(ASPECT, _ASPECTS["3:4"])
FPS = 30
MAX_SECONDS = 58.0
CLIP_BUDGET = (44.0, 52.0)
HOOK_VOICE = os.environ.get("HIGHLIGHT_VOICE", "en-US-AndrewMultilingualNeural")
HOOK_RATE = os.environ.get("HIGHLIGHT_RATE", "+10%")
HOOK_VOLUME = float(os.environ.get("HIGHLIGHT_HOOK_VOLUME", "1.45"))
TEASER_AMBIENCE = 0.14
BGM_VOLUME = float(os.environ.get("HIGHLIGHT_BGM_VOLUME", "0.035"))
STUDIO_MIC_AF = (
    "highpass=f=85,"
    "equalizer=f=180:width_type=o:width=1.5:g=2.5,"
    "equalizer=f=3200:width_type=o:width=1.5:g=2.0,"
    "acompressor=threshold=-18dB:ratio=3:attack=5:release=60"
)

log = nr.log
run = nr.run


# ---------------------------------------------------------------------------
# 1. Transcription with word timestamps
# ---------------------------------------------------------------------------

def transcribe_with_words(video: Path, work: Path) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Returns (segments, words). Words may be empty when only segment timing is available."""
    key = os.environ.get("GROQ_API_KEY", "").strip()
    chunks = nr.extract_audio(video, work)
    if key:
        try:
            segments: List[Dict[str, Any]] = []
            words: List[Dict[str, Any]] = []
            for offset, path in chunks:
                with open(path, "rb") as fh:
                    data = nr._http_post(
                        f"{nr.GROQ_BASE}/audio/transcriptions",
                        {"Authorization": f"Bearer {key}"},
                        files={"file": (path.name, fh, "audio/mpeg")},
                        data={"model": nr.GROQ_WHISPER_MODEL, "response_format": "verbose_json",
                              "timestamp_granularities[]": ["word", "segment"]},
                    )
                for seg in data.get("segments", []) or []:
                    text = (seg.get("text") or "").strip()
                    if text:
                        segments.append({"start": round(float(seg["start"]) + offset, 2),
                                         "end": round(float(seg["end"]) + offset, 2), "text": text})
                for w in data.get("words", []) or []:
                    token = (w.get("word") or "").strip()
                    if token:
                        words.append({"start": round(float(w["start"]) + offset, 2),
                                      "end": round(float(w["end"]) + offset, 2), "word": token})
            if segments:
                return segments, words
        except Exception as exc:  # noqa: BLE001
            log(f"Groq word transcription failed: {exc}")
    return nr.transcribe(video, work), []


def words_from_segments(segments: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Spreads each segment's words across its span by character length (fallback timing)."""
    out: List[Dict[str, Any]] = []
    for seg in segments:
        toks = seg["text"].split()
        if not toks:
            continue
        span = max(0.1, seg["end"] - seg["start"])
        weights = [len(t) + 1 for t in toks]
        total = float(sum(weights))
        cur = seg["start"]
        for t, w in zip(toks, weights):
            d = span * w / total
            out.append({"start": round(cur, 2), "end": round(cur + d, 2), "word": t})
            cur += d
    return out


# ---------------------------------------------------------------------------
# 2. Picking the hook and the moments
# ---------------------------------------------------------------------------

PICK_SYSTEM = """You turn one long YouTube video into a tight ~50-second HYBRID NARRATED Short for the channel "woo's clips".

FORMAT:
- An AI narrator tells the whole story clearly from start to finish over matched footage from the video, AND includes 1 or 2 short ORIGINAL-AUDIO YouTuber reaction/climax moments so viewers feel the real energy.
- Viewers must understand the complete story (setup -> attempt -> twist/setback -> payoff).

SPOKEN HOOK (read aloud by the narrator at 0.0s, this matters most):
- One gripping question or bold hook, 7-15 words. Examples:
  "What would happen if Mark tried to trap real lightning in a bottle?"
  "Can he escape 100 real cops for $500,000?"
- Name the creator by the short name fans use (Speed, MrBeast, NileRed, Mark Rober, Ruhi) or say "he"/"this guy". Plain English, no emoji, no hashtags.

TITLE HOOK (upload title): true to how the video ends, starts with He, She, They, This Guy, or the creator's name, states what happened as a completed act, Title Case, max 60 characters, no emoji, no @handle.

BEATS (5 to 7 beats in chronological order, total ~46-52s):
- Each beat has:
  - "start", "end": EXACT [start-end] timestamps from the transcript where the visual action you describe is actually happening on screen (never point to an earlier setup shot when describing the action).
  - "mode": "narrate" (AI narrator tells this part over the footage; 4-5 beats) OR "reaction" (play the YouTuber's/speaker's REAL voice/audio for 4-7s; pick ONLY 1 or 2 beats at the most exciting turning point or payoff!).
  - "narration": for "narrate" beats, ONE crisp, natural third-person sentence (10-16 words, plain spoken English, zero tacked-on filler words or awkward adverbs) describing ONLY what is visibly happening in [start, end]. Leave "" for "reaction" beats.
  - "badge": 2-4 word HUD tag in CAPITALS (e.g. "THE CHALLENGE", "FAILED LAUNCH", "DIRECT HIT", "FINAL RESULT").
- VISUAL MATCHING: For "narrate" beats (especially right after a "reaction" clip), prefer scenic, action, or establishing B-roll windows rather than a close-up talking head silently mouthing words; reserve close-up interviews for "reaction" beats.
- Never pick sponsor reads, intros, outros, or "subscribe" requests.
- Only state what really happens in the transcript.
- FINAL BEAT RULE: The last beat MUST come from the final closing chapter before outro/sponsors (in the final 15% of the video) and state the TRUE final outcome -- NEVER call a temporary setback "forever" or end on an earlier crisis if later timestamps show they return or recover.
- SPEAKER & SUBJECT ACCURACY (CRITICAL): Whisper transcripts have NO speaker labels. Do NOT assume the channel creator is the one speaking every "I" or "we" or performing every action. Only name the creator if that exact transcript window clearly shows it's them; otherwise use the person's actual name from the transcript or a natural neutral fit for that video (e.g. "someone", "a team member", "a guest", "they").

TEASER: the second of the most visually striking moment, shown under the opening hook.

DESCRIPTION: one or two plain sentences telling the story.

OUTPUT strict JSON, no markdown:
{"spoken_hook": "...?", "title_hook": "...", "description": "...", "teaser_start": 123.0,
 "clips": [{"start": 12.3, "end": 20.0, "mode": "narrate", "narration": "...", "badge": "..."}]}"""


def build_pick_prompt(source_title: str, creator_name: str, segments: List[Dict[str, Any]],
                      duration: float, max_words: int = 2400) -> str:
    transcript = nr.condense_transcript(segments, block_seconds=5.0, max_words=max_words)
    tail_cutoff = max(0.0, duration * 0.85)
    tail_segs = [s for s in segments if float(s.get("start", 0.0)) >= tail_cutoff]
    tail_section = ""
    if tail_segs and duration >= 240.0:
        tail_text = nr.condense_transcript(tail_segs, block_seconds=5.0, max_words=650)
        tail_section = (
            "\n\nFINAL 15% ENDING TRANSCRIPT (untruncated details -- verify the true outcome before writing the last beat):\n"
            f"{tail_text}"
        )
    return (f"SOURCE VIDEO: \"{source_title}\" by {creator_name} (length {int(duration)} seconds)\n\n"
            f"TRANSCRIPT (each line tagged [start-end] in seconds):\n{transcript}{tail_section}\n\n"
            "Return the JSON now.")


def clean_spoken_hook(text: Any) -> Optional[str]:
    if not isinstance(text, str):
        return None
    text = re.sub(r"[\U00010000-\U0010ffff\u2600-\u27bf\ufe0f#@*\"]", "", text)
    text = re.sub(r"\s+", " ", text).strip(" '")
    words = text.split()
    if not (5 <= len(words) <= 22):
        return None
    if not text.endswith(("?", ".", "!")):
        text += "?"
    return text


def fallback_spoken_hook(source_title: str, creator_name: str) -> str:
    """Turns a raw title into a question when the LLM gives nothing usable."""
    t = re.sub(r"[\U00010000-\U0010ffff\u2600-\u27bf\ufe0f]", "", source_title)
    t = re.sub(r"\s*[\(\[].*?[\)\]]", "", t).strip(" !.?-|")
    if not t:
        return f"What did {creator_name} just pull off?"
    if t.endswith("?") or re.match(r"^(can|could|will|would|what|how|is|did|does)\b", t, re.I):
        return t.rstrip("?") + "?"
    low = t[0].lower() + t[1:]
    low = re.sub(r"^(i|we)\b", "he", low, flags=re.I)
    return f"What happens when {creator_name} tries {low}?" if re.match(r"^\w+ing\b", low) else f"Can {creator_name} pull this off: {low}?"


def _snap(t: float, edges: List[float]) -> float:
    return min(edges, key=lambda e: abs(e - t)) if edges else t


def validate_clips(raw_clips: Any, segments: List[Dict[str, Any]], source_duration: float,
                   budget: float) -> List[Dict[str, Any]]:
    """Snaps clips to sentence edges, keeps them in order without overlap, and fits the time budget."""
    starts = [s["start"] for s in segments]
    ends = [s["end"] for s in segments]
    clips: List[Dict[str, Any]] = []
    for c in raw_clips if isinstance(raw_clips, list) else []:
        try:
            s, e = float(c["start"]), float(c["end"])
        except (KeyError, TypeError, ValueError):
            continue
        s = max(0.0, _snap(s, starts))
        later_ends = [x for x in ends if x >= s + 3.0]
        e = _snap(e, later_ends) if later_ends else min(source_duration, s + 8.0)
        e = min(e, source_duration - 0.05, s + 16.0)
        if e - s < 2.5:
            continue
        badge = re.sub(r"[\U00010000-\U0010ffff\u2600-\u27bf\ufe0f{}\\]", "", str(c.get("badge", ""))).strip().upper()
        mode = str(c.get("mode", "reaction")).strip().lower()
        if mode not in ("narrate", "reaction"):
            mode = "reaction"
        narration = re.sub(r"\s+", " ", str(c.get("narration") or "")).strip()
        if mode == "narrate" and len(narration.split()) < 3:
            mode = "reaction"
        clips.append({
            "start": round(s, 2),
            "end": round(e, 2),
            "badge": badge[:40],
            "mode": mode,
            "narration": narration,
        })
    clips.sort(key=lambda c: c["start"])
    merged: List[Dict[str, Any]] = []
    for c in clips:
        if merged and c["start"] < merged[-1]["end"]:
            if c["end"] - merged[-1]["end"] < 2.5:
                continue
            c["start"] = merged[-1]["end"]
        merged.append(c)
    if not merged:
        raise RuntimeError("LLM returned no usable clips")
    # Fit the budget: trim the longest clip back to an earlier sentence end, else hard trim.
    max_iters = 100
    while sum(c["end"] - c["start"] for c in merged) > budget and max_iters > 0:
        max_iters -= 1
        over = sum(c["end"] - c["start"] for c in merged) - budget
        longest = max(merged, key=lambda c: c["end"] - c["start"])
        if longest["end"] - longest["start"] <= 4.0:
            merged.pop(len(merged) // 2)
            continue
        prev_end = longest["end"]
        target = longest["end"] - over
        inner = [x for x in ends if longest["start"] + 4.0 <= x < longest["end"] - 0.05 and x >= target]
        new_end = round(min(inner) if inner else max(longest["start"] + 4.0, target), 2)
        if new_end >= prev_end:
            new_end = round(max(longest["start"] + 4.0, prev_end - max(0.1, over)), 2)
        if new_end >= prev_end:
            merged.remove(longest)
            continue
        longest["end"] = new_end

    while sum(c["end"] - c["start"] for c in merged) > budget and merged:
        over = sum(c["end"] - c["start"] for c in merged) - budget
        merged[-1]["end"] = round(max(merged[-1]["start"] + 2.0, merged[-1]["end"] - over), 2)
        if merged[-1]["end"] - merged[-1]["start"] < 2.5:
            merged.pop()
    return merged


def clean_highlight_title(hook: Any) -> Optional[str]:
    """Accepts clean declarative LLM titles (including creator-named ones), else delegates."""
    if not isinstance(hook, str):
        return None
    strict = nr.clean_title_hook(hook)
    if strict:
        return strict
    t = re.sub(r"[\U00010000-\U0010ffff\u2600-\u27bf\ufe0f]", "", hook)
    t = re.sub(r"\s*\(@[^)]*\)", "", t)
    t = re.sub(r"#\w+", "", t)
    t = re.sub(r"\s+", " ", t).strip(" \"'.!-")
    if "@" in t or "#" in t or "?" in t or not (12 <= len(t) <= 70):
        return None
    if re.match(r"^(can|could|will|would|what|how|why|who|did|does|is|are)\b", t, re.I):
        return None
    return t


def snap_reactions_to_sentences(clips: List[Dict[str, Any]], segments: List[Dict[str, Any]],
                                words: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Ensures reaction (original-audio) clips start and end on complete sentences, never mid-conversation."""
    sent_ends = [w["end"] for w in words if re.search(r"[.!?]$", w["word"])] or [s["end"] for s in segments]
    sent_starts = [segments[0]["start"]] if segments else []
    for i, w in enumerate(words):
        if i > 0 and re.search(r"[.!?]$", words[i - 1]["word"]):
            sent_starts.append(w["start"])
    if not sent_starts:
        sent_starts = [s["start"] for s in segments]

    reaction_idxs = [i for i, c in enumerate(clips) if c.get("mode") == "reaction"]
    # Cap reaction inserts at 2 (keep the latest/climax ones) so AI narration carries the story
    keep_reactions = set(reaction_idxs[-2:])

    out: List[Dict[str, Any]] = []
    for i, c in enumerate(clips):
        if c.get("mode") != "reaction" or i not in keep_reactions:
            out.append({**c, "mode": "narrate"} if c.get("narration") else c)
            continue
        ns = _snap(c["start"], sent_starts)
        later = [e for e in sent_ends if ns + 2.8 <= e <= ns + 9.0]
        ne = min(later, key=lambda e: abs(e - c["end"])) if later else _snap(c["end"], sent_ends)
        if ne - ns < 2.5:
            ne = c["end"]
            ns = c["start"]
        out.append({**c, "start": round(ns, 2), "end": round(ne, 2), "mode": "reaction"})
    return out


def trim_clips_to_words(clips: List[Dict[str, Any]], words: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Tightens each clip's start/end to actual spoken words to eliminate dead-air pauses."""
    if not words:
        return clips
    out: List[Dict[str, Any]] = []
    for c in clips:
        inside = [w for w in words if w["start"] >= c["start"] - 0.05 and w["end"] <= c["end"] + 0.15]
        if len(inside) >= 2:
            ns = max(c["start"], round(inside[0]["start"] - 0.12, 2))
            ne = min(c["end"], round(inside[-1]["end"] + 0.18, 2))
            if ne - ns >= 2.5:
                out.append({**c, "start": ns, "end": ne})
                continue
        out.append(c)
    return out


def pick_moments(segments: List[Dict[str, Any]], source_title: str, creator_name: str,
                 source_duration: float, budget: float) -> Dict[str, Any]:
    last_exc: Optional[Exception] = None
    for max_words in (2400, 1400):
        prompt = build_pick_prompt(source_title, creator_name, segments, source_duration, max_words=max_words)
        try:
            raw = nr._extract_json(nr.chat_completion(PICK_SYSTEM, prompt))
            clips = validate_clips(raw.get("clips"), segments, source_duration, budget)
            teaser = raw.get("teaser_start")
            try:
                teaser = float(teaser)
            except (TypeError, ValueError):
                teaser = clips[-1]["start"]
            return {
                "spoken_hook": clean_spoken_hook(raw.get("spoken_hook")) or fallback_spoken_hook(source_title, creator_name),
                "title_hook": clean_highlight_title(raw.get("title_hook")),
                "description": str(raw.get("description") or "").strip(),
                "teaser_start": max(0.0, min(teaser, source_duration - 5.0)),
                "clips": clips,
            }
        except Exception as exc:  # noqa: BLE001
            last_exc = exc
            log(f"moment picking failed (max_words={max_words}), retrying: {exc}")
    raise RuntimeError(f"could not pick moments: {last_exc}")


# ---------------------------------------------------------------------------
# 3. Hook voice, captions, render
# ---------------------------------------------------------------------------

def synth_voice_line(text: str, stem: str, work: Path, pitch: str = "+2Hz") -> Path:
    """Synthesizes speech with warm studio-mic EQ and compression, keeping natural tail breath."""
    mp3 = work / f"{stem}.mp3"
    asyncio.run(nr._tts_line(text, HOOK_VOICE, HOOK_RATE, mp3, pitch=pitch))
    wav = work / f"{stem}.wav"
    run([
        "ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3),
        "-af", f"{STUDIO_MIC_AF},silenceremove=start_periods=1:start_threshold=-45dB",
        "-ar", "44100", "-ac", "2", str(wav),
    ])
    return wav


def synth_hook(text: str, work: Path) -> Path:
    return synth_voice_line(text, "hook", work, pitch="+1Hz")


def caption_cues(clips: List[Dict[str, Any]], words: List[Dict[str, Any]], intro: float,
                 per_chunk: int = 3) -> List[Tuple[float, float, str]]:
    """Maps the real spoken words of each clip onto the output timeline in 2-3 word chunks."""
    cues: List[Tuple[float, float, str]] = []
    cursor = intro
    for c in clips:
        inside = [w for w in words if w["start"] >= c["start"] - 0.05 and w["end"] <= c["end"] + 0.15]
        chunk: List[Dict[str, Any]] = []
        for w in inside:
            chunk.append(w)
            if len(chunk) >= per_chunk or re.search(r"[.!?,]$", w["word"]):
                cues.append(_cue(chunk, c, cursor))
                chunk = []
        if chunk:
            cues.append(_cue(chunk, c, cursor))
        cursor += c["end"] - c["start"]
    # no cue may run into the next one
    fixed = []
    for i, (s, e, t) in enumerate(cues):
        if i + 1 < len(cues):
            e = min(e, cues[i + 1][0])
        if e - s >= 0.08:
            fixed.append((s, e, t))
    return fixed


def _cue(chunk: List[Dict[str, Any]], clip: Dict[str, Any], cursor: float) -> Tuple[float, float, str]:
    s = cursor + max(0.0, chunk[0]["start"] - clip["start"])
    e = cursor + min(clip["end"], chunk[-1]["end"] + 0.12) - clip["start"]
    text = " ".join(w["word"] for w in chunk).strip()
    return (round(s, 3), round(max(e, s + 0.25), 3), text)


def _t(t: float) -> str:
    return nr._ass_time(t)


def word_highlight_cues(clips: List[Dict[str, Any]], words: List[Dict[str, Any]], intro: float,
                         per_chunk: int = 3) -> List[Tuple[float, float, str]]:
    """Builds Hormozi-style per-word yellow-highlighted ASS cues for 2-3 word chunks."""
    cues: List[Tuple[float, float, str]] = []
    cursor = intro
    clean = lambda s: s.upper().replace("{", "(").replace("}", ")").replace("\\", "/")  # noqa: E731
    for c in clips:
        beat_dur = float(c.get("out_dur") or (c["end"] - c["start"]))
        if c.get("mode") == "narrate" and c.get("narration"):
            toks = c["narration"].split()
            span = max(0.2, beat_dur)
            weights = [len(t) + 1 for t in toks]
            total_w = float(sum(weights)) or 1.0
            cur_t = c["start"]
            inside = []
            for t, w in zip(toks, weights):
                d = span * w / total_w
                inside.append({"start": round(cur_t, 3), "end": round(cur_t + d, 3), "word": t})
                cur_t += d
            clip_end_ref = c["start"] + span
        else:
            inside = [w for w in words if w["start"] >= c["start"] - 0.05 and w["end"] <= c["end"] + 0.15]
            clip_end_ref = c["end"]

        chunks: List[List[Dict[str, Any]]] = []
        cur_chunk: List[Dict[str, Any]] = []
        for w in inside:
            cur_chunk.append(w)
            if len(cur_chunk) >= per_chunk or re.search(r"[.!?,]$", w["word"]):
                chunks.append(cur_chunk)
                cur_chunk = []
        if cur_chunk:
            chunks.append(cur_chunk)

        for chunk in chunks:
            chunk_end = cursor + min(clip_end_ref, chunk[-1]["end"] + 0.12) - c["start"]
            for idx, w in enumerate(chunk):
                ws = cursor + max(0.0, w["start"] - c["start"])
                if idx + 1 < len(chunk):
                    we = cursor + max(0.0, chunk[idx + 1]["start"] - c["start"])
                else:
                    we = chunk_end
                we = max(we, ws + 0.08)
                parts = []
                for j, cw in enumerate(chunk):
                    tok = clean(cw["word"])
                    if j == idx:
                        parts.append(r"{\c&H0000D5FF&\fscx112\fscy112}" + tok + r"{\c&H00FFFFFF&\fscx100\fscy100}")
                    else:
                        parts.append(tok)
                cues.append((round(ws, 3), round(we, 3), " ".join(parts)))
        cursor += beat_dur

    fixed: List[Tuple[float, float, str]] = []
    for i, (s, e, t) in enumerate(cues):
        if i + 1 < len(cues):
            e = min(e, cues[i + 1][0])
        if e - s >= 0.06:
            fixed.append((s, e, t))
    return fixed


def build_ass(hook: str, hook_end: float, cues: List[Tuple[float, float, str]],
              badges: List[Tuple[float, float, str]], font: str = "Montserrat",
              raw_ass_cues: bool = False) -> str:
    cap_size = 54 if OUT_W <= 1080 else 60
    hook_size = cap_size + 10
    header = (
        "[Script Info]\nScriptType: v4.00+\n"
        f"PlayResX: {OUT_W}\nPlayResY: {OUT_H}\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n"
        "[V4+ Styles]\n"
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
        "Alignment, MarginL, MarginR, MarginV, Encoding\n"
        f"Style: Hook,{font},{hook_size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H90000000,"
        f"-1,0,0,0,100,100,1,0,1,6,3,5,84,84,0,1\n"
        f"Style: Cap,{font},{cap_size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,"
        f"-1,0,0,0,100,100,0,0,1,6,4,2,80,80,{int(OUT_H * 0.20)},1\n"
        f"Style: Badge,{font},29,&H0000D5FF,&H0000D5FF,&H480A0D14,&H00000000,"
        f"-1,0,0,0,100,100,1.5,0,3,11,0,7,52,52,72,1\n\n"
        "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    )
    clean = lambda s: s.upper().replace("{", "(").replace("}", ")").replace("\\", "/")  # noqa: E731
    ev = []
    # Visual hook: 3-4 word punchy chunks with pop-in and alternating yellow/white emphasis
    hw = hook.split()
    groups = [hw[i:i + 4] for i in range(0, len(hw), 4)]
    if len(groups) > 1 and len(groups[-1]) <= 1:
        groups[-2].extend(groups.pop())
    weights = [sum(len(w) + 1 for w in g) for g in groups]
    total_w = float(sum(weights)) or 1.0
    cur, span = 0.08, max(0.5, hook_end - 0.35)
    for idx, (g, w) in enumerate(zip(groups, weights)):
        d = span * w / total_w
        end = hook_end if g is groups[-1] else cur + d
        pop = r"\fscx115\fscy115\t(0,130,\fscx100\fscy100)"
        col = r"\c&H0000D5FF&" if idx % 2 == 0 else r"\c&H00FFFFFF&"
        ev.append(f"Dialogue: 1,{_t(cur)},{_t(end)},Hook,,0,0,0,,{{{pop}{col}}}{clean(' '.join(g))}")
        cur += d
    for s, e, t in cues:
        ev.append(f"Dialogue: 1,{_t(s)},{_t(e)},Cap,,0,0,0,,{t if raw_ass_cues else clean(t)}")
    for s, e, t in badges:
        if t:
            ev.append(f"Dialogue: 0,{_t(s)},{_t(e)},Badge,,0,0,0,,{clean(t)}")
    return header + "\n".join(ev) + "\n"


VF = (f"scale={OUT_W}:{OUT_H}:force_original_aspect_ratio=increase,crop={OUT_W}:{OUT_H},"
      f"setsar=1,fps={FPS}")
WHOOSH_SFX = ROOT_DIR / "assets" / "sfx" / "whoosh.mp3"


def render_teaser(source: Path, start: float, hook_wav: Path, dur: float, out: Path) -> None:
    fade_st = max(0.0, dur - 0.05)
    af = (f"[1:a]aresample=44100,adelay=100|100,volume={HOOK_VOLUME},apad,atrim=0:{dur:.3f},"
          f"afade=t=out:st={fade_st:.3f}:d=0.05[a]")
    run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{start:.3f}", "-t", f"{dur:.3f}", "-i", str(source),
         "-i", str(hook_wav), "-filter_complex",
         f"[0:v]{VF},eq=contrast=1.12:brightness=-0.06:saturation=1.18,tpad=stop_mode=clone:stop_duration=2,"
         f"trim=0:{dur:.3f}[v];{af}",
         "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
         "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-ar", "44100", "-ac", "2", "-t", f"{dur:.3f}", str(out)])


def render_narrated_beat(source: Path, clip: Dict[str, Any], voice_wav: Path, dur: float, out: Path) -> None:
    """Renders AI-narrated story beat over muted, window-matched source video."""
    fade_st = max(0.0, dur - 0.04)
    af = (f"[2:a]aresample=44100,volume={HOOK_VOLUME},apad,atrim=0:{dur:.3f},"
          f"afade=t=in:d=0.04,afade=t=out:st={fade_st:.3f}:d=0.04[a]")
    span = clip["end"] - clip["start"]
    if span >= dur + 2.0:
        half = dur / 2.0
        mid = clip["start"] + span * 0.5
        run(["ffmpeg", "-y", "-loglevel", "error",
             "-ss", f"{clip['start']:.3f}", "-t", f"{half:.3f}", "-i", str(source),
             "-ss", f"{mid:.3f}", "-t", f"{dur - half:.3f}", "-i", str(source),
             "-i", str(voice_wav), "-filter_complex",
             f"[0:v]{VF},eq=contrast=1.08:saturation=1.14,trim=0:{half:.3f},setpts=PTS-STARTPTS[v0];"
             f"[1:v]{VF},eq=contrast=1.08:saturation=1.14,trim=0:{dur - half:.3f},setpts=PTS-STARTPTS[v1];"
             f"[v0][v1]concat=n=2:v=1:a=0,tpad=stop_mode=clone:stop_duration=2,trim=0:{dur:.3f}[v];{af}",
             "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
             "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-ar", "44100", "-ac", "2", "-t", f"{dur:.3f}", str(out)])
    else:
        af1 = af.replace("[2:a]", "[1:a]")
        run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{clip['start']:.3f}", "-t", f"{dur:.3f}", "-i", str(source),
             "-i", str(voice_wav), "-filter_complex",
             f"[0:v]{VF},eq=contrast=1.08:saturation=1.14,tpad=stop_mode=clone:stop_duration=2,"
             f"trim=0:{dur:.3f}[v];{af1}",
             "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
             "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-ar", "44100", "-ac", "2", "-t", f"{dur:.3f}", str(out)])


def render_clip(source: Path, clip: Dict[str, Any], out: Path) -> None:
    dur = clip["end"] - clip["start"]
    fade_st = max(0.0, dur - 0.04)
    run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{clip['start']:.3f}", "-t", f"{dur:.3f}", "-i", str(source),
         "-vf", f"{VF},eq=contrast=1.08:saturation=1.14",
         "-af", f"aresample=44100,apad,atrim=0:{dur:.3f},afade=t=in:d=0.04,afade=t=out:st={fade_st:.3f}:d=0.04",
         "-t", f"{dur:.3f}",
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p",
         "-c:a", "aac", "-b:a", "256k", "-ar", "44100", "-ac", "2", str(out)])


def finish(parts: List[Path], ass: Path, out: Path, work: Path, duration: float,
           intro: float = 0.0, bgm: Optional[Path] = None) -> None:
    lst = work / "parts.txt"
    lst.write_text("".join(f"file '{p.as_posix()}'\n" for p in parts), encoding="utf-8")
    joined = work / "joined.mp4"
    run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(joined)])
    ass_arg = ass.as_posix().replace(":", r"\:")
    fonts_arg = FONTS_DIR.as_posix().replace(":", r"\:")
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(joined)]
    extra_audio_inputs: List[str] = []
    idx = 1
    if intro > 0.5 and WHOOSH_SFX.exists():
        delay_ms = max(0, int((intro - 0.15) * 1000))
        cmd += ["-i", str(WHOOSH_SFX)]
        extra_audio_inputs.append(f"[{idx}:a]aresample=44100,adelay={delay_ms}|{delay_ms},volume=0.28[sfx]")
        idx += 1
    if bgm and bgm.exists():
        cmd += ["-stream_loop", "-1", "-i", str(bgm)]
        extra_audio_inputs.append(f"[{idx}:a]aresample=44100,volume={BGM_VOLUME:.3f}[bg]")
        idx += 1

    if extra_audio_inputs:
        labels = "[0:a]" + "".join(f"[{s.split('[')[-1]}" for s in extra_audio_inputs)
        n_in = 1 + len(extra_audio_inputs)
        fc = (
            f"[0:v]subtitles='{ass_arg}':fontsdir='{fonts_arg}'[v];"
            + ";".join(extra_audio_inputs) + ";"
            + f"{labels}amix=inputs={n_in}:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100[a]"
        )
        cmd += ["-filter_complex", fc, "-map", "[v]", "-map", "[a]"]
    else:
        cmd += [
            "-vf", f"subtitles='{ass_arg}':fontsdir='{fonts_arg}'",
            "-af", "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100",
        ]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-t", f"{duration:.3f}", str(out)]
    run(cmd)


def update_metadata(path: Path, title: str, plan: Dict[str, Any], duration: float) -> None:
    meta: Dict[str, Any] = {}
    if path.exists():
        try:
            meta = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            meta = {}
    meta.pop("stages", None)
    meta.update({
        "title": title,
        "description": plan["description"] or plan["spoken_hook"],
        "highlight_clip": True,
        "narrated_recap": False,
        "original_audio": True,
        "spoken_hook": plan["spoken_hook"],
        "aspect_ratio": ASPECT,
        "resolution": f"{OUT_W}x{OUT_H}",
        "duration_seconds": round(duration, 2),
        "clips": plan["clips"],
    })
    path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Render a woo's clips highlight Short with a narrated hook")
    ap.add_argument("--raw-video", required=True, type=Path)
    ap.add_argument("--creator", required=True)
    ap.add_argument("--source-title", required=True)
    ap.add_argument("--fallback-title", required=True)
    ap.add_argument("--catalog", type=Path, default=ROOT_DIR / "creator_catalog.json")
    ap.add_argument("--metadata", type=Path, default=ROOT_DIR / "metadata.json")
    ap.add_argument("--output", type=Path, required=True)
    ap.add_argument("--title-out", type=Path, default=ROOT_DIR / ".recap_title.txt")
    ap.add_argument("--keep-work", action="store_true")
    args = ap.parse_args(argv)

    creator_info = json.loads(args.catalog.read_text(encoding="utf-8"))["creators"][args.creator]
    creator_name = creator_info.get("name", args.creator)
    work = Path(tempfile.mkdtemp(prefix="highlight_"))
    try:
        source_duration = nr.probe_duration(args.raw_video)
        log(f"source: {args.raw_video} ({source_duration:.0f}s)")
        if source_duration < 120:
            raise RuntimeError(f"source is only {source_duration:.0f}s; need the full video to pick highlights")

        segments, words = transcribe_with_words(args.raw_video, work)
        log(f"transcript: {len(segments)} segments, {len(words)} timed words")
        if len(segments) < 8:
            raise RuntimeError("transcript too short to pick highlights")
        if not words:
            words = words_from_segments(segments)

        # hook first, so the clip budget knows how long the intro is
        draft_hook = fallback_spoken_hook(args.source_title, creator_name)
        log("picking highlight moments from transcript via LLM...")
        plan = pick_moments(segments, args.source_title, creator_name, source_duration, CLIP_BUDGET[1])
        log(f"picked {len(plan['clips'])} candidate beats; snapping reactions to full sentences...")
        plan["clips"] = snap_reactions_to_sentences(plan["clips"], segments, words)
        plan["clips"] = [
            trim_clips_to_words([c], words)[0] if c.get("mode") == "reaction" else c
            for c in plan["clips"]
        ]
        hook_wav = synth_hook(plan["spoken_hook"] or draft_hook, work)
        intro = round(nr.probe_duration(hook_wav) + 0.45, 2)

        # Synthesize AI narration for "narrate" beats with natural breathing room
        beat_wavs: Dict[int, Path] = {}
        total_body = 0.0
        for i, c in enumerate(plan["clips"]):
            if c.get("mode") == "narrate" and c.get("narration"):
                bw = synth_voice_line(c["narration"], f"beat_{i:02d}", work)
                beat_wavs[i] = bw
                c["out_dur"] = round(nr.probe_duration(bw) + 0.38, 2)
            else:
                c["out_dur"] = round(c["end"] - c["start"], 2)
            total_body += c["out_dur"]

        # Fit within MAX_SECONDS by trimming reaction beats if needed
        budget = MAX_SECONDS - intro
        if total_body > budget:
            excess = total_body - budget
            for c in reversed(plan["clips"]):
                if excess <= 0:
                    break
                if c.get("mode") == "reaction" and c["out_dur"] > 3.5:
                    cut = min(excess, c["out_dur"] - 3.0)
                    c["end"] = round(c["end"] - cut, 2)
                    c["out_dur"] = round(c["end"] - c["start"], 2)
                    excess -= cut

        log(f"hook ({intro:.1f}s, {HOOK_VOICE}): {plan['spoken_hook']}")
        for c in plan["clips"]:
            log(f"  [{c.get('mode', 'reaction').upper()}] {c['start']:.1f}-{c['end']:.1f}s (out {c['out_dur']:.1f}s) [{c['badge']}] {c.get('narration', '')}")

        log("rendering teaser shot...")
        parts = [work / "p00_teaser.mp4"]
        render_teaser(args.raw_video, plan["teaser_start"], hook_wav, intro, parts[0])
        badges: List[Tuple[float, float, str]] = []
        cursor = intro
        for i, c in enumerate(plan["clips"]):
            dur = float(c["out_dur"])
            p = work / f"p{i + 1:02d}.mp4"
            if i in beat_wavs:
                log(f"rendering narrated beat {i + 1}/{len(plan['clips'])} ({dur:.1f}s)...")
                render_narrated_beat(args.raw_video, c, beat_wavs[i], dur, p)
            else:
                log(f"rendering reaction clip {i + 1}/{len(plan['clips'])} ({c['start']:.1f}-{c['end']:.1f}s)...")
                render_clip(args.raw_video, c, p)
            parts.append(p)
            badges.append((cursor, cursor + dur, c["badge"]))
            cursor += dur
        duration = round(cursor, 2)

        log("generating subtitles and muxing final output...")
        ass = work / "captions.ass"
        cues = word_highlight_cues(plan["clips"], words, intro)
        ass.write_text(build_ass(plan["spoken_hook"], intro, cues, badges, raw_ass_cues=True),
                       encoding="utf-8")
        args.output.parent.mkdir(parents=True, exist_ok=True)
        finish(parts, ass, args.output, work, duration, intro=intro, bgm=nr.pick_bgm(creator_info))

        title = nr.package_title(plan["title_hook"], args.fallback_title, creator_info)
        update_metadata(args.metadata, title, plan, duration)
        args.title_out.write_text(title, encoding="utf-8")
        log(f"done: {args.output} ({duration:.1f}s, {OUT_W}x{OUT_H}) | title: {title}")
        return 0
    except Exception as exc:  # noqa: BLE001
        log(f"FAILED: {exc}")
        return 1
    finally:
        if not args.keep_work:
            shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
