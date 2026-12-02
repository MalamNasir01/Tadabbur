import math
import shutil
import struct
import subprocess

import pytest
from fastapi.testclient import TestClient
from tadabbur_speech import main
from tadabbur_speech.notes import SAMPLE_RATE, decode_to_pcm16, windows


def test_notes_endpoint_is_internal_only(monkeypatch: pytest.MonkeyPatch) -> None:
    c = TestClient(main.app)
    monkeypatch.setattr(main.settings, "internal_token", "s3cret")
    assert c.post("/v1/notes/transcribe", content=b"x").status_code == 401
    bad = {"X-Internal-Token": "nope"}
    assert c.post("/v1/notes/transcribe", content=b"x", headers=bad).status_code == 401
    ok = c.post("/v1/notes/transcribe", content=b"x", headers={"X-Internal-Token": "s3cret"})
    assert ok.json() == {"transcript": None, "status": "mock"}  # mock mode: no model loaded


def test_windows_split_long_notes_into_30s_chunks() -> None:
    pcm = b"\x00\x00" * SAMPLE_RATE * 65
    sizes = [len(w) // 2 // SAMPLE_RATE for w in windows(pcm)]
    assert sizes == [30, 30, 5]


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg not installed")
def test_decode_phone_audio_to_16k_mono() -> None:
    tone = b"".join(struct.pack("<h", int(8000 * math.sin(i / 5))) for i in range(48000))
    m4a = subprocess.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-f",
            "s16le",
            "-ar",
            "48000",
            "-ac",
            "1",
            "-i",
            "pipe:0",
            "-c:a",
            "aac",
            "-f",
            "ipod",
            "pipe:1",
        ],
        input=tone,
        capture_output=True,
        check=True,
    ).stdout
    pcm = decode_to_pcm16(m4a)
    assert abs(len(pcm) / 2 / SAMPLE_RATE - 1.0) < 0.1  # 1 s of 48 kHz audio → ~1 s at 16 kHz
    with pytest.raises(ValueError):
        decode_to_pcm16(b"not audio")
