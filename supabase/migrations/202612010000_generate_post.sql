begin;

-- Geração de posts (Instagram/WhatsApp) por lead: a IA escreve a copy
-- (slides + legenda) e o app renderiza PNG profissional via templates.
-- Custa 2 créditos como a imagem avulsa; vale pra qualquer serviço que
-- já tenha generate_image (mesmo público de social media/design).
alter table public.credit_action_rules drop constraint if exists credit_action_rules_action_check;
alter table public.credit_action_rules add constraint credit_action_rules_action_check
  check (action in ('search', 'generate_image', 'generate_site', 'deep_strategy',
                    'sales_reply', 'whatsapp_check', 'lead_assist', 'image_prompt',
                    'generate_app', 'editor_assist', 'enhance_reply', 'generate_post'));

alter table public.services_catalog drop constraint if exists services_catalog_enabled_actions_scope;
alter table public.services_catalog add constraint services_catalog_enabled_actions_scope
  check (enabled_actions <@ array['search', 'deep_strategy', 'sales_reply',
                                  'generate_site', 'generate_image', 'whatsapp_check',
                                  'lead_assist', 'image_prompt', 'generate_app',
                                  'editor_assist', 'enhance_reply', 'generate_post']);

alter table public.lead_outputs drop constraint if exists lead_outputs_tipo_check;
alter table public.lead_outputs add constraint lead_outputs_tipo_check
  check (tipo in ('sales_reply', 'deep_strategy', 'generate_site', 'generate_image',
                  'image_prompt', 'generate_post'));

insert into public.credit_action_rules (action, cost, enabled) values
  ('generate_post', 2, true)
on conflict (action) do update set cost = 2, enabled = true;

-- Habilita nos serviços que já geram imagem (post é imagem com layout).
update public.services_catalog
  set enabled_actions = enabled_actions || array['generate_post']::text[]
where enabled_actions @> array['generate_image']::text[]
  and not enabled_actions @> array['generate_post']::text[];

commit;
