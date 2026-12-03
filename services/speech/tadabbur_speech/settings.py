from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mock_mode: bool = True
    app_env: Literal["local", "dev", "prod"] = "local"
    asr_engine: Literal["mock", "whisper", "nemo"] = "mock"
    asr_model_id: str = ""  # empty = local safetensors conversion (engines.default_model)
    tashkeel_checks: bool = False  # phase 2 flag (DECISIONS #50)
    database_url: str = "postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres"
    # Shared with the API, which signs the single-use session tokens. Secret outside local.
    speech_token_secret: str = "local-dev-only-speech-token-secret-32chars"
    # Shared with the API: only the API may send voice notes for transcription.
    internal_token: str = ""
    notes_model_id: str = ""  # empty = baked-in whisper-small (notes.default_notes_model)

    def assert_safe(self) -> None:
        if self.app_env == "prod":
            if self.mock_mode or self.asr_engine == "mock":
                raise RuntimeError("prod needs a real ASR engine and MOCK_MODE=false")
            if self.speech_token_secret.startswith("local-dev-only"):
                raise RuntimeError("SPEECH_TOKEN_SECRET must be set in prod")
            if not self.internal_token:
                raise RuntimeError("INTERNAL_TOKEN must be set in prod")


@lru_cache
def get_settings() -> Settings:
    return Settings()
