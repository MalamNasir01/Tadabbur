from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mock_mode: bool = True
    app_env: Literal["local", "dev", "prod"] = "local"
    database_url: str = "postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres"
    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    nvidia_api_key: str = ""
    # Verified against /v1/models with the product owner's key on 2026-12-01 (DECISIONS #23).
    llm_model_id: str = "nvidia/nemotron-3.5-super-vl-120b-a12b"
    llm_model_id_bulk: str = "nvidia/nemotron-3.5-lightning-30b-a3b"
    embed_model_id: str = "nvidia/nemotron-3.5-embed-1b"
    embed_dims: int = 2048
    # Nemotron 3.5 models reason before answering by default; for strict-JSON drafting that only
    # costs tokens (and can exhaust the budget), so it is off unless set (DECISIONS #24).
    llm_thinking: bool = False
    llm_max_tokens: int = 2000
    # Google Gemini (AI Studio key; owner's request, DECISIONS #84). OpenAI-compatible endpoint.
    # When set, questions use Gemini first and fall back to NVIDIA; drafting falls back to it.
    gemini_api_key: str = ""
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    gemini_model_id: str = "gemini-4-hydrogen"
    # Questions: wait this long for the first model before trying the backup.
    llm_fallback_after_s: float = 25.0
    # Dev only: lets drafting use the SAMPLE passages source. Refused in prod.
    allow_sample_sources: bool = True
    # Shared secret the API sends on internal calls. Required outside local.
    internal_token: str = ""

    def assert_safe(self) -> None:
        if self.app_env == "prod":
            if self.mock_mode:
                raise RuntimeError("MOCK_MODE must be false in prod")
            if self.allow_sample_sources:
                raise RuntimeError("ALLOW_SAMPLE_SOURCES must be false in prod")
        if self.app_env != "local" and not self.internal_token:
            raise RuntimeError("INTERNAL_TOKEN is required outside local development")
        if not self.mock_mode and not (self.nvidia_api_key or self.gemini_api_key):
            raise RuntimeError("NVIDIA_API_KEY or GEMINI_API_KEY is required when MOCK_MODE=false")


@lru_cache
def get_settings() -> Settings:
    return Settings()
