"""Quran Foundation Content API client: OAuth2 client credentials (backend app only; the secret
never leaves the server). Docs: api-docs.quran.foundation (quickstart).

- Token: POST {oauth}/oauth2/token, HTTP Basic (client id:secret), grant_type=client_credentials,
  granular scopes; lifetime 3600 s, no refresh token, so re-request before expiry and on a 401.
- Calls: {api}/content/api/v4/... with headers x-auth-token and x-client-id.
- Pre-live only contains surahs 1 and 2; the full launch scope needs Production credentials.
"""

import os
import time
from dataclasses import dataclass, field
from typing import Any, Literal

import httpx

ENDPOINTS = {
    "prelive": ("https://prelive-oauth2.quran.foundation", "https://apis-prelive.quran.foundation"),
    "production": ("https://oauth2.quran.foundation", "https://apis.quran.foundation"),
}
SCOPES = "content.quran.read content.translations.read content.tafsirs.read content.metadata.read"


@dataclass
class QFClient:
    client_id: str
    client_secret: str
    env: Literal["prelive", "production"] = "prelive"
    pause_s: float = 0.2
    _token: str = ""
    _expires: float = 0.0
    _http: httpx.Client = field(default_factory=lambda: httpx.Client(timeout=30))

    @classmethod
    def from_env(cls) -> "QFClient":
        cid, secret = os.environ.get("QF_CLIENT_ID", ""), os.environ.get("QF_CLIENT_SECRET", "")
        if not cid or not secret:
            raise RuntimeError("QF_CLIENT_ID and QF_CLIENT_SECRET must be set (services/jobs/.env)")
        env = os.environ.get("QF_ENV", "prelive")
        if env not in ENDPOINTS:
            raise RuntimeError("QF_ENV must be prelive or production")
        return cls(cid, secret, env)  # type: ignore[arg-type]

    def _new_token(self) -> None:
        oauth, _ = ENDPOINTS[self.env]
        r = self._http.post(
            f"{oauth}/oauth2/token",
            auth=(self.client_id, self.client_secret),
            data={"grant_type": "client_credentials", "scope": SCOPES},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        r.raise_for_status()
        body = r.json()
        self._token = str(body["access_token"])
        self._expires = time.monotonic() + int(body.get("expires_in", 3600)) - 120

    def get(self, path: str, **params: Any) -> dict[str, Any]:
        _, api = ENDPOINTS[self.env]
        for attempt in range(4):
            if not self._token or time.monotonic() >= self._expires:
                self._new_token()
            r = self._http.get(
                f"{api}/content/api/v4{path}",
                params=params,
                headers={"x-auth-token": self._token, "x-client-id": self.client_id},
            )
            if r.status_code == 401 and attempt == 0:
                self._token = ""  # expired or revoked: get a new one and retry once
                continue
            if r.status_code == 429 or r.status_code >= 500:
                time.sleep(2**attempt)
                continue
            r.raise_for_status()
            time.sleep(self.pause_s)
            data: dict[str, Any] = r.json()
            return data
        r.raise_for_status()
        raise RuntimeError(f"giving up on {path}")
