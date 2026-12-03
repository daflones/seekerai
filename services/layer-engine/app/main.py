"""SeekerAI Layer Engine — microsserviço de decomposição de artes.

Modo leve (CPU): OCR (PaddleOCR→RapidOCR) + inpaint (LaMa→OpenCV) →
base sem textos + blocos tipográficos editáveis.

Modo completo (GPU): Qwen-Image-Layered decompõe a arte em camadas RGBA.

Jobs são síncronos para payloads pequenos e assíncronos (persistidos em
disco) quando `?async=true` — o backend consulta GET /jobs/{id}."""
from __future__ import annotations

import base64
import io
import json
import os
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from PIL import Image

from .inpaint import inpaint, lama_available, mask_from_blocks, to_b64
from .ocr import detect_texts, estimate_typography, paddle_available, rapid_available
from .qwen import decompose, gpu_info, qwen_available
from .schemas import ExtractFullResult, ExtractTextResult, HealthResult

app = FastAPI(title="SeekerAI Layer Engine", version="0.1.0")
JOBS_DIR = Path(os.environ.get("LAYER_ENGINE_JOBS", "./jobs"))
JOBS_DIR.mkdir(exist_ok=True)
POOL = ThreadPoolExecutor(max_workers=2)
TOKEN = os.environ.get("LAYER_ENGINE_TOKEN", "")


def _auth(token: str | None):
    if TOKEN and token != TOKEN:
        raise HTTPException(401, "token inválido")


def _save_job(job_id: str, payload: dict):
    (JOBS_DIR / f"{job_id}.json").write_text(
        json.dumps(payload), encoding="utf-8")


def _load_job(job_id: str) -> dict | None:
    p = JOBS_DIR / f"{job_id}.json"
    if not p.exists():
        return None
    return json.loads(p.read_text(encoding="utf-8"))


def _read_image(data: bytes) -> tuple[np.ndarray, Image.Image]:
    pil = Image.open(io.BytesIO(data)).convert("RGB")
    return np.asarray(pil), pil


def _extract_text(img_rgb: np.ndarray) -> ExtractTextResult:
    t0 = time.time()
    blocks, ocr_provider = detect_texts(img_rgb)
    warnings: list[str] = []
    if not blocks:
        warnings.append("nenhum texto detectado")
        return ExtractTextResult(
            base_image_b64=None, texts=[], ocr_provider=ocr_provider,
            inpaint_provider="none",
            image_w=img_rgb.shape[1], image_h=img_rgb.shape[0],
            warnings=warnings)
    for b in blocks:
        estimate_typography(img_rgb, b)
    mask = mask_from_blocks(img_rgb.shape[1], img_rgb.shape[0], blocks)
    clean, inp = inpaint(img_rgb, mask)
    if inp == "opencv":
        warnings.append("LaMa indisponível — reconstrução por OpenCV (fundo complexo pode degradar)")
    elapsed = round(time.time() - t0, 2)
    warnings.append(f"{elapsed}s")
    return ExtractTextResult(
        base_image_b64=to_b64(clean), texts=blocks,
        ocr_provider=ocr_provider, inpaint_provider=inp,
        image_w=img_rgb.shape[1], image_h=img_rgb.shape[0],
        warnings=warnings)


@app.get("/health", response_model=HealthResult)
def health():
    gpu, vram = gpu_info()
    return HealthResult(
        ok=True, paddle=paddle_available(), rapidocr=rapid_available(),
        lama=lama_available(), qwen=qwen_available(), gpu=gpu, vram_gb=vram)


@app.post("/layers/extract-text", response_model=ExtractTextResult)
async def extract_text(file: UploadFile = File(...), token: str | None = Form(None),
                       async_run: bool = Form(False)):
    _auth(token)
    data = await file.read()
    img_rgb, _ = _read_image(data)
    if async_run:
        job_id = uuid.uuid4().hex[:16]
        _save_job(job_id, {"status": "running"})
        def work():
            res = _extract_text(img_rgb)
            _save_job(job_id, {"status": "done", "result": res.model_dump()})
        POOL.submit(work)
        return {"job_id": job_id, "status": "queued"}  # type: ignore
    return _extract_text(img_rgb)


@app.post("/layers/inpaint")
async def inpaint_route(file: UploadFile = File(...), mask: UploadFile = File(...),
                        token: str | None = Form(None)):
    _auth(token)
    img_rgb, _ = _read_image(await file.read())
    m = np.asarray(Image.open(io.BytesIO(await mask.read())).convert("L"))
    _, mthresh = cv2_threshold(m)
    clean, prov = inpaint(img_rgb, mthresh)
    return {"base_image_b64": to_b64(clean), "inpaint_provider": prov}


def cv2_threshold(m: np.ndarray):
    import cv2
    _, t = cv2.threshold(m, 127, 255, cv2.THRESH_BINARY)
    return None, t


@app.post("/layers/extract", response_model=ExtractFullResult)
async def extract_full(file: UploadFile = File(...), token: str | None = Form(None),
                       layers: int = Form(4), resolution: int = Form(640),
                       async_run: bool = Form(False)):
    _auth(token)
    if not qwen_available():
        raise HTTPException(503, "Qwen-Image-Layered indisponível — requer GPU/CUDA e diffusers")
    data = await file.read()
    _, pil = _read_image(data)
    img_rgb = np.asarray(pil)
    if async_run:
        job_id = uuid.uuid4().hex[:16]
        _save_job(job_id, {"status": "running"})
        def work():
            raster = decompose(pil, layers=layers, resolution=resolution)
            blocks, ocr = detect_texts(img_rgb)
            for b in blocks:
                estimate_typography(img_rgb, b)
            res = ExtractFullResult(layers=raster, texts=blocks,
                                    warnings=[f"ocr={ocr}"])
            _save_job(job_id, {"status": "done", "result": res.model_dump()})
        POOL.submit(work)
        return {"job_id": job_id, "status": "queued"}  # type: ignore
    raster = decompose(pil, layers=layers, resolution=resolution)
    blocks, ocr = detect_texts(img_rgb)
    for b in blocks:
        estimate_typography(img_rgb, b)
    return ExtractFullResult(layers=raster, texts=blocks, warnings=[f"ocr={ocr}"])


@app.post("/layers/segment")
async def segment(file: UploadFile = File(...), token: str | None = Form(None)):
    _auth(token)
    raise HTTPException(501, "SAM 2 reservado — instale sam2 e configure CHECKPOINT")


@app.get("/jobs/{job_id}")
def job_status(job_id: str):
    j = _load_job(job_id)
    if j is None:
        raise HTTPException(404, "job não encontrado")
    return j
