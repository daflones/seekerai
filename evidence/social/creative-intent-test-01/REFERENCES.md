# Referências — Teste Intent 01 (15:40:03)

## Enviadas ao gerador (payload.input_references — CONFIRMADO)

| # | Ref | Papel no prompt | Score (ig_cache) | Categorias |
|---|-----|----------------|------------------|------------|
| 1 | ig-5.jpg | foto real — ambiente/produto/identidade | q:0.9 | prato, bebida, ambiente_externo |
| 2 | ig-8.jpg | foto real — ambiente/produto/identidade | q:0.8 | produto, prato, ambiente_externo |
| 3 | ig-2.jpg | foto real — ambiente/produto/identidade | q:0.9 | prato, produto |
| 4 | ig-1.jpg | foto real — ambiente/produto/identidade | q:0.8 | serviço, pessoa, ambiente_externo |

**Idênticas ao Benchmark SeekerAI 1** — mesmo conjunto (ig-5, 8, 2, 1) e mesma ordem. A seleção por score + categorias funcionou exatamente como no benchmark.

## Ausentes (por configuração — CONFIRMADO)
- Espécime tipográfico: OFF (`social_intent_typo_spec=0`)
- Referências profissionais (design-lib): OFF (`social_intent_profs=0`)
- Refs manuais do usuário: nenhuma enviada no teste

## Permissões
Refs IG entram como `input_references` de composição (permitidas para
influência, não para cópia — o tech block instrui "preserve características
essenciais, inspire-se sem copiar").

## Logo na arte final (CONFIRMADO)
O porta-guardanapos com "DUMARE" na imagem final é **invenção do gerador**:
no lab o tech block foi montado com `logo:false` → a linha "não desenhe
logotipo" NÃO foi incluída (ver TECH-BLOCK.txt — a linha está ausente).
O manual do benchmark também não tinha essa guarda, mas pedia
"não invente... logotipos" no corpo do prompt — o automático não pediu.
