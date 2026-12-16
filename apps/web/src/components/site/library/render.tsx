"use client";

/* Ponto de entrada do motor de composição: o pipeline grava
   `config.layout.extras` (lista ordenada de ids escolhida por nicho
   + mídia disponível) e o template despeja aqui — cada elemento se
   auto-anula quando faltam dados, então a ordem é o que vale. */

import type { ElCtx } from "./index";
import { ELEMENT_REGISTRY, hasData } from "./registry";

export function LibrarySections({ ids, ctx }: { ids?: string[]; ctx: ElCtx }) {
  if (!ids?.length) return null;
  return (
    <>
      {ids.map((id) => {
        const el = ELEMENT_REGISTRY[id];
        if (!el || !hasData(id, ctx.cfg)) return null;
        const Comp = el.render;
        return <Comp key={id} ctx={ctx} />;
      })}
    </>
  );
}
