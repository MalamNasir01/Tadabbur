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


def test_models_load_one_at_a_time(monkeypatch: pytest.MonkeyPatch) -> None:
    """transformers can't load two models in parallel threads (cold start crashed the notes
    model): both loaders must hold the shared lock while loading."""
    import threading
    import time

    from tadabbur_speech import engines, notes

    active, peak = 0, 0
    guard = threading.Lock()

    def slow_load(self: object) -> None:
        nonlocal active, peak
        with guard:
            active += 1
            peak = max(peak, active)
        time.sleep(0.2)
        with guard:
            active -= 1

    monkeypatch.setattr(engines.WhisperQuranEngine, "_load_model", slow_load)
    monkeypatch.setattr(notes.NotesTranscriber, "_load_model", slow_load)
    q = engines.WhisperQuranEngine.__new__(engines.WhisperQuranEngine)
    n = notes.NotesTranscriber.__new__(notes.NotesTranscriber)
    threads = [threading.Thread(target=q._load), threading.Thread(target=n._load)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert peak == 1


def test_whisper_filler_is_not_a_transcript() -> None:
    from tadabbur_speech.notes import is_hallucination

    assert is_hallucination("you")
    assert is_hallucination(" Thank you. ")
    assert is_hallucination("...")
    assert not is_hallucination("This week I will help my mother")


def test_silence_has_no_speech_but_a_voice_does() -> None:
    import math
    import struct

    from tadabbur_speech.notes import has_speech

    quiet = b"\0\0" * 16000
    voice = b"".join(
        struct.pack("<h", int(3000 * math.sin(2 * math.pi * 200 * i / 16000))) for i in range(16000)
    )
    assert not has_speech(quiet)
    assert has_speech(quiet + voice)
