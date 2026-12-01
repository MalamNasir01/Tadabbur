# Recitation evaluation harness

Measures what CLAUDE.md §11.1 asks for: **WER**, **diacritised WER**, **mistake-detection precision / recall / F1**, and **latency**. Every session runs through the production streaming code (`tadabbur_speech.session.Session`), not a shortcut.

```bash
uv sync --all-packages --extra whisper --extra eval
uv run python ml/eval/fetch_everyayah.py        # small local set, git-ignored (approved 2026-12-01)
uv run python ml/eval/run_eval.py --engine whisper --step 2.0
```

Results land in `ml/eval/results/<engine>-<date>.json`.

## Test set (v1)
- **Audio:** per-ayah recitations from everyayah.com, two reciters (Mishary Alafasy, Mahmoud Khalil Al-Husary), 25 ayahs: Al-Fatihah, Al-'Asr, Al-Ikhlas, Al-Falaq, An-Nas. The audio is stored locally only and never committed.
- **WER:** each ayah transcribed on its own and aligned against the Uthmani text, after normalisation.
- **Detection:** 30 streaming sessions (5 surahs × 2 reciters × 3 variants):
  - `correct`: the surah recited in order. This measures **false flags** (the ≥ 90% precision target).
  - `skip`: the middle ayah's audio removed. Its words should be flagged.
  - `wrong`: the middle ayah replaced with an ayah from another surah. Its words should be flagged.

## Known limits (to fix in v2)
- **Mistakes are injected per ayah, not per word.** Word-level injection needs word timestamps: Quran Foundation word segments, or forced alignment.
- **No children, women or non-native reciters yet**, although CLAUDE.md asks for them. That needs recordings with consent.
- **Latency here is CPU inference on a 2019 laptop.** The < 700 ms target applies to the L4 GPU on Cloud Run. `--step` sets how often the recogniser re-reads the audio: the live service uses 1 s; the harness uses 2 s to keep a run to minutes.
