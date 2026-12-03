"""Decomposição completa — Qwen-Image-Layered (Apache 2.0, ~20B params).
Requer GPU CUDA (>= ~20 GB VRAM em bf16; existem quantizações). O pipeline é
carregado sob demanda para não bloquear o modo leve em hosts CPU-only."""
from __future__ import annotations

import base64
import io

import numpy as np
from PIL import Image

from .schemas import RasterLayer

_pipe = None


def gpu_info() -> tuple[bool, float | None]:
    try:
        import torch
        if torch.cuda.is_available():
            props = torch.cuda.get_device_properties(0)
            return True, round(props.total_memory / 1e9, 1)
    except Exception:
        pass
    return False, None


def qwen_available() -> bool:
    try:
        import torch
        import diffusers  # noqa: F401
        return torch.cuda.is_available()
    except Exception:
        return False


def _pipe_load():
    global _pipe
    if _pipe is None:
        import torch
        from diffusers import QwenImageLayeredPipeline
        _pipe = QwenImageLayeredPipeline.from_pretrained(
            "Qwen/Qwen-Image-Layered", torch_dtype=torch.bfloat16)
        _pipe = _pipe.to("cuda")
        _pipe.set_progress_bar_config(disable=True)
    return _pipe


def decompose(image: Image.Image, layers: int = 4, resolution: int = 640,
              seed: int = 777) -> list[RasterLayer]:
    """Decompõe em `layers` camadas RGBA (variável/recursivo no modelo)."""
    import torch
    pipe = _pipe_load()
    out = pipe(
        image=image.convert("RGBA"),
        generator=torch.Generator(device="cuda").manual_seed(seed),
        true_cfg_scale=4.0,
        negative_prompt=" ",
        num_inference_steps=50,
        num_images_per_prompt=1,
        layers=layers,
        resolution=resolution,   # 640 recomendado; 1024 disponível
        cfg_normalize=True,
        use_en_prompt=True,
    )
    result: list[RasterLayer] = []
    for i, layer_img in enumerate(out.images[0]):
        arr = np.asarray(layer_img)
        coverage = float((arr[..., 3] > 8).mean()) if arr.ndim == 3 else 1.0
        buf = io.BytesIO()
        layer_img.save(buf, format="PNG")
        result.append(RasterLayer(
            name=f"camada_{i}",
            image_b64=base64.b64encode(buf.getvalue()).decode(),
            coverage=round(coverage, 4),
        ))
    return result
