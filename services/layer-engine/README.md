# SeekerAI Layer Engine

Microsserviço de decomposição de artes do Social Studio — alternativa open
source ao Ideogram Layerize. Roda após a geração da arte; não interfere no
motor de geração.

## Modos

| Modo | Stack | Hardware | Provedor (`social_layer_provider`) |
|---|---|---|---|
| Textos editáveis | PaddleOCR → RapidOCR + LaMa → OpenCV | CPU | `engine_light` |
| Decomposição completa | Qwen-Image-Layered (RGBA, variável/recursivo) | GPU CUDA ≥ ~20 GB | `engine_full` |
| — | Ideogram Layerize (externo) | API paga | `ideogram` |
| — | Gemini OCR + edição generativa | OpenRouter | `vision` (funciona sem este serviço) |

`auto` (padrão): ideogram → engine_light → vision.

## Endpoints

- `POST /layers/extract-text` — base sem textos + blocos (box%, cor, peso, papel, confiança)
- `POST /layers/extract` — camadas RGBA (Qwen-Image-Layered, GPU)
- `POST /layers/inpaint` — inpaint avulso por máscara
- `POST /layers/segment` — SAM 2 (reservado, 501)
- `GET /jobs/{id}` — resultado de chamadas `async_run=true`
- `GET /health` — capacidades (paddle/rapidocr/lama/qwen/gpu/vram)

## Rodar

```bash
# CPU (modo leve)
docker build -t layer-engine .
docker run -p 8200:8200 -e LAYER_ENGINE_TOKEN=secreto layer-engine

# GPU (modo completo)
docker build --target full -t layer-engine:gpu .
docker run --gpus all -p 8200:8200 -e LAYER_ENGINE_TOKEN=secreto layer-engine:gpu
```

Backend: `LAYER_ENGINE_URL` + `LAYER_ENGINE_TOKEN` (env ou secrets do admin).
