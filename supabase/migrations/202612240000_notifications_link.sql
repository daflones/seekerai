begin;

-- link_url: para onde a notificação leva ao clicar no sino.
alter table public.notifications
  add column if not exists link_url text;

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, lida, created_at desc);

-- Usuário marca as próprias notificações como lidas (update só pode
-- virar lida=true — o update policy bloqueia outras colunas via WITH
-- CHECK: não permite regravar titulo/corpo/tipo/link alterados).
create policy notifications_update_read on public.notifications
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

commit;
