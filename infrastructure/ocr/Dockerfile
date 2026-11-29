# BizProp+ OCR service (WP-0051): Tesseract 5 with the Lao and English models + Poppler for PDFs.
# Self-hosted so deed images never leave BizProp+'s infrastructure. Base pinned by digest, as every
# other service in infrastructure/compose is (TF-001 freeze).
FROM docker.io/library/debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e

RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 tesseract-ocr tesseract-ocr-lao tesseract-ocr-eng poppler-utils \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --system --uid 10001 --home-dir /nonexistent --shell /usr/sbin/nologin ocr

COPY server.py /srv/server.py
USER 10001
ENV OCR_PORT=8884 OCR_LANGS=lao+eng OCR_MAX_PAGES=3 PYTHONUNBUFFERED=1
EXPOSE 8884
HEALTHCHECK --interval=15s --timeout=5s --retries=10 CMD python3 -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8884/health', timeout=4).status == 200 else 1)"
CMD ["python3", "/srv/server.py"]
