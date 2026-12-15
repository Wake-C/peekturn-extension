#!/usr/bin/env python3
"""Build Peekturn for YouTube's compact offline MIT ECDICT asset.

Extracts ~30,000 highest-frequency English words with phonetic transcription
and concise Chinese translations from pinned upstream skywind3000/ECDICT.

Usage:
  python3 scripts/build-ecdict.py [--source /path/to/ecdict.csv] [--limit 32000]
"""
import argparse
import csv
import json
import pathlib
import re
import shutil
import tempfile
import urllib.request

REVISION = "bc015ed2e24a7abef49fc6dbbb7fe32c1dadaf8b"
BASE = f"https://raw.githubusercontent.com/skywind3000/ECDICT/{REVISION}"
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT_JSON = ROOT / "src/data/ecdict-compact.json"
OUT_LICENSE = ROOT / "licenses/LICENSE-ECDICT.txt"

WORD_RE = re.compile(r"^[a-z][a-z'-]{0,23}$")
EXAM_TAGS = {"zk", "gk", "cet4", "cet6", "ky", "toefl", "ielts", "gre"}


def parse_int(value):
    try:
        n = int(value)
        return n if n > 0 else 0
    except (TypeError, ValueError):
        return 0


def clean_translation(raw):
    lines = []
    for line in raw.replace("\\n", "\n").splitlines():
        item = re.sub(r"\s+", " ", line).strip()
        if not item:
            continue
        lines.append(item)
    if not lines:
        return ""
    # Prefer core meanings first; cap at 3 concise lines (~140 chars max)
    primary = [l for l in lines if not l.startswith("[")]
    chosen = (primary or lines)[:3]
    text = "\n".join(chosen)
    if len(text) > 160:
        text = text[:157].rstrip(" ,;，；") + "…"
    return text


def rank_score(row):
    oxford = 1 if row.get("oxford") == "1" else 0
    collins = parse_int(row.get("collins"))
    tags = set((row.get("tag") or "").split())
    exam_hits = len(tags & EXAM_TAGS)
    bnc = parse_int(row.get("bnc"))
    frq = parse_int(row.get("frq"))

    # Lower score = higher priority
    freq = min(v for v in (bnc, frq) if v > 0) if (bnc or frq) else 999999
    tier = 4
    if oxford:
        tier = 0
    elif collins >= 2:
        tier = 1
    elif exam_hits > 0:
        tier = 2
    elif collins == 1 or freq <= 30000:
        tier = 3
    return (tier, -collins, -exam_hits, freq, len(row["word"]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=pathlib.Path)
    parser.add_argument("--limit", type=int, default=32000)
    args = parser.parse_args()

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_LICENSE.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="peekturn-ecdict-") as tmp:
        source = args.source or (pathlib.Path(tmp) / "ecdict.csv")
        if not args.source:
            print(f"Downloading ECDICT CSV ({REVISION[:10]})...")
            with urllib.request.urlopen(f"{BASE}/ecdict.csv", timeout=60) as resp, source.open("wb") as out:
                shutil.copyfileobj(resp, out)

        candidates = {}
        with source.open(encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream)
            for row in reader:
                word = (row.get("word") or "").strip()
                key = word.lower()
                if not WORD_RE.match(key):
                    continue
                # Skip proper nouns unless also common lowercase
                if word != key and key in candidates:
                    continue
                translation = clean_translation(row.get("translation") or "")
                if not translation:
                    continue
                phonetic = (row.get("phonetic") or "").strip()
                score = rank_score(row)
                existing = candidates.get(key)
                if existing is None or score < existing[0]:
                    candidates[key] = (score, phonetic, translation)

        ranked = sorted(candidates.items(), key=lambda kv: (kv[1][0], kv[0]))[: args.limit]
        # Store deterministically sorted by key for clean diffs
        compact = {}
        for key, (_, phonetic, translation) in sorted(ranked, key=lambda kv: kv[0]):
            compact[key] = [phonetic, translation] if phonetic else ["", translation]

        OUT_JSON.write_text(json.dumps(compact, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

        local_license = pathlib.Path("/Users/IdeaProjects/Solo/peekturn/app/src/main/assets/dict/LICENSE-ECDICT.txt")
        if local_license.exists():
            shutil.copyfile(local_license, OUT_LICENSE)
        else:
            with urllib.request.urlopen(f"{BASE}/LICENSE", timeout=30) as resp:
                OUT_LICENSE.write_bytes(resp.read())

        size_mb = OUT_JSON.stat().st_size / (1024 * 1024)
        print(f"Wrote {len(compact)} entries to {OUT_JSON} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
