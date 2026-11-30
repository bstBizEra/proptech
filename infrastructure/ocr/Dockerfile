# BizProp+ OCR service (WP-0051): Tesseract 5 with the Lao and English models + Poppler for PDFs.
# Self-hosted so deed images never leave BizProp+'s infrastructure. Base pinned by digest, as every
# other service in infrastructure/compose is (TF-001 freeze).
FROM docker.io/library/debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e

# Packages come from a fixed Debian snapshot, so every build of one commit installs the same packages
# and dependencies (WP-0097). The snapshot keeps old versions, unlike deb.debian.org. apt still checks
# signatures; Check-Valid-Until is off only because a fixed snapshot's Release file ages. To update,
# move DEBIAN_SNAPSHOT and the versions together, then rerun the deed OCR tests.
ARG DEBIAN_SNAPSHOT=20261201T000000Z
RUN printf '%s\n' \
      'Types: deb' "URIs: http://snapshot.debian.org/archive/debian/${DEBIAN_SNAPSHOT}" \
      'Suites: bookworm bookworm-updates' 'Components: main' \
      'Signed-By: /usr/share/keyrings/debian-archive-keyring.gpg' '' \
      'Types: deb' "URIs: http://snapshot.debian.org/archive/debian-security/${DEBIAN_SNAPSHOT}" \
      'Suites: bookworm-security' 'Components: main' \
      'Signed-By: /usr/share/keyrings/debian-archive-keyring.gpg' \
      > /etc/apt/sources.list.d/debian.sources \
 && apt-get -o Acquire::Check-Valid-Until=false update \
 && apt-get install -y --no-install-recommends \
      python3=3.11.2-1+b1 \
      tesseract-ocr=5.3.0-2 \
      tesseract-ocr-lao=1:4.1.0-2 \
      tesseract-ocr-eng=1:4.1.0-2 \
      poppler-utils=22.12.0-2+deb12u3 \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --system --uid 10001 --home-dir /nonexistent --shell /usr/sbin/nologin ocr

COPY server.py /srv/server.py
USER 10001
ENV OCR_PORT=8884 OCR_LANGS=lao+eng OCR_MAX_PAGES=3 PYTHONUNBUFFERED=1
EXPOSE 8884
HEALTHCHECK --interval=15s --timeout=5s --retries=10 CMD python3 -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8884/health', timeout=4).status == 200 else 1)"
CMD ["python3", "/srv/server.py"]
