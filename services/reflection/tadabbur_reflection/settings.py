from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mock_mode: bool = True
    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    nvidia_api_key: str = ""
    llm_model_id: str = "nvidia/nemotron-3-super-120b-a12b"
    llm_model_id_bulk: str = "nvidia/nemotron-3.5-lightning-30b-a3b"
    embed_model_id: str = "nvidia/nemotron-3-embed-1b"
    embed_dims: int = 2048


@lru_cache
def get_settings() -> Settings:
    return Settings()
