"""Synthesize one MP3 per scene with edge-tts and capture native word boundaries.

Usage: python3 scripts/tts_edge.py <storyboard.json> <out_dir>
Writes <out_dir>/<sceneId>.mp3 and <out_dir>/<sceneId>.words.json
(word offsets/durations in seconds, relative to the start of that scene's MP3).
"""
import asyncio
import json
import os
import sys

# edge-tts pins certifi's CA bundle; honour SSL_CERT_FILE (e.g. a corporate/agent proxy CA) when set.
_ca = os.environ.get("SSL_CERT_FILE")
if _ca and os.path.exists(_ca):
    import certifi

    certifi.where = lambda: _ca

import edge_tts  # noqa: E402

TICKS = 10_000_000  # edge-tts offsets are 100 ns ticks


async def synth(scene, tts, out_dir):
    comm = edge_tts.Communicate(
        scene["text"],
        tts.get("voice", "en-US-AndrewMultilingualNeural"),
        rate=tts.get("rate", "+0%"),
        pitch=tts.get("pitch", "+0Hz"),
        boundary="WordBoundary",
    )
    words = []
    mp3_path = os.path.join(out_dir, f"{scene['id']}.mp3")
    with open(mp3_path, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append(
                    {
                        "text": chunk["text"],
                        "start": chunk["offset"] / TICKS,
                        "end": (chunk["offset"] + chunk["duration"]) / TICKS,
                    }
                )
    with open(os.path.join(out_dir, f"{scene['id']}.words.json"), "w") as f:
        json.dump(words, f, indent=1)
    print(f"  tts {scene['id']}: {len(words)} words", flush=True)


async def main():
    board = json.load(open(sys.argv[1]))
    out_dir = sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    tts = board["meta"]["tts"]
    for scene in board["scenes"]:
        for attempt in range(4):
            try:
                await synth(scene, tts, out_dir)
                break
            except Exception as e:  # network hiccups: retry with backoff
                if attempt == 3:
                    raise
                print(f"  retry {scene['id']} after error: {e}", flush=True)
                await asyncio.sleep(2 ** attempt)


asyncio.run(main())
