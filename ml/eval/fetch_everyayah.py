"""Download the small local evaluation set (product owner approved, 2026-12-01).

Per-ayah MP3s from everyayah.com for two reciters. Saved under .cache/eval/audio (git-ignored);
never committed or rehosted. Usage: uv run python ml/eval/fetch_everyayah.py
"""

import sys
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / ".cache" / "eval" / "audio"
RECITERS = {"alafasy": "Alafasy_128kbps", "husary": "Husary_128kbps"}
AYAHS = {1: 7, 103: 3, 112: 4, 113: 5, 114: 6}


def main() -> int:
    total = 0
    with httpx.Client(
        timeout=60, headers={"User-Agent": "tadabbur-eval/0.1"}, follow_redirects=True
    ) as c:
        for short, folder in RECITERS.items():
            (OUT / short).mkdir(parents=True, exist_ok=True)
            for surah, count in AYAHS.items():
                for ayah in range(1, count + 1):
                    name = f"{surah:03d}{ayah:03d}.mp3"
                    dest = OUT / short / name
                    if dest.exists() and dest.stat().st_size > 1000:
                        total += dest.stat().st_size
                        continue
                    r = c.get(f"https://everyayah.com/data/{folder}/{name}")
                    r.raise_for_status()
                    dest.write_bytes(r.content)
                    total += len(r.content)
                    time.sleep(0.2)  # be gentle with the server
    print(
        f"eval audio: {sum(AYAHS.values()) * len(RECITERS)} files, {total / 1e6:.1f} MB in {OUT}",
        file=sys.stderr,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
