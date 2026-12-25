#!/usr/bin/env python3
"""Generate Google Translate zh-CN pronunciation MP3s for every flashcard.

Reads src/data/flashcards.json and writes public/audio/<card.id>.mp3.
Existing files are skipped unless --force is passed.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

from gtts import gTTS

ROOT = Path(__file__).resolve().parents[1]
CARDS_PATH = ROOT / "src" / "data" / "flashcards.json"
AUDIO_DIR = ROOT / "public" / "audio"
MIN_BYTES = 1024


def is_valid_mp3(path: Path) -> bool:
    if not path.is_file() or path.stat().st_size <= MIN_BYTES:
        return False
    header = path.read_bytes()[:3]
    return header == b"ID3" or (len(header) >= 2 and header[0] == 0xFF and (header[1] & 0xE0) == 0xE0)


def generate_one(text: str, dest: Path, retries: int = 4) -> None:
    last_error: Exception | None = None
    tmp = dest.with_suffix(".mp3.part")
    for attempt in range(1, retries + 1):
        try:
            tts = gTTS(text=text, lang="zh-CN")
            tts.save(str(tmp))
            if not is_valid_mp3(tmp):
                raise RuntimeError(f"generated file failed validation: {tmp}")
            tmp.replace(dest)
            return
        except Exception as exc:  # noqa: BLE001 - retry any TTS/network failure
            last_error = exc
            if tmp.exists():
                tmp.unlink()
            time.sleep(min(2 ** attempt, 12))
    raise RuntimeError(f"failed to generate {dest.name}: {last_error}") from last_error


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true", help="Regenerate MP3s even if they already exist")
    args = parser.parse_args()

    cards = json.loads(CARDS_PATH.read_text(encoding="utf-8"))
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)

    generated = 0
    skipped = 0
    for index, card in enumerate(cards, start=1):
        card_id = card["id"]
        hanzi = card["hanzi"]
        dest = AUDIO_DIR / f"{card_id}.mp3"
        if not args.force and is_valid_mp3(dest):
            skipped += 1
            print(f"[{index}/{len(cards)}] skip {card_id}")
            continue
        print(f"[{index}/{len(cards)}] generate {card_id} ({hanzi})")
        generate_one(hanzi, dest)
        generated += 1
        time.sleep(0.15)

    missing = [card["id"] for card in cards if not is_valid_mp3(AUDIO_DIR / f"{card['id']}.mp3")]
    if missing:
        print(f"Missing or invalid audio for: {', '.join(missing)}", file=sys.stderr)
        return 1

    print(f"Done. generated={generated} skipped={skipped} total={len(cards)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
