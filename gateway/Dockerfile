FROM node:24.13.1-bookworm-slim AS crypto
WORKDIR /crypto
COPY crypto/package.json crypto/package-lock.json crypto/native.sha256 crypto/install.sh ./
RUN ./install.sh

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt requirements-sdk.txt ./
RUN pip install --no-cache-dir -r requirements.txt
# Node.js only runs for agents that serve encrypted rooms.
COPY --from=crypto /usr/local/bin/node /usr/local/bin/node
COPY --from=crypto /crypto ./crypto
COPY crypto/sidecar.mjs ./crypto/
COPY --chown=65532:65532 rimpo_gateway ./rimpo_gateway
# A new volume mounted here starts with this directory's owner.
RUN install -d -m 700 -o 65532 -g 65532 /var/lib/rimpo-crypto
ENV PYTHONUNBUFFERED=1
USER 65532:65532
CMD ["python", "-m", "uvicorn", "rimpo_gateway.app:app", "--host", "0.0.0.0", "--port", "8010", "--no-access-log"]
