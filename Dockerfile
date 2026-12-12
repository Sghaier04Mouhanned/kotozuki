# The Kotozuki app for Linux servers. docker-compose.yml runs it as the website, next to the
# VOICEVOX engine and Caddy (HTTPS). Runtime data (learner databases, dictionaries, the Whisper
# model, the speech cache) lives in the /app/data volume.
FROM python:3.12.15-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    TUTOR_DATA_DIR=/app/data

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

# restic sends the nightly off-site backups (app/offsite.py, the `backup` service in Compose).
COPY --from=restic/restic:0.19.1 /usr/bin/restic /usr/local/bin/restic

COPY app ./app

# The git commit this image was built from (CI passes it); /api/health reports it.
ARG KOTOZUKI_VERSION=dev
ENV KOTOZUKI_VERSION=$KOTOZUKI_VERSION
LABEL org.opencontainers.image.source="https://github.com/Sghaier04Mouhanned/kotozuki" \
      org.opencontainers.image.description="Kotozuki, a JLPT Japanese tutor (website edition with TUTOR_MODE=cloud)" \
      org.opencontainers.image.licenses="AGPL-3.0-only" \
      org.opencontainers.image.revision=$KOTOZUKI_VERSION

# Run as an ordinary user that owns only the data folder.
RUN useradd --create-home --uid 1000 kotozuki \
    && mkdir -p /app/data \
    && chown kotozuki:kotozuki /app/data
USER kotozuki
VOLUME /app/data

EXPOSE 8000
# /api/health answers 503 when the databases or the data folder fail (app/health_api.py).
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4)"

# X-Forwarded-For is believed only from the addresses in FORWARDED_ALLOW_IPS: by default none but
# the container itself, so a visitor can't pretend to be someone else to dodge the per-address
# limits. docker-compose.yml sets it to Caddy's fixed address, so the limits see each visitor's
# own address rather than Caddy's.
ENV FORWARDED_ALLOW_IPS=127.0.0.1
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
