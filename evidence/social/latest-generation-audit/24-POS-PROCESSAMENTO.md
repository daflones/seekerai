# 24 — Pós-processamento

## O que aconteceu DEPOIS do retorno do modelo

1. **Upload da arte bruta** — b64 do provedor → `site-assets/social/…/gen/*-s0a2.png` (1024×1024 PNG, sem compressão adicional). A imagem entregue ao usuário **é a saída bruta** do gpt-image-2.6-sunburst — sem recorte, filtro, overlay de logo ou re-render de texto.
2. **Layerize (vision)** — `spec_editavel` em meta: `layerized:true`, `layerize_texts:4`, `layer_provider:"vision"`. Um modelo de visão leu a arte e extraiu **4 textos** (título, 2 partes do micro, assinatura) + gerou `layerize-base.jpg` (base reconstruída por IA — warning persistido: "pode alterar detalhes fora do texto"). Habilita "Tornar editável" sem alterar a arte exibida.
3. **spec.slides** — slide 1 com `layers[]` (estrutura editável) montado a partir do layerize; a `imagem` continua a arte bruta.
4. **Persistência** — `social_posts` insert: `images:[final-s0a2.png]`, caption/hashtags do copywriter, `qualidade:5.9`, meta completa (config, refs, versoes, digest, phash, layerize, custo).
5. **NÃO houve**: compressão lossy da arte final, composição programática de logo (usar_logo:nao), overlay de texto real (composite desligado), Satori.

## Antes vs depois

`layerize-base.jpg` é a base reconstruída da arte (IA removeu/repreencheu áreas de texto) — arquivo separado, **não** o que o usuário vê. Arte exibida = bruta do modelo. Ver `images/layerize-base.jpg` vs `images/final-s0a2.png`.
