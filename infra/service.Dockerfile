# CPU services for Cloud Run: api and reflection (CLAUDE.md §3). Build context: repo root.
#   docker build -f infra/service.Dockerfile --build-arg SERVICE=api .
# No secrets in the image: Cloud Run injects them from Secret Manager at start-up.
FROM python:3.12-slim
ARG SERVICE
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 SERVICE=${SERVICE} PORT=8080
WORKDIR /app
COPY --from=ghcr.io/astral-sh/uv:0.9.11 /uv /usr/local/bin/uv

COPY pyproject.toml uv.lock ./
COPY packages/quran-text packages/quran-text
COPY services services
RUN test -n "$SERVICE" && uv sync --frozen --no-dev --package tadabbur-${SERVICE} && rm -rf /root/.cache

RUN useradd --uid 10001 --create-home app && chown -R app /app
USER app
EXPOSE 8080
CMD ["sh", "-c", "exec uv run --no-sync uvicorn tadabbur_${SERVICE}.main:app --app-dir services/${SERVICE} --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
