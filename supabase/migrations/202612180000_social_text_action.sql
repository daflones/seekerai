begin;

-- Social Studio: ações "Gerar tema" e "Gerar legenda" da aba Criar arte —
-- textos rápidos de assistência (1 crédito cada), mais baratos que
-- regenerar a arte inteira (social_post).

alter table public.credit_action_rules drop constraint if exists credit_action_rules_action_check;
alter table public.credit_action_rules add constraint credit_action_rules_action_check
  check (action in ('search', 'generate_image', 'generate_site', 'deep_strategy',
                    'sales_reply', 'whatsapp_check', 'lead_assist', 'image_prompt',
                    'generate_app', 'editor_assist', 'enhance_reply', 'generate_post',
                    'social_analyze', 'social_brandkit', 'social_post', 'social_plan',
                    'social_typo', 'social_color', 'social_text'));

alter table public.services_catalog drop constraint if exists services_catalog_enabled_actions_scope;
alter table public.services_catalog add constraint services_catalog_enabled_actions_scope
  check (enabled_actions <@ array['search', 'deep_strategy', 'sales_reply',
                                  'generate_site', 'generate_image', 'whatsapp_check',
                                  'lead_assist', 'image_prompt', 'generate_app',
                                  'editor_assist', 'enhance_reply', 'generate_post',
                                  'social_analyze', 'social_brandkit', 'social_post',
                                  'social_plan', 'social_typo', 'social_color',
                                  'social_text']);

alter table public.lead_outputs drop constraint if exists lead_outputs_tipo_check;
alter table public.lead_outputs add constraint lead_outputs_tipo_check
  check (tipo in ('sales_reply', 'deep_strategy', 'generate_site', 'generate_image',
                  'image_prompt', 'generate_post', 'social_analyze', 'social_brandkit',
                  'social_post', 'social_plan', 'social_typo', 'social_color',
                  'social_text'));

insert into public.credit_action_rules (action, cost, enabled) values
  ('social_text', 1, true)
on conflict (action) do nothing;

update public.services_catalog
  set enabled_actions = enabled_actions || array['social_text']::text[]
where slug in ('social', 'design', 'branding')
  and not enabled_actions @> array['social_text']::text[];

commit;
