# Stage 1: install the Python packages
FROM python:3.12-slim AS builder
WORKDIR /build
COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# Stage 2: the small final image with only what we need to run
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY --from=builder /install /usr/local
COPY app ./app
# run as a normal user, not root (numeric uid so Kubernetes can verify "runAsNonRoot")
RUN useradd --create-home --uid 10001 appuser
USER 10001
EXPOSE 8000
# The same image is used for the worker, with a different command:
#   python -m app.worker
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
