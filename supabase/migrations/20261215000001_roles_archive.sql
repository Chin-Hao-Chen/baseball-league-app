-- 權限規格（2026-12-15 確認）：
-- 1. 有聯盟比賽紀錄的球隊、球員、俱樂部只能封存，不能刪除
-- 2. 取消「一人一個聯盟／一個俱樂部」的限制
-- 3. 平台管理員：可看、可改所有資料，可停用帳號、轉移擁有者
-- 4. 聯盟與俱樂部的管理角色分三層：擁有者（全部）、管理員（新增和編輯，不能刪）、記錄員（只能記分）
--
-- 第一位平台管理員請在 Supabase SQL Editor 執行（換成自己的登入 Email）：
--   insert into public.platform_admins (user_id) select id from auth.users where lower(email) = lower('<你的 Email>');

-- ───────────── 角色與平台管理員 ─────────────
create type public.org_role as enum ('admin', 'scorer');

alter table public.league_admins add column role public.org_role not null default 'admin';
alter table public.club_admins   add column role public.org_role not null default 'admin';

create table public.platform_admins (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
create policy "platform admins read own" on public.platform_admins for select using (user_id = auth.uid());

-- 停用帳號：被停用的人所有寫入都會被擋下（角色全部失效）
alter table public.profiles add column suspended_at timestamptz;

-- 一個人可以擁有多個聯盟、多個俱樂部
alter table public.leagues drop constraint if exists leagues_owner_id_key;
alter table public.clubs   drop constraint if exists clubs_owner_id_key;
create index if not exists leagues_owner_idx on public.leagues (owner_id);
create index if not exists clubs_owner_idx on public.clubs (owner_id);
create index if not exists league_admins_user_idx on public.league_admins (user_id);
create index if not exists club_admins_user_idx on public.club_admins (user_id);

-- 封存
alter table public.clubs   add column archived_at timestamptz;
alter table public.teams   add column archived_at timestamptz;
alter table public.players add column archived_at timestamptz;

-- ───────────── 權限輔助函式 ─────────────
create or replace function private.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

create or replace function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
     and not exists (select 1 from public.profiles where id = auth.uid() and suspended_at is not null);
$$;

-- 回傳 'owner' / 'admin' / 'scorer'，沒有角色時回傳 null；平台管理員一律視為擁有者
create or replace function private.league_role(p_league_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not private.is_active() then null
    when private.is_platform_admin() then 'owner'
    when exists (select 1 from public.leagues where id = p_league_id and owner_id = auth.uid()) then 'owner'
    else (select role::text from public.league_admins where league_id = p_league_id and user_id = auth.uid())
  end;
$$;

create or replace function private.club_role(p_club_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not private.is_active() then null
    when private.is_platform_admin() then 'owner'
    when exists (select 1 from public.clubs where id = p_club_id and owner_id = auth.uid()) then 'owner'
    else (select role::text from public.club_admins where club_id = p_club_id and user_id = auth.uid())
  end;
$$;

-- 擁有者：可以刪除、封存、指派角色
create or replace function private.is_league_owner(p_league_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.league_role(p_league_id) = 'owner', false);
$$;
create or replace function private.is_club_owner(p_club_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.club_role(p_club_id) = 'owner', false);
$$;

-- 「管理」= 擁有者或管理員（新增、編輯）。沿用原本的函式名稱，所有既有規則自動套用新定義
create or replace function private.is_league_admin(p_league_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.league_role(p_league_id) in ('owner', 'admin'), false);
$$;
create or replace function private.is_club_admin(p_club_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.club_role(p_club_id) in ('owner', 'admin'), false);
$$;

-- 「工作人員」= 任何角色（含記錄員）：可看私人聯盟、可記分
create or replace function private.is_league_staff(p_league_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.league_role(p_league_id) is not null;
$$;
create or replace function private.is_club_staff(p_club_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.club_role(p_club_id) is not null;
$$;

-- 本人與家長也要是未停用的帳號
create or replace function private.is_own_player(p_player_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active() and (
    exists (select 1 from public.players where id = p_player_id and user_id = auth.uid())
    or exists (select 1 from public.player_guardians where player_id = p_player_id and user_id = auth.uid()));
$$;

-- 記錄員也能看到私人聯盟
create or replace function private.can_view_league(p_league_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_league_public(p_league_id)
      or private.is_league_staff(p_league_id)
      or exists (
        select 1 from public.league_clubs lc
         where lc.league_id = p_league_id and lc.status = 'active'
           and (private.is_club_staff(lc.club_id)
                or exists (select 1 from public.players p
                            where p.club_id = lc.club_id
                              and p.id in (select private.my_player_ids())))
      );
$$;

-- 比賽已有紀錄：開打過、已結束，或已有記分事件
create or replace function private.game_has_record(p_game_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.games where id = p_game_id and status in ('live', 'final'))
      or exists (select 1 from public.game_events where game_id = p_game_id);
$$;

-- 記分：指定的記分員；未指定時由主隊俱樂部任何角色（含記錄員）記錄
create or replace function private.can_score_game(p_game_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active() and exists (
    select 1 from public.games g
    where g.id = p_game_id and g.status = 'live'
      and (g.scorer_user_id = auth.uid()
           or (g.scorer_user_id is null and private.is_club_staff(private.team_club(g.home_team_id))))
  );
$$;

grant execute on function private.is_platform_admin() to anon, authenticated;
grant execute on function private.is_active() to anon, authenticated;
grant execute on function private.league_role(uuid) to anon, authenticated;
grant execute on function private.club_role(uuid) to anon, authenticated;
grant execute on function private.is_league_owner(uuid) to anon, authenticated;
grant execute on function private.is_club_owner(uuid) to anon, authenticated;
grant execute on function private.is_league_staff(uuid) to anon, authenticated;
grant execute on function private.is_club_staff(uuid) to anon, authenticated;
grant execute on function private.game_has_record(uuid) to anon, authenticated;

-- ───────────── 保護欄位：停用、擁有者、封存 ─────────────
-- 資料庫後台（沒有登入使用者）不受限制
create or replace function private.guard_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.suspended_at is distinct from old.suspended_at and auth.uid() is not null and not private.is_platform_admin() then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function private.guard_profile();

create or replace function private.guard_league() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_id is distinct from old.owner_id and auth.uid() is not null and not private.is_league_owner(old.id) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
create trigger leagues_guard before update on public.leagues
  for each row execute function private.guard_league();

create or replace function private.guard_club() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.owner_id is distinct from old.owner_id or new.archived_at is distinct from old.archived_at)
     and auth.uid() is not null and not private.is_club_owner(old.id) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
create trigger clubs_guard before update on public.clubs
  for each row execute function private.guard_club();

-- 封存或取消封存俱樂部時，旗下同時封存的球隊與球員一起跟著變
create or replace function private.cascade_club_archive() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.teams set archived_at = new.archived_at
   where club_id = new.id and archived_at is not distinct from old.archived_at;
  update public.players set archived_at = new.archived_at
   where club_id = new.id and archived_at is not distinct from old.archived_at;
  return new;
end $$;
create trigger clubs_archive_cascade after update of archived_at on public.clubs
  for each row when (new.archived_at is distinct from old.archived_at)
  execute function private.cascade_club_archive();

create or replace function private.guard_archive() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.archived_at is distinct from old.archived_at and auth.uid() is not null and not private.is_club_owner(old.club_id) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
create trigger teams_guard before update on public.teams
  for each row execute function private.guard_archive();
create trigger players_guard before update on public.players
  for each row execute function private.guard_archive();

-- ───────────── 刪除：有聯盟比賽紀錄就只能封存 ─────────────
create or replace function private.before_team_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.games g
              where g.competition_id is not null
                and old.id in (g.home_team_id, g.away_team_id)
                and private.game_has_record(g.id)) then
    raise exception 'errors.archiveRequired';
  end if;
  -- 還沒開打的聯盟比賽與友誼賽一起刪除
  delete from public.games where home_team_id = old.id or away_team_id = old.id;
  return old;
end $$;

create or replace function private.before_player_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.game_lineups l join public.games g on g.id = l.game_id
              where l.player_id = old.id and g.competition_id is not null) then
    raise exception 'errors.archiveRequired';
  end if;
  return old;
end $$;
create trigger players_archive_guard before delete on public.players
  for each row execute function private.before_player_delete();

-- ───────────── 權限規則 ─────────────
-- 聯盟、俱樂部：建立需未停用；刪除只有擁有者
alter policy "leagues create own" on public.leagues with check (owner_id = auth.uid() and private.is_active());
alter policy "clubs create own" on public.clubs with check (owner_id = auth.uid() and private.is_active());
alter policy "leagues owner delete" on public.leagues using (private.is_league_owner(id));
alter policy "clubs owner delete" on public.clubs using (private.is_club_owner(id));

-- 角色名單：擁有者管理；本人看得到自己的角色
alter policy "league_admins read" on public.league_admins
  using (private.is_league_admin(league_id) or user_id = auth.uid());
alter policy "league_admins owner manage" on public.league_admins
  using (private.is_league_owner(league_id)) with check (private.is_league_owner(league_id));
alter policy "club_admins read" on public.club_admins
  using (private.is_club_admin(club_id) or user_id = auth.uid());
alter policy "club_admins owner manage" on public.club_admins
  using (private.is_club_owner(club_id)) with check (private.is_club_owner(club_id));

-- 賽事：管理員新增編輯，擁有者刪除
drop policy "competitions admin write" on public.competitions;
create policy "competitions admin insert" on public.competitions for insert with check (private.is_league_admin(league_id));
create policy "competitions admin update" on public.competitions for update
  using (private.is_league_admin(league_id)) with check (private.is_league_admin(league_id));
create policy "competitions owner delete" on public.competitions for delete using (private.is_league_owner(league_id));

-- 球場
drop policy "venues admin write" on public.venues;
create policy "venues admin insert" on public.venues for insert
  with check (case when club_id is not null then private.is_club_admin(club_id) else private.is_league_admin(league_id) end);
create policy "venues admin update" on public.venues for update
  using (case when club_id is not null then private.is_club_admin(club_id) else private.is_league_admin(league_id) end)
  with check (case when club_id is not null then private.is_club_admin(club_id) else private.is_league_admin(league_id) end);
create policy "venues owner delete" on public.venues for delete
  using (case when club_id is not null then private.is_club_owner(club_id) else private.is_league_owner(league_id) end);

-- 移出聯盟只有聯盟擁有者；退出聯盟只有俱樂部擁有者（管理員可以停權：改 status）
alter policy "league_clubs delete" on public.league_clubs
  using (private.is_league_owner(league_id) or private.is_club_owner(club_id));

-- 球隊
drop policy "teams club write" on public.teams;
create policy "teams club insert" on public.teams for insert with check (private.is_club_admin(club_id));
create policy "teams club update" on public.teams for update
  using (private.is_club_admin(club_id)) with check (private.is_club_admin(club_id));
create policy "teams owner delete" on public.teams for delete using (private.is_club_owner(club_id));

-- 球員
alter policy "players club delete" on public.players using (private.is_club_owner(club_id));

-- 封存的球隊不能再報名
alter policy "entries club create" on public.competition_entries
  with check (
    status = 'pending'
    and private.is_club_admin(private.team_club(team_id))
    and not exists (select 1 from public.teams where id = team_id and archived_at is not null)
    and exists (select 1 from public.league_clubs lc
                where lc.league_id = private.competition_league(competition_id)
                  and lc.club_id = private.team_club(team_id) and lc.status = 'active'));

-- 比賽：工作人員看得到私人聯盟的比賽；管理員排賽程、改時間、取消；擁有者只能刪尚未開打的比賽
alter policy "games read" on public.games
  using (private.can_view_league(private.competition_league(competition_id))
         or private.is_club_staff(private.team_club(home_team_id))
         or private.is_club_staff(private.team_club(away_team_id)));
drop policy "games league write" on public.games;
create policy "games league insert" on public.games for insert
  with check (private.is_league_admin(private.competition_league(competition_id)));
create policy "games league update" on public.games for update
  using (private.is_league_admin(private.competition_league(competition_id)))
  with check (private.is_league_admin(private.competition_league(competition_id)));
create policy "games league delete" on public.games for delete
  using (competition_id is not null
         and private.is_league_owner(private.competition_league(competition_id))
         and not private.game_has_record(id));

-- 友誼賽：管理員新增編輯，擁有者刪除（友誼賽紀錄屬於俱樂部自己，可刪）
drop policy "friendly club write" on public.games;
create policy "friendly club insert" on public.games for insert
  with check (competition_id is null and private.is_club_admin(friendly_club_id)
              and friendly_club_id in (private.team_club(home_team_id), private.team_club(away_team_id)));
create policy "friendly club update" on public.games for update
  using (competition_id is null and private.is_club_admin(friendly_club_id))
  with check (competition_id is null and private.is_club_admin(friendly_club_id)
              and friendly_club_id in (private.team_club(home_team_id), private.team_club(away_team_id)));
create policy "friendly owner delete" on public.games for delete
  using (competition_id is null and private.is_club_owner(friendly_club_id));

-- 簽到：俱樂部記錄員看得到全隊
alter policy "attendance read" on public.game_attendance
  using (private.is_own_player(player_id)
         or private.is_club_staff(private.player_club(player_id))
         or exists (select 1 from public.team_rosters r1
                    join public.team_rosters r2 on r1.team_id = r2.team_id
                    where r1.player_id = game_attendance.player_id
                      and r2.player_id in (select private.my_player_ids())));

-- 出賽名單：俱樂部記錄員也能排
alter policy "lineups write" on public.game_lineups
  using (private.can_score_game(game_id)
         or exists (select 1 from public.games g where g.id = game_id
                    and private.is_club_staff(private.team_club(case when side = 'home' then g.home_team_id else g.away_team_id end))))
  with check (private.can_score_game(game_id)
         or exists (select 1 from public.games g where g.id = game_id
                    and private.is_club_staff(private.team_club(case when side = 'home' then g.home_team_id else g.away_team_id end))));

-- ───────────── 流程函式 ─────────────
-- 開始記分：聯盟或兩隊俱樂部的任何角色（含記錄員）；聯盟擁有者與管理員可以接手已鎖定的比賽
create or replace function public.start_game(p_game_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.games;
  league_admin boolean;
begin
  select * into g from public.games where id = p_game_id for update;
  if not found then raise exception 'not found'; end if;
  league_admin := g.competition_id is not null and private.is_league_admin(private.competition_league(g.competition_id));
  if not ((g.competition_id is not null and private.is_league_staff(private.competition_league(g.competition_id)))
          or private.is_club_staff(private.team_club(g.home_team_id))
          or private.is_club_staff(private.team_club(g.away_team_id))) then
    raise exception 'not allowed';
  end if;
  if g.status not in ('scheduled', 'live') then raise exception 'not allowed'; end if;
  if g.status = 'live' and g.scorer_user_id is not null and g.scorer_user_id <> auth.uid() and not league_admin then
    raise exception 'scorer locked';
  end if;
  update public.games set status = 'live', scorer_user_id = auth.uid() where id = p_game_id;
end $$;

-- 回覆聯盟邀請：俱樂部擁有者或管理員
-- （沿用原函式，is_club_admin 已是新定義）

-- 角色名單（含 Email），只有擁有者看得到
create or replace function public.org_members(p_kind text, p_org_id uuid)
returns table (user_id uuid, display_name text, email text, role text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_kind = 'league' then
    if not private.is_league_owner(p_org_id) then raise exception 'not allowed'; end if;
    return query
      select l.owner_id, p.display_name, u.email::text, 'owner'::text
        from public.leagues l join public.profiles p on p.id = l.owner_id left join auth.users u on u.id = l.owner_id
       where l.id = p_org_id
      union all
      select a.user_id, p.display_name, u.email::text, a.role::text
        from public.league_admins a join public.profiles p on p.id = a.user_id left join auth.users u on u.id = a.user_id
       where a.league_id = p_org_id;
  elsif p_kind = 'club' then
    if not private.is_club_owner(p_org_id) then raise exception 'not allowed'; end if;
    return query
      select c.owner_id, p.display_name, u.email::text, 'owner'::text
        from public.clubs c join public.profiles p on p.id = c.owner_id left join auth.users u on u.id = c.owner_id
       where c.id = p_org_id
      union all
      select a.user_id, p.display_name, u.email::text, a.role::text
        from public.club_admins a join public.profiles p on p.id = a.user_id left join auth.users u on u.id = a.user_id
       where a.club_id = p_org_id;
  else
    raise exception 'not allowed';
  end if;
end $$;

-- 用 Email 指派管理員或記錄員（對方要先註冊過）；已在名單上就改角色
create or replace function public.set_org_member(p_kind text, p_org_id uuid, p_email text, p_role public.org_role) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if uid is null then raise exception 'errors.userNotFound'; end if;
  if p_kind = 'league' then
    if not private.is_league_owner(p_org_id) then raise exception 'not allowed'; end if;
    if exists (select 1 from public.leagues where id = p_org_id and owner_id = uid) then raise exception 'errors.alreadyOwner'; end if;
    insert into public.league_admins (league_id, user_id, role) values (p_org_id, uid, p_role)
    on conflict (league_id, user_id) do update set role = excluded.role;
  elsif p_kind = 'club' then
    if not private.is_club_owner(p_org_id) then raise exception 'not allowed'; end if;
    if exists (select 1 from public.clubs where id = p_org_id and owner_id = uid) then raise exception 'errors.alreadyOwner'; end if;
    insert into public.club_admins (club_id, user_id, role) values (p_org_id, uid, p_role)
    on conflict (club_id, user_id) do update set role = excluded.role;
  else
    raise exception 'not allowed';
  end if;
  return uid;
end $$;

-- 轉讓擁有者：新擁有者必須已在管理名單上；原擁有者改為管理員
create or replace function public.transfer_ownership(p_kind text, p_org_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare old_owner uuid;
begin
  if p_kind = 'league' then
    if not private.is_league_owner(p_org_id) then raise exception 'not allowed'; end if;
    if not exists (select 1 from public.league_admins where league_id = p_org_id and user_id = p_user_id) then raise exception 'not allowed'; end if;
    select owner_id into old_owner from public.leagues where id = p_org_id for update;
    update public.leagues set owner_id = p_user_id where id = p_org_id;
    delete from public.league_admins where league_id = p_org_id and user_id = p_user_id;
    insert into public.league_admins (league_id, user_id, role) values (p_org_id, old_owner, 'admin')
    on conflict (league_id, user_id) do update set role = 'admin';
  elsif p_kind = 'club' then
    if not private.is_club_owner(p_org_id) then raise exception 'not allowed'; end if;
    if not exists (select 1 from public.club_admins where club_id = p_org_id and user_id = p_user_id) then raise exception 'not allowed'; end if;
    select owner_id into old_owner from public.clubs where id = p_org_id for update;
    update public.clubs set owner_id = p_user_id where id = p_org_id;
    delete from public.club_admins where club_id = p_org_id and user_id = p_user_id;
    insert into public.club_admins (club_id, user_id, role) values (p_org_id, old_owner, 'admin')
    on conflict (club_id, user_id) do update set role = 'admin';
  else
    raise exception 'not allowed';
  end if;
end $$;

revoke all on function public.org_members(text, uuid) from public, anon;
revoke all on function public.set_org_member(text, uuid, text, public.org_role) from public, anon;
revoke all on function public.transfer_ownership(text, uuid, uuid) from public, anon;
grant execute on function public.org_members(text, uuid) to authenticated;
grant execute on function public.set_org_member(text, uuid, text, public.org_role) to authenticated;
grant execute on function public.transfer_ownership(text, uuid, uuid) to authenticated;

revoke execute on function private.guard_profile() from public, anon, authenticated;
revoke execute on function private.guard_league() from public, anon, authenticated;
revoke execute on function private.guard_club() from public, anon, authenticated;
revoke execute on function private.cascade_club_archive() from public, anon, authenticated;
revoke execute on function private.guard_archive() from public, anon, authenticated;
revoke execute on function private.before_player_delete() from public, anon, authenticated;
