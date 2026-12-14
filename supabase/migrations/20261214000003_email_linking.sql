-- 簡化登入：
-- 1. 記錄使用者是否看過首次登入引導
-- 2. 俱樂部新增球員時可填 Email；球員用同一個 Email 登入後，
--    App 會問「這是你嗎？」，按確認就連結，不用再輸入認領碼。
--    一定要本人確認，避免俱樂部把別人的帳號直接綁進來。

alter table public.profiles add column onboarded_at timestamptz;

create index player_private_email_idx on public.player_private (lower(email));

-- 列出「用我的登入 Email 建立、還沒被連結」的球員檔案
create function public.my_player_invites()
returns table (player_id uuid, first_name text, last_name text, club_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, p.last_name, c.name
    from public.player_private pp
    join public.players p on p.id = pp.player_id
    join public.clubs c on c.id = p.club_id
   where auth.uid() is not null
     and nullif(auth.jwt() ->> 'email', '') is not null
     and lower(pp.email) = lower(auth.jwt() ->> 'email')
     and p.user_id is null
     and not exists (select 1 from public.players mine where mine.user_id = auth.uid());
$$;

-- 本人確認後連結
create function public.accept_player_invite(p_player_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  if exists (select 1 from public.players where user_id = auth.uid()) then
    raise exception 'already linked';
  end if;
  update public.players p
     set user_id = auth.uid()
    from public.player_private pp
   where pp.player_id = p.id
     and p.id = p_player_id
     and p.user_id is null
     and lower(pp.email) = lower(auth.jwt() ->> 'email');
  if not found then raise exception 'not allowed'; end if;
  update public.player_private set claim_code = null where player_id = p_player_id;
  return p_player_id;
end $$;

revoke execute on function public.my_player_invites() from public, anon;
revoke execute on function public.accept_player_invite(uuid) from public, anon;
grant execute on function public.my_player_invites() to authenticated;
grant execute on function public.accept_player_invite(uuid) to authenticated;
