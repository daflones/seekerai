# Layer Engine — modo leve (CPU): PaddleOCR + LaMa.
# Para o modo completo (Qwen-Image-Layered), use a variante GPU abaixo.
FROM python:3.12-slim AS light

WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
EXPOSE 8200
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8200"]

# Variante GPU — build: docker build --target full -t layer-engine:gpu .
FROM pytorch/pytorch:2.5.1-cuda12.4-cudnn9-runtime AS full
WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && pip install --no-cache-dir "diffusers>=0.35" "transformers>=4.51.3" accelerate
COPY app ./app
EXPOSE 8200
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8200"]
