"use client";

/* Ponto de entrada do motor de composição: o pipeline grava
   `config.layout.extras` (lista ordenada de ids escolhida por nicho
   + mídia disponível) e o template despeja aqui — cada elemento se
   auto-anula quando faltam dados, então a ordem é o que vale. */

import type { ElCtx } from "./index";
import { ELEMENT_REGISTRY, hasData } from "./registry";

/* Quando um elemento renderiza NO LUGAR de uma seção fixa (serviços,
   galeria, contato), ele herda o id de âncora que a nav usa. */
const SLOT_ANCHORS: Record<string, string> = {
  "showcase.spotlight": "servicos", "showcase.carousel": "servicos",
  "index.hover": "servicos", "menu.board": "servicos",
  "menu.tabs": "servicos", "listing.cards": "servicos", "feature.cards": "servicos",
  "media.lookbook": "galeria", "media.filmstrip": "galeria",
  "map.split": "contato",
};

export function LibrarySections({ ids, ctx }: { ids?: string[]; ctx: ElCtx }) {
  if (!ids?.length) return null;
  return (
    <>
      {ids.map((id) => {
        const el = ELEMENT_REGISTRY[id];
        if (!el || !hasData(id, ctx.cfg)) return null;
        const Comp = el.render;
        const anchor = SLOT_ANCHORS[id];
        const node = <Comp key={id} ctx={ctx} />;
        return anchor ? <div key={id} id={anchor}>{node}</div> : node;
      })}
    </>
  );
}
