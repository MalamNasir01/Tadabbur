"""Entry point for Cloud Run Jobs: `python -m tadabbur_jobs <job> [options]`."""

import sys

from . import ingest_quran

JOBS = (
    "ingest_quran",
    "ingest_tafsir",
    "ingest_ihya",
    "mushaf_layout",
    "embed_passages",
    "draft_reflections",
    "ingest_hadith",
    "ingest_licensed_books",
    "ingest_videos",
)


def main(argv: list[str]) -> int:
    if not argv or argv[0] not in JOBS:
        print(f"usage: python -m tadabbur_jobs [{'|'.join(JOBS)}] [options]", file=sys.stderr)
        return 2
    job, rest = argv[0], argv[1:]
    if job == "ingest_quran":
        return ingest_quran.main(rest)
    if job == "ingest_tafsir":
        from . import ingest_tafsir

        return ingest_tafsir.main(rest)
    if job == "ingest_ihya":
        from . import ingest_ihya

        return ingest_ihya.main(rest)
    if job == "mushaf_layout":
        from . import mushaf_layout

        return mushaf_layout.main(rest)
    if job in ("embed_passages", "draft_reflections"):
        from tadabbur_reflection.jobs import main as reflection_jobs

        return reflection_jobs([job, *rest])
    print(f"{job}: not implemented yet (needs a licensed source or API key; see OPEN_ITEMS)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
