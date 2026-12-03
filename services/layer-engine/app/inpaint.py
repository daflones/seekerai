"""Inpainting das regiões de texto — LaMa (preferido) com fallback OpenCV.
LaMa reconstrói fundos complexos (fotografia, gradientes, texturas); o
fallback Telea/NS serve para áreas pequenas e planas."""
from __future__ import annotations

import base64
import io

import numpy as np
from PIL import Image

_lama = None


def lama_available() -> bool:
    try:
        import simple_lama_inpainting  # noqa: F401
        import torch  # noqa: F401
        return True
    except Exception:
        return False


def _lama():
    global _lama
    if _lama is None:
        from simple_lama_inpainting import SimpleLama  # type: ignore
        _lama = SimpleLama()
    return _lama


def mask_from_blocks(w: int, h: int, blocks, dilate_pct: float = 1.2) -> np.ndarray:
    """Máscara 8-bit das caixas de texto (com dilatação para cobrir sombras)."""
    import cv2
    mask = np.zeros((h, w), dtype=np.uint8)
    for b in blocks:
        x0 = int(b.x / 100 * w); y0 = int(b.y / 100 * h)
        x1 = int((b.x + b.w) / 100 * w); y1 = int((b.y + b.h) / 100 * h)
        pad = int(max(4, (x1 - x0) * dilate_pct * 0.04, (y1 - y0) * dilate_pct * 0.15))
        cv2.rectangle(mask, (max(0, x0 - pad), max(0, y0 - pad)),
                      (min(w, x1 + pad), min(h, y1 + pad)), 255, -1)
    kernel = np.ones((5, 5), np.uint8)
    return cv2.dilate(mask, kernel, iterations=1)


def inpaint(img_rgb: np.ndarray, mask: np.ndarray) -> tuple[np.ndarray, str]:
    """Devolve a imagem sem os textos + provedor usado."""
    if lama_available():
        pil = Image.fromarray(img_rgb)
        pil_mask = Image.fromarray(mask)
        out = _lama()(pil, pil_mask)
        return np.asarray(out.convert("RGB")), "lama"
    try:
        import cv2
        bgr = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2BGR)
        # Telea primeiro; NS como plano B em máscaras grandes
        ratio = float(mask.mean() / 255)
        method = cv2.INPAINT_NS if ratio > 0.02 else cv2.INPAINT_TELEA
        out = cv2.inpaint(bgr, mask, 7, method)
        return cv2.cvtColor(out, cv2.COLOR_BGR2RGB), "opencv"
    except Exception:
        return img_rgb, "none"


def to_b64(img_rgb: np.ndarray) -> str:
    buf = io.BytesIO()
    Image.fromarray(img_rgb).save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode()
