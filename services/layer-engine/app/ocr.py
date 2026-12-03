"""Detecção e reconhecimento de texto — PaddleOCR (preferido) com fallback
RapidOCR/ONNX. Ambos rodam em CPU; pt-BR funciona com os modelos latinos."""
from __future__ import annotations

import numpy as np

from .schemas import TextBlock

_paddle = None
_rapid = None


def _paddle_engine():
    global _paddle
    if _paddle is None:
        from paddleocr import PaddleOCR  # type: ignore
        _paddle = PaddleOCR(lang="pt", use_textline_orientation=True)
    return _paddle


def _rapid_engine():
    global _rapid
    if _rapid is None:
        from rapidocr_onnxruntime import RapidOCR  # type: ignore
        _rapid = RapidOCR()
    return _rapid


def paddle_available() -> bool:
    try:
        import paddleocr  # noqa: F401
        return True
    except Exception:
        return False


def rapid_available() -> bool:
    try:
        import rapidocr_onnxruntime  # noqa: F401
        return True
    except Exception:
        return False


def detect_texts(img_rgb: np.ndarray) -> tuple[list[TextBlock], str]:
    """Retorna blocos com box em % (0-100) do canvas e o provedor usado."""
    h_img, w_img = img_rgb.shape[:2]
    blocks: list[TextBlock] = []

    if paddle_available():
        engine = _paddle_engine()
        out = engine.predict(img_rgb)
        provider = "paddle"
        recs = getattr(out[0], "json", None) or []
        if hasattr(out[0], "get"):
            recs = [out[0]]
        for rec in recs:
            # PaddleOCR 3.x: rec.json -> {res:{rec_texts,rec_scores,rec_polys,dt_polys}}
            data = getattr(rec, "json", rec)
            res = data.get("res", data) if isinstance(data, dict) else {}
            texts = res.get("rec_texts", [])
            scores = res.get("rec_scores", [])
            polys = res.get("dt_polys") or res.get("rec_polys") or []
            for i, txt in enumerate(texts):
                poly = np.asarray(polys[i], dtype=float) if i < len(polys) else None
                if poly is None or poly.size == 0:
                    continue
                xs, ys = poly[:, 0], poly[:, 1]
                x0, y0, x1, y1 = xs.min(), ys.min(), xs.max(), ys.max()
                blocks.append(TextBlock(
                    text=str(txt),
                    x=round(100 * x0 / w_img, 2), y=round(100 * y0 / h_img, 2),
                    w=round(100 * (x1 - x0) / w_img, 2), h=round(100 * (y1 - y0) / h_img, 2),
                    confidence=round(float(scores[i]) if i < len(scores) else 0.0, 3),
                ))
        return _classify(blocks), provider

    if rapid_available():
        engine = _rapid_engine()
        result, _ = engine(img_rgb)
        provider = "rapidocr"
        for item in (result or []):
            box, txt, score = item
            poly = np.asarray(box, dtype=float)
            xs, ys = poly[:, 0], poly[:, 1]
            x0, y0, x1, y1 = xs.min(), ys.min(), xs.max(), ys.max()
            blocks.append(TextBlock(
                text=str(txt),
                x=round(100 * x0 / w_img, 2), y=round(100 * y0 / h_img, 2),
                w=round(100 * (x1 - x0) / w_img, 2), h=round(100 * (y1 - y0) / h_img, 2),
                confidence=round(float(score), 3),
            ))
        return _classify(blocks), provider

    return [], "none"


def _classify(blocks: list[TextBlock]) -> list[TextBlock]:
    """Heurística de papel tipográfico: título = maior altura; CTA = curto no
    terço inferior; resto = body/subtitle pela posição relativa ao título."""
    if not blocks:
        return blocks
    max_h = max(b.h for b in blocks) or 1
    for b in blocks:
        up = b.text.isupper() and len(b.text) > 2
        if b.h >= max_h * 0.75:
            b.role = "title"
        elif b.y > 75 and len(b.text) <= 30:
            b.role = "cta" if len(b.text) <= 20 else "foot"
        elif up:
            b.role = "subtitle"
        else:
            b.role = "body"
    return blocks


def estimate_typography(img_rgb: np.ndarray, b: TextBlock) -> TextBlock:
    """Cor dominante + tamanho (px) + peso aproximado da região da box."""
    h_img, w_img = img_rgb.shape[:2]
    x0 = int(b.x / 100 * w_img); y0 = int(b.y / 100 * h_img)
    x1 = int((b.x + b.w) / 100 * w_img); y1 = int((b.y + b.h) / 100 * h_img)
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(w_img, x1), min(h_img, y1)
    if x1 - x0 < 4 or y1 - y0 < 4:
        return b
    region = img_rgb[y0:y1, x0:x1]
    gray = region.mean(axis=2)
    # Texto = pixels mais divergentes da mediana da região (funciona p/ texto
    # claro e escuro). Amostra a cor média desse subconjunto.
    med = np.median(gray)
    mask = np.abs(gray - med) > max(18, gray.std() * 0.9)
    if mask.sum() >= 8:
        col = region[mask].mean(axis=0)
        b.color = "#%02x%02x%02x" % tuple(int(c) for c in col)
        # densidade de traço → peso aproximado
        density = float(mask.mean())
        b.weight = int(min(900, max(300, round(300 + density * 1200, -2))))
    b.size_px = round(float(y1 - y0) * 0.78, 1)   # glifo ≈ 78% da altura da linha
    return b
