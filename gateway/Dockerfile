FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt requirements-sdk.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=65532:65532 rimpo_gateway ./rimpo_gateway
ENV PYTHONUNBUFFERED=1
USER 65532:65532
CMD ["python", "-m", "uvicorn", "rimpo_gateway.app:app", "--host", "0.0.0.0", "--port", "8010", "--no-access-log"]
