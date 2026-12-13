import asyncio
import json
import sys

import edge_tts


async def synth(item):
    comm = edge_tts.Communicate(
        item["text"],
        item["voice"],
        rate=item.get("rate", "+0%"),
        pitch=item.get("pitch", "+0Hz"),
        boundary="WordBoundary",
        connect_timeout=10,
        receive_timeout=20,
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
    with open(item["mp3"], "wb") as fh:
        fh.write(audio)
    return {"ok": True, "words": words, "bytes": len(audio)}


async def main():
    with open(sys.argv[1], encoding="utf-8") as fh:
        items = json.load(fh)
    out = []
    for n, item in enumerate(items):
        print(f"[tts] {n + 1}/{len(items)} {item['text'][:40]!r}", file=sys.stderr, flush=True)
        last = None
        for attempt in range(3):
            try:
                out.append(await synth(item))
                break
            except Exception as exc:  # noqa: BLE001
                last = exc
                await asyncio.sleep(1.5 * (attempt + 1))
        else:
            print(f"[tts] failed: {last}", file=sys.stderr, flush=True)
            out.append({"ok": False, "error": str(last)})
    json.dump(out, sys.stdout)


asyncio.run(main())
