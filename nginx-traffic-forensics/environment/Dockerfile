FROM python:3.11-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
        bash \
        ca-certificates \
        coreutils \
        gzip \
        sudo \
 && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir pytest==8.3.3

RUN mkdir -p /logs/verifier && chmod -R 777 /logs

WORKDIR /app

CMD ["/bin/bash"]
