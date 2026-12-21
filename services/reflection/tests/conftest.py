import pytest


@pytest.fixture(autouse=True)
def _no_local_env(monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests must not depend on the developer's git-ignored .env (it may hold real keys)."""
    from tadabbur_reflection.settings import Settings

    monkeypatch.setitem(Settings.model_config, "env_file", None)
    for k in ("GEMINI_API_KEY", "NVIDIA_API_KEY"):
        monkeypatch.delenv(k, raising=False)
