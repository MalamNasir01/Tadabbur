import pytest
from tadabbur_jobs.ingest_tafsir import HOI_EDITIONS, MAX_CHARS, chunks
from tadabbur_jobs.licensing import LicenceError, require_licensed


def test_chunks_split_at_sentences_and_never_exceed_the_limit() -> None:
    body = " ".join(f"جملة رقم {i} فيها كلام." for i in range(300))
    parts = chunks(112, 1, f"<p>{body}</p>")
    assert len(parts) > 1 and all(len(c.text) <= MAX_CHARS for c in parts)
    assert all(c.text.endswith(".") for c in parts[:-1])  # whole sentences
    assert "<p>" not in parts[0].text and [c.part for c in parts] == list(range(1, len(parts) + 1))


def test_public_domain_and_licensed_pass_pending_is_refused() -> None:
    require_licensed("al-Baghawi", "public_domain")
    require_licensed("QF tafsir", "licensed")
    with pytest.raises(LicenceError):
        require_licensed("Asbab al-Nuzul (Guezzou)", "pending")


def test_only_classical_public_domain_editions_are_accepted() -> None:
    assert all(int(e["author_died"]) < 1900 for e in HOI_EDITIONS.values())
    assert not any("ur-" in k or "en-" in k for k in HOI_EDITIONS)  # modern translations excluded
