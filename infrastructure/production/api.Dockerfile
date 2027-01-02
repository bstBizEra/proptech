# The API, the background worker and the set-up step share this image (WP-0158). Build from the repository root.
FROM docker.io/library/python:3.13-slim-bookworm@sha256:e7eb637a371cde6969075753238611dfda78dc9eeea4b5790708ebf4f1addee7 AS build
RUN pip install --no-cache-dir uv==0.11.32
ENV UV_LINK_MODE=copy UV_COMPILE_BYTECODE=1 UV_PYTHON_DOWNLOADS=never
WORKDIR /srv
COPY database/pyproject.toml database/uv.lock database/
RUN cd database && uv sync --frozen --no-dev
COPY apps/api/pyproject.toml apps/api/uv.lock apps/api/
RUN cd apps/api && uv sync --frozen --no-dev --no-install-project
COPY apps/api/src apps/api/src
RUN cd apps/api && uv sync --frozen --no-dev --no-editable
COPY database/migrations database/migrations
COPY database/seed database/seed

FROM docker.io/library/python:3.13-slim-bookworm@sha256:e7eb637a371cde6969075753238611dfda78dc9eeea4b5790708ebf4f1addee7
RUN useradd --system --uid 10001 --home-dir /nonexistent --shell /usr/sbin/nologin bprop
COPY --from=build /srv /srv
COPY infrastructure/production/setup.sh /srv/setup.sh
ENV PATH=/srv/apps/api/.venv/bin:$PATH PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /srv
USER 10001
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=12s --start-period=20s --retries=4 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/ready', timeout=11)"
CMD exec uvicorn proptech_api.main:app --host 0.0.0.0 --port 8000 --timeout-keep-alive 75
