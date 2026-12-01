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

## Results v1 (2026-12-01, CPU, `results/whisper-2026-12-01.json`)

| Measure | Result | Target / note |
|---|---|---|
| WER, single ayahs (normalised) | **0.0%** | the recogniser itself is excellent on professional reciters |
| Diacritised WER | **14.9%** | vowel marks wrong on ~1 word in 7: tashkeel checks (phase 2) need a stronger model |
| Mistake-detection precision | **72.4%** ✗ | target ≥ 90% |
| Mistake-detection recall | 78.8% | |
| Inference per re-read (CPU) | p50 0.91 s, p95 1.56 s | the < 700 ms end-to-end target is for the L4 GPU |

**How we got here:**
- The first streaming version had 75% precision, with 15 false flags on correct recitations alone. A diagnosis showed the model heard correctly; the streaming logic was at fault:
  - re-read transcripts counted words twice;
  - Whisper invented words in trailing silence;
  - segments were cut mid-word at a fixed 20 s;
  - Whisper dropped earlier speech when re-reading long audio.
- Fixes (DECISIONS #39): cut segments at every pause, measured relative to the reciter's loudness; bracket every mistake by a later correct word; never report extras beyond decided words or after the last match; ignore 1–2 letter fragments; remember words already heard correctly; re-locate each new segment; mark convincingly jumped-over words as skipped.
- Result: correct recitations went from 15 to 3 false flags.

**Where the remaining errors are:**
- **False flags:** mostly Husary's An-Nas (114). Its ayahs are 2–4 words and end in the same word (الناس), and Whisper sometimes misses a whole short ayah, which the skip logic then flags. There's also one genuine recognition slip in 114:5.
- **Misses:** shared phrases such as «ومن شر» in Al-Falaq; by design, ambiguous words aren't flagged.

**Next steps (OPEN_ITEMS #46):**
- word-level timestamps (cross-attention alignment) instead of re-reading;
- beam search or a larger Quran model (NeMo FastConformer, M6);
- the GPU's 1 s step;
- word-level injected mistakes and more varied reciters.
