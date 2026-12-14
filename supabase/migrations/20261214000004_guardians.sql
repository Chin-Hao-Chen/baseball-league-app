-- 家長：可以追蹤自己的（未成年）球員，並替孩子回覆出勤。
-- 連結方式：俱樂部在球員資料填家長 Email（家長登入後確認），或家長輸入孩子的認領碼。
-- 一個球員可以有多位家長；一位家長可以有多個孩子。

create table public.player_guardians (
  player_id  uuid not null references public.players (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, user_id)
);
create index player_guardians_user_idx on public.player_guardians (user_id);
alter table public.player_guardians enable row level security;

alter table public.player_private add column guardian_email text;
create index player_private_guardian_email_idx on public.player_private (lower(guardian_email));

-- 「本人」改成包含家長：出勤、個資、轉會申請等原本只限本人的權限，家長也能代為處理
create or replace function private.is_own_player(p_player_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.players where id = p_player_id and user_id = auth.uid())
      or exists (select 1 from public.player_guardians where player_id = p_player_id and user_id = auth.uid());
$$;

-- 我本人和我的孩子的球員 id
create function private.my_player_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.players where user_id = auth.uid()
  union
  select player_id from public.player_guardians where user_id = auth.uid();
$$;

create policy "guardians read" on public.player_guardians for select
  using (user_id = auth.uid() or private.is_club_admin(private.player_club(player_id)));
create policy "guardians remove" on public.player_guardians for delete
  using (user_id = auth.uid() or private.is_club_admin(private.player_club(player_id)));

-- 出勤：家長也能看到孩子隊友的出勤人數
drop policy "attendance read" on public.game_attendance;
create policy "attendance read" on public.game_attendance for select
  using (private.is_own_player(player_id)
         or private.is_club_admin(private.player_club(player_id))
         or exists (select 1 from public.team_rosters r1
                    join public.team_rosters r2 on r1.team_id = r2.team_id
                    where r1.player_id = game_attendance.player_id
                      and r2.player_id in (select private.my_player_ids())));

-- 俱樂部用我的 Email 登記為家長、等我確認的孩子
create function public.my_guardian_invites()
returns table (player_id uuid, first_name text, last_name text, club_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, p.last_name, c.name
    from public.player_private pp
    join public.players p on p.id = pp.player_id
    join public.clubs c on c.id = p.club_id
   where auth.uid() is not null
     and nullif(auth.jwt() ->> 'email', '') is not null
     and lower(pp.guardian_email) = lower(auth.jwt() ->> 'email')
     and not exists (select 1 from public.player_guardians g where g.player_id = p.id and g.user_id = auth.uid());
$$;

create function public.accept_guardian_invite(p_player_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.player_private
     where player_id = p_player_id and lower(guardian_email) = lower(auth.jwt() ->> 'email')
  ) then
    raise exception 'not allowed';
  end if;
  insert into public.player_guardians (player_id, user_id) values (p_player_id, auth.uid())
  on conflict do nothing;
  return p_player_id;
end $$;

-- 用孩子的認領碼成為家長（認領碼保留，另一位家長或孩子本人之後仍可使用）
create function public.claim_as_guardian(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  select player_id into pid from public.player_private where claim_code = p_code;
  if pid is null then raise exception 'invalid code'; end if;
  insert into public.player_guardians (player_id, user_id) values (pid, auth.uid())
  on conflict do nothing;
  return pid;
end $$;

-- 出勤的讀取規則會用到，訪客也要能執行（未登入時回傳空集合）
grant execute on function private.my_player_ids() to anon, authenticated;
revoke execute on function public.my_guardian_invites() from public, anon;
revoke execute on function public.accept_guardian_invite(uuid) from public, anon;
revoke execute on function public.claim_as_guardian(text) from public, anon;
grant execute on function public.my_guardian_invites() to authenticated;
grant execute on function public.accept_guardian_invite(uuid) to authenticated;
grant execute on function public.claim_as_guardian(text) to authenticated;
