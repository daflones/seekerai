# maps-scraper

Busca de estabelecimentos no Google Maps por HTTP, sem navegador e sem chave.
O `gen-service` consulta este serviço primeiro e cai no Serper quando ele falha.

- `POST /maps` com `Authorization: Bearer $MAPS_SCRAPER_TOKEN` e `{ q, gl, hl, page, ll }`.
  Responde `{ ll, places }` no formato do Serper `/maps`.
- `POST /place` com `{ cid, gl, hl }`. Responde a ficha do lugar: avaliações com texto,
  até 8 fotos e horários. O Google só entrega de 5 a 8 avaliações por aqui.
- `GET /health` mostra contadores e a última falha. `pausado: true` significa que o
  Google recusou 3 consultas seguidas e o serviço está 5 minutos sem insistir.

No EasyPanel roda como `sites/maps`, sem domínio: só é acessível em
`http://sites_maps:8080` pelos serviços do mesmo projeto. No `gen`, as variáveis são
`MAPS_SCRAPER_URL` e `MAPS_SCRAPER_TOKEN`; remover `MAPS_SCRAPER_URL` e reiniciar volta
a usar só o Serper.

O Google não documenta o formato da resposta. Se ele mudar, `src/google.mjs` devolve
erro em vez de dados errados, e os índices de lá precisam ser atualizados.

Testes: `npm test`.
