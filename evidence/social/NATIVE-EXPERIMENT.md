# Creative Lab: protocolo de comparação

Teste administrativo isolado. Não consome créditos do cliente nem publica posts. As chamadas aos provedores têm custo real. Nenhuma conclusão visual foi registrada ainda.

## Rodar sem push

1. Use um Supabase de desenvolvimento com a migração `202612170000_native_art_lab.sql` aplicada e o storage ativo. A migração cria duas tabelas privadas e o bucket privado `art-lab`; não requer mudar o schema do Social Studio. Não use o projeto de produção como banco local por engano.
2. Configure `OPENROUTER_API_KEY` no servidor para B/C; o modo A usa os provedores já configurados do Social Studio. Não é necessária uma chave da OpenAI direta.
3. Rode `npm run dev`, entre como admin e abra Social Studio → Gerar arte → Experimento. Escolha Feed ou Retrato. Confira as referências antes de confirmar. Se quiser comparar também o modo B, informe o prompt manual **antes de congelar** o caso. O clique em Experimento sozinho não gera cobrança.
4. No painel Social IA, abra o mesmo caso em Creative Lab. Não mude o briefing entre modos. Use três amostras independentes por modo, não três edições da mesma arte. A reutiliza a sequência do laboratório Seeker (copy, direção, geração e revisão); não é um replay de todos os retries do job de produção. B chama Images com `input_references` se houver arquivos; C chama Responses. O refinamento de C é outra amostra vinculada à original e não entra na comparação de primeira geração.
5. Antes de abrir os prompts, avalie cada imagem no celular: clareza comercial, criatividade, tipografia, diagramação, construção gráfica, fidelidade e originalidade. Registre problemas concretos. Produto trocado, texto obrigatório alterado ou logo redesenhada reprovam a arte. Compare marcas e formatos antes de recomendar migração.
6. Associe o custo total conciliado a cada tentativa, inclusive falhas cobradas e revisão. O custo por aprovada é a soma desses valores dividida pelo número aprovado; sem dados suficientes não há valor. Estimativas da interface não são faturas. Guarde também tempo, hashes dos arquivos, composição protegida, prompt manual, prompt A e `revised_prompt` de C (pode faltar).

O teste de composição reserva a metade inferior para uma única foto protegida e o canto superior direito para a logo, igualmente nos três braços. Isso limita o layout: avalie também cenários com transformação autorizada e sem logo. O arquivo original não é sobrescrito. No caso de transformação autorizada, fidelidade visual exige inspeção, não basta verificar o hash enviado.

## Contrato documentado

- [Server tool do OpenRouter](https://openrouter.ai/docs/guides/features/server-tools/image-generation): `openrouter:image_generation`, imagem no `result`, direção enviada no `prompt`. O trace separa `tool_prompt` de `revised_prompt`.
- [Image prompting](https://developers.openai.com/api/docs/guides/image-prompting): decisões visíveis, texto literal e separação entre pedido e restrições de edição.
- [Responses do OpenRouter](https://openrouter.ai/docs/api_reference/responses/overview): `openai/gpt-6.2-astra` no topo, `openai/gpt-image-2.6-sunburst` em `tools[].parameters.model`. API sem estado: reenvia briefing, imagens e arte anterior, sem `previous_response_id`.
- A disponibilidade na conta é verificada pela chamada real. Uma recusa do provedor é registrada como falha, não como autorização para substituir o modelo.
