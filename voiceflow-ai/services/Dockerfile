# VoiceFlow Cloud with the web dashboard. Build from the voiceflow-ai folder:
#   docker build -f services/Dockerfile -t voiceflow-cloud .
FROM node:22-slim AS web
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages packages
COPY apps/web apps/web
RUN pnpm install --frozen-lockfile --filter @voiceflow/web... && pnpm build:web

FROM python:3.13-slim
WORKDIR /app/services
ENV PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1 VOICEFLOW_ENV=production VOICEFLOW_HOST=0.0.0.0
RUN pip install --no-cache-dir uv && useradd --create-home voiceflow
COPY services/pyproject.toml services/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY services ./
COPY packages/shared /app/packages/shared
COPY database/cloud /app/database/cloud
COPY --from=web /app/apps/web/dist /app/apps/web/dist
USER voiceflow
EXPOSE 8000
HEALTHCHECK CMD ["/app/services/.venv/bin/python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/api/v1/health')"]
CMD ["sh", "-c", ".venv/bin/python -m voiceflow_api.cli migrate && exec .venv/bin/python -m voiceflow_api"]
