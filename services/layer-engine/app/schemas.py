"""Schemas do Layer Engine — contrato com o backend SeekerAI."""
from __future__ import annotations

from pydantic import BaseModel


class TextBlock(BaseModel):
    text: str
    # Bounding box em % do canvas (0-100)
    x: float
    y: float
    w: float
    h: float
    rotation: float = 0.0
    role: str | None = None        # title|subtitle|body|cta|badge|logo-text|price
    color: str | None = None       # #hex estimado pela amostragem da região
    size_px: float | None = None   # altura estimada do glifo em px da imagem
    weight: int | None = None      # 300-900 estimado por densidade de traço
    align: str | None = None       # left|center|right
    confidence: float = 0.0


class ExtractTextResult(BaseModel):
    base_image_b64: str | None = None   # PNG sem textos (LaMa/OpenCV inpaint)
    texts: list[TextBlock]
    ocr_provider: str                   # paddle|rapidocr|gemini-fallback
    inpaint_provider: str               # lama|opencv|none
    image_w: int
    image_h: int
    warnings: list[str] = []


class RasterLayer(BaseModel):
    name: str
    image_b64: str            # RGBA PNG
    coverage: float           # % de pixels não transparentes


class ExtractFullResult(BaseModel):
    layers: list[RasterLayer]
    texts: list[TextBlock]
    engine: str = "qwen-image-layered"
    warnings: list[str] = []


class HealthResult(BaseModel):
    ok: bool
    paddle: bool
    rapidocr: bool
    lama: bool
    qwen: bool
    gpu: bool
    vram_gb: float | None = None
