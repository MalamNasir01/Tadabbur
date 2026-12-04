from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mock_mode: bool = True
    app_env: Literal["local", "dev", "prod"] = "local"
    database_url: str = "postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres"
    supabase_url: str = "http://127.0.0.1:54321"
    supabase_jwt_secret: str = ""
    # Server-side only (account deletion: Auth admin + Storage). Never in the app (§3).
    supabase_service_role_key: str = ""
    revenuecat_webhook_secret: str = ""  # empty = webhook disabled
    supabase_jwks_url: str = ""  # default: {supabase_url}/auth/v1/.well-known/jwks.json
    reflection_url: str = "http://127.0.0.1:8002"
    # Signs the single-use speech WebSocket tokens; the same value is set on the speech service.
    speech_token_secret: str = "local-dev-only-speech-token-secret-32chars"
    speech_public_url: str = ""  # e.g. wss://speech-xyz.run.app in deployed environments
    # Server-to-server address of the speech service (voice notes). Empty = derived from
    # speech_public_url (wss→https); empty both = transcription stays "pending".
    speech_url: str = ""
    internal_token: str = ""
    # Browser origins allowed to call the API (the scholar review web app), comma-separated.
    cors_origins: str = ""
    ask_per_user_per_hour: int = 20
    ask_per_ip_per_hour: int = 60
    # Spoken questions and recite-to-find (speech service time, no NVIDIA cost).
    voice_per_user_per_hour: int = 40
    voice_per_ip_per_hour: int = 120
    qf_env: Literal["prelive", "production"] = "prelive"
    qf_client_id: str = ""
    qf_client_secret: str = ""

    def assert_safe(self) -> None:
        """Refuse to start in prod with mocks on or required secrets missing."""
        if self.app_env == "prod":
            if self.mock_mode:
                raise RuntimeError("MOCK_MODE must be false in prod")
            if not (self.supabase_jwt_secret or self.supabase_jwks_url):
                raise RuntimeError("SUPABASE_JWKS_URL or SUPABASE_JWT_SECRET is required in prod")
            if not self.internal_token:
                raise RuntimeError("INTERNAL_TOKEN is required in prod")
            if self.speech_token_secret.startswith("local-dev-only"):
                raise RuntimeError("SPEECH_TOKEN_SECRET must be set in prod")


@lru_cache
def get_settings() -> Settings:
    return Settings()
