begin;

-- Usuário apaga as próprias notificações (o X do sino e dos avisos
-- da dashboard bate no mesmo DELETE — some dos dois lugares).
create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (auth.uid() = user_id);

grant delete on public.notifications to authenticated;

commit;
