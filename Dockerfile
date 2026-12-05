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

COPY app ./app

# Run as an ordinary user that owns only the data folder.
RUN useradd --create-home --uid 1000 kotozuki \
    && mkdir -p /app/data \
    && chown kotozuki:kotozuki /app/data
USER kotozuki
VOLUME /app/data

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/app', timeout=4)"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
