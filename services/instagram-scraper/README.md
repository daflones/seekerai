# instagram-scraper

Lê perfis abertos do Instagram com um Chromium, sem login. O `gen-service` usa este
serviço primeiro na criação de sites e cai no ScrapeCreators quando ele falha.

- `POST /profile` com `Authorization: Bearer $INSTAGRAM_SCRAPER_TOKEN` e `{ handle }`.
  Responde bio, seguidores, posts, links e os 12 posts mais recentes. Abre 1 página.
- `POST /media` com `{ handle }`. Responde `{ isPrivate, images, videos, captions }`: até 10
  fotos grandes e 3 reels. Abre no máximo 8 páginas.
- `POST /video` com `{ url }` de um vídeo do Instagram. Responde o mp4 em versão leve
  (480 px de largura, até 20 s). Uma conversão por vez.
- `GET /health` mostra contadores e a última falha. `pausado: true` significa que o
  Instagram recusou 3 leituras seguidas e o serviço está 10 minutos sem insistir.

`404` quer dizer que o perfil não está disponível. Conta privada responde sem mídias.

Os links do Instagram vencem: vídeo em cerca de 1 dia e meio, foto em 4 a 5 dias. Quem
consome precisa guardar uma cópia se for usar depois disso.

No EasyPanel roda como `sites/instagram`, sem domínio: só é acessível em
`http://sites_instagram:8080` pelos serviços do mesmo projeto. No `gen`, as variáveis são
`INSTAGRAM_SCRAPER_URL` e `INSTAGRAM_SCRAPER_TOKEN`; remover `INSTAGRAM_SCRAPER_URL` e
reiniciar volta a usar só o ScrapeCreators.

O Instagram não documenta o formato da página. Se ele mudar, `src/instagram.mjs` devolve
erro em vez de dados errados, e os nomes de campo de lá precisam ser atualizados.

Testes: `npm test`.
