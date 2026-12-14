import asyncio
import json
import shutil
import subprocess
import sys

import edge_tts

FEMALE_VOICES = [
    "en-US-AvaNeural",
    "en-US-EmmaNeural",
    "en-US-JennyNeural",
    "en-US-AriaNeural",
]

MALE_VOICES = [
    "en-US-AndrewNeural",
    "en-US-BrianNeural",
    "en-US-GuyNeural",
    "en-US-ChristopherNeural",
]


async def synth_one(item, voice, rate, pitch):
    comm = edge_tts.Communicate(
        item["text"],
        voice,
        rate=rate,
        pitch=pitch,
        boundary="WordBoundary",
        connect_timeout=12,
        receive_timeout=25,
        max_retries=2,
    )
    words = []
    audio = bytearray()
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            audio.extend(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            start = chunk["offset"] / 1e7
            words.append(
                {
                    "text": chunk["text"],
                    "start": round(start, 4),
                    "end": round(start + chunk["duration"] / 1e7, 4),
                }
            )
    if len(audio) < 400:
        raise RuntimeError("empty audio stream returned")
    with open(item["mp3"], "wb") as fh:
        fh.write(audio)
    return {"ok": True, "words": words, "bytes": len(audio), "voice": voice}


async def synth_batch_with_single_voice(items, voice, rate, pitch):
    results = []
    for n, item in enumerate(items):
        if n > 0:
            await asyncio.sleep(0.25)
        last = None
        for attempt in range(4):
            try:
                res = await synth_one(item, voice, rate, pitch)
                results.append(res)
                break
            except Exception as exc:  # noqa: BLE001
                last = exc
                print(
                    f"[tts] line {n + 1}/{len(items)} retry {attempt + 1}/4 ({voice}): {str(exc)[:110]}",
                    file=sys.stderr,
                    flush=True,
                )
                await asyncio.sleep(0.7 + attempt * 0.9)
        else:
            return None, last
    return results, None


def fallback_espeak(item):
    espeak = shutil.which("espeak-ng") or shutil.which("espeak")
    ffmpeg = shutil.which("ffmpeg")
    if not espeak or not ffmpeg:
        return None
    wav_tmp = item["mp3"] + ".espeak.wav"
    res = subprocess.run(
        [espeak, "-v", "en-us", "-s", "170", "-w", wav_tmp, item["text"]],
        capture_output=True,
    )
    if res.returncode != 0:
        return None
    conv = subprocess.run(
        [ffmpeg, "-y", "-v", "error", "-i", wav_tmp, "-c:a", "libmp3lame", "-b:a", "96k", item["mp3"]],
        capture_output=True,
    )
    if conv.returncode != 0:
        return None
    return {"ok": True, "words": [], "bytes": 1, "voice": "espeak"}


async def main():
    with open(sys.argv[1], encoding="utf-8") as fh:
        items = json.load(fh)
    if not items:
        json.dump([], sys.stdout)
        return

    first = items[0]
    primary_voice = first["voice"]
    rate = first.get("rate", "+10%")
    pitch = first.get("pitch", "+0Hz")
    gender = str(first.get("gender") or ("female" if any(v in primary_voice for v in ["Ava", "Emma", "Jenny", "Aria", "Michelle"]) else "male")).lower()
    pool = FEMALE_VOICES if gender == "female" else MALE_VOICES
    candidates = [primary_voice] + [v for v in pool if v != primary_voice]

    last_err = None
    for v_idx, v_name in enumerate(candidates):
        print(f"[tts] synthesizing all {len(items)} lines with single {gender} voice: {v_name} ({rate}, {pitch})", file=sys.stderr, flush=True)
        batch, err = await synth_batch_with_single_voice(items, v_name, rate, pitch)
        if batch is not None:
            json.dump(batch, sys.stdout)
            return
        last_err = err
        print(f"[tts] switching ENTIRE episode to next {gender} voice after failure on {v_name}: {str(err)[:110]}", file=sys.stderr, flush=True)
        await asyncio.sleep(1.0 + v_idx * 0.5)

    out = []
    for item in items:
        offline = fallback_espeak(item)
        out.append(offline if offline else {"ok": False, "error": str(last_err)})
    json.dump(out, sys.stdout)


asyncio.run(main())
