"""Entry point for Cloud Run Jobs: `python -m tadabbur_jobs <job>`."""

import sys

JOBS = ("ingest_quran", "ingest_hadith", "ingest_licensed_books", "ingest_videos", "embed_passages")


def main(argv: list[str]) -> int:
    if len(argv) != 1 or argv[0] not in JOBS:
        print(f"usage: python -m tadabbur_jobs [{'|'.join(JOBS)}]", file=sys.stderr)
        return 2
    print(f"{argv[0]}: not implemented yet (M1/M2)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
