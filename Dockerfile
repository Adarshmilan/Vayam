FROM node:22-bookworm-slim AS web
WORKDIR /build
# The Node binary used by npm install scripts needs libatomic on slim images.
RUN apt-get update && \
    apt-get install -y --no-install-recommends libatomic1 && \
    rm -rf /var/lib/apt/lists/*
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# Only these two public values belong in browser assets.
ARG SUPABASE_URL
ARG SUPABASE_ANON_KEY
RUN case "$SUPABASE_ANON_KEY" in sb_publishable_*) ;; *) echo 'Use a Supabase publishable key' >&2; exit 1 ;; esac && \
    test -n "$SUPABASE_URL" && \
    VITE_SUPABASE_URL="$SUPABASE_URL" VITE_SUPABASE_PUBLISHABLE_KEY="$SUPABASE_ANON_KEY" npm run build

FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.5 /uv /usr/local/bin/uv
WORKDIR /srv/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project --no-cache
COPY backend/app ./app
COPY --from=web /build/dist /srv/frontend/dist
ENV DEMO_MODE=false GUEST_CHAT_PER_HOUR=60 GUEST_MEDIA_PER_HOUR=90 GUEST_CALLS_PER_HOUR=6 PYTHONDONTWRITEBYTECODE=1
USER 10001
CMD ["sh", "-c", "exec .venv/bin/uvicorn app.hosted:app --host 0.0.0.0 --port \"${PORT:-10000}\""]
