import asyncio
import json
import shutil
import subprocess
import sys

import edge_tts

BACKUP_VOICES = [
    ("en-US-AndrewNeural", "+15%", "+0Hz"),
    ("en-US-AndrewMultilingualNeural", "+14%", "+0Hz"),
    ("en-US-SteffanNeural", "+14%", "+0Hz"),
    ("en-US-BrianMultilingualNeural", "+14%", "+0Hz"),
]


async def synth(item, voice, rate, pitch):
    comm = edge_tts.Communicate(
        item["text"],
        voice,
        rate=rate,
        pitch=pitch,
        boundary="WordBoundary",
        connect_timeout=8,
        receive_timeout=15,
        max_retries=1,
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


def fallback_espeak(item):
    espeak = shutil.which("espeak-ng") or shutil.which("espeak")
    ffmpeg = shutil.which("ffmpeg")
    if not espeak or not ffmpeg:
        return None
    wav_tmp = item["mp3"] + ".espeak.wav"
    res = subprocess.run(
        [espeak, "-v", "en-us", "-s", "175", "-w", wav_tmp, item["text"]],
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
    out = []
    for n, item in enumerate(items):
        print(f"[tts] {n + 1}/{len(items)} {item['text'][:40]!r}", file=sys.stderr, flush=True)
        if n > 0:
            # Small stagger keeps shared runners below Microsoft's rapid-socket throttle.
            await asyncio.sleep(0.22)
        candidates = [(item["voice"], item.get("rate", "+14%"), item.get("pitch", "+0Hz"))]
        for bv, br, bp in BACKUP_VOICES:
            if (bv, br, bp) not in candidates:
                candidates.append((bv, br, bp))
        last = None
        for attempt, (v_name, v_rate, v_pitch) in enumerate(candidates):
            try:
                out.append(await synth(item, v_name, v_rate, v_pitch))
                break
            except Exception as exc:  # noqa: BLE001
                last = exc
                print(
                    f"[tts] retry {attempt + 1}/{len(candidates)} ({v_name}) after: {str(exc)[:110]}",
                    file=sys.stderr,
                    flush=True,
                )
                await asyncio.sleep(0.8 + attempt * 0.9)
        else:
            offline = fallback_espeak(item)
            if offline:
                out.append(offline)
            else:
                print(f"[tts] failed all voices: {last}", file=sys.stderr, flush=True)
                out.append({"ok": False, "error": str(last)})
    json.dump(out, sys.stdout)


asyncio.run(main())
