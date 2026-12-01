"""Convert the OFFICIAL tarteel-ai/whisper-base-ar-quran weights to safetensors (DECISIONS #37).

Runs inside a throwaway Linux container with torch >= 2.6, where loading a .bin is safe
(CVE-2025-32434). Pinned revision + SHA-256 check guarantee it is exactly the official file.
After this, every load uses safetensors, which cannot execute code.

    bash ml/models/convert_whisper.sh
"""

import hashlib
import sys
from pathlib import Path

REPO = "tarteel-ai/whisper-base-ar-quran"
REVISION = "5c3c53fdf9272c4f6ee0bee09a1e5a4a615ee25c"  # main, "End of training", 2022-12-13
BIN_SHA256 = "ec75894993a4570a237b2b1c19fd8a448f1e8f6e083cfab699574f7be53874fa"
OUT = Path("/out")


def main() -> int:
    from huggingface_hub import hf_hub_download
    from transformers import WhisperForConditionalGeneration, WhisperProcessor

    path = hf_hub_download(REPO, "pytorch_model.bin", revision=REVISION)
    digest = hashlib.sha256(Path(path).read_bytes()).hexdigest()
    if digest != BIN_SHA256:
        print(f"checksum mismatch: {digest}", file=sys.stderr)
        return 1
    model = WhisperForConditionalGeneration.from_pretrained(
        REPO, revision=REVISION, use_safetensors=False
    )
    processor = WhisperProcessor.from_pretrained(REPO, revision=REVISION)
    model.save_pretrained(OUT, safe_serialization=True)
    processor.save_pretrained(OUT)
    (OUT / "SOURCE.txt").write_text(
        f"{REPO}@{REVISION}\npytorch_model.bin sha256 {BIN_SHA256}\nlicence: Apache-2.0\n"
    )
    print(f"saved safetensors to {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
