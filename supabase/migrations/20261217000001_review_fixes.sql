-- 程式碼審查修正（權限漏洞）
-- 1. 記分員不能直接改 games：只能透過 update_live、finish_game
-- 2. 追蹤不公開的聯盟要先看得到；不公開聯盟的比賽不推播給「追蹤者」（球員與家長照常）
-- 3. 出賽名單：比賽結束後只有聯盟管理員能改；名單上的球員必須屬於那一隊（或是這場的客串）
-- 4. 關聯欄位不能被改到別的俱樂部、球隊；聯賽比賽的兩隊必須已核准報名
-- 5. 俱樂部不能替別人連結帳號，只能解除連結（連結要本人確認或用認領碼）
-- 6. 刪除球隊時，別的俱樂部有紀錄的友誼賽不會被一起刪掉
-- 7. set_org_member 先檢查權限，再查 Email，避免被拿來查誰有註冊

-- 判斷是不是從 API 直接寫入（anon／authenticated）；經由 security definer 函式寫入時 current_user 是函式擁有者
create or replace function private.is_api_write() returns boolean
language sql stable set search_path = '' as $$
  select current_user in ('anon', 'authenticated');
$$;
grant execute on function private.is_api_write() to anon, authenticated;

-- ───────────── 1. 記分員 ─────────────
drop policy if exists "games scorer update" on public.games;

-- ───────────── 2. 追蹤與推播 ─────────────
alter policy "follows own" on public.follows
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (league_id is null or private.can_view_league(league_id)));

create or replace function private.game_audience(g public.games) returns setof uuid
language sql stable security definer set search_path = '' as $$
  -- 追蹤者只收公開聯盟的比賽與友誼賽
  select x.user_id from (
    select f.user_id from public.follows f
     where f.team_id in (g.home_team_id, g.away_team_id)
        or f.league_id = private.competition_league(g.competition_id)
    union
    select pf.user_id from public.team_rosters r join public.player_follows pf on pf.player_id = r.player_id
     where r.team_id in (g.home_team_id, g.away_team_id)
  ) x
  where g.competition_id is null or private.is_league_public(private.competition_league(g.competition_id))
  union
  select p.user_id from public.team_rosters r join public.players p on p.id = r.player_id
   where r.team_id in (g.home_team_id, g.away_team_id) and p.user_id is not null
  union
  select pg.user_id from public.team_rosters r join public.player_guardians pg on pg.player_id = r.player_id
   where r.team_id in (g.home_team_id, g.away_team_id);
$$;

-- ───────────── 3. 出賽名單 ─────────────
create or replace function private.can_edit_lineup(p_game_id uuid, p_side public.team_side) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.games g
     where g.id = p_game_id
       and (
         (g.competition_id is not null and private.is_league_admin(private.competition_league(g.competition_id)))
         or (g.competition_id is null and private.is_club_admin(g.friendly_club_id))
         or (g.status in ('scheduled', 'live')
             and (private.can_score_game(g.id)
                  or private.is_club_staff(private.team_club(case when p_side = 'home' then g.home_team_id else g.away_team_id end))))
       )
  );
$$;
grant execute on function private.can_edit_lineup(uuid, public.team_side) to authenticated;

create or replace function private.lineup_player_ok(p_game_id uuid, p_side public.team_side, p_player_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.games g join public.players p on p.id = p_player_id
     where g.id = p_game_id
       and (p.guest_game_id = g.id
            or (p.guest_game_id is null
                and p.club_id = private.team_club(case when p_side = 'home' then g.home_team_id else g.away_team_id end)))
  );
$$;
grant execute on function private.lineup_player_ok(uuid, public.team_side, uuid) to authenticated;

alter policy "lineups write" on public.game_lineups
  using (private.can_edit_lineup(game_id, side))
  with check (private.can_edit_lineup(game_id, side) and private.lineup_player_ok(game_id, side, player_id));

-- ───────────── 4. 關聯欄位 ─────────────
create or replace function private.guard_league_club_keys() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_api_write() and (new.league_id is distinct from old.league_id or new.club_id is distinct from old.club_id) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
create trigger league_clubs_keys before update on public.league_clubs
  for each row execute function private.guard_league_club_keys();

create or replace function private.guard_entry_keys() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_api_write() and (new.competition_id is distinct from old.competition_id or new.team_id is distinct from old.team_id) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
create trigger entries_keys before update on public.competition_entries
  for each row execute function private.guard_entry_keys();

create or replace function private.team_entered(p_competition_id uuid, p_team_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.competition_entries
                  where competition_id = p_competition_id and team_id = p_team_id and status = 'approved');
$$;
grant execute on function private.team_entered(uuid, uuid) to authenticated;

create or replace function private.guard_game_teams() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_api_write() and new.competition_id is not null
     and (tg_op = 'INSERT'
          or new.competition_id is distinct from old.competition_id
          or new.home_team_id is distinct from old.home_team_id
          or new.away_team_id is distinct from old.away_team_id)
     and not (private.team_entered(new.competition_id, new.home_team_id)
              and private.team_entered(new.competition_id, new.away_team_id)) then
    raise exception 'errors.teamNotEntered';
  end if;
  return new;
end $$;
create trigger games_teams_guard before insert or update on public.games
  for each row execute function private.guard_game_teams();

-- ───────────── 5. 連結帳號 ─────────────
create or replace function private.guard_player_link() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_api_write() and new.user_id is not null
     and (tg_op = 'INSERT' or new.user_id is distinct from old.user_id) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
create trigger players_link_guard before insert or update on public.players
  for each row execute function private.guard_player_link();

-- ───────────── 6. 刪除球隊 ─────────────
create or replace function private.before_team_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- 有紀錄的聯盟比賽，或別的俱樂部有紀錄的友誼賽：只能封存
  if exists (select 1 from public.games g
              where old.id in (g.home_team_id, g.away_team_id)
                and (g.competition_id is not null or g.friendly_club_id <> old.club_id)
                and private.game_has_record(g.id)) then
    raise exception 'errors.archiveRequired';
  end if;
  -- 還沒開打的比賽與自己俱樂部的友誼賽一起刪除
  delete from public.games where home_team_id = old.id or away_team_id = old.id;
  return old;
end $$;

-- ───────────── 7. 指派管理員 ─────────────
create or replace function public.set_org_member(p_kind text, p_org_id uuid, p_email text, p_role public.org_role) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if not ((p_kind = 'league' and private.is_league_owner(p_org_id))
          or (p_kind = 'club' and private.is_club_owner(p_org_id))) then
    raise exception 'not allowed';
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if uid is null then raise exception 'errors.userNotFound'; end if;
  if p_kind = 'league' then
    if exists (select 1 from public.leagues where id = p_org_id and owner_id = uid) then raise exception 'errors.alreadyOwner'; end if;
    insert into public.league_admins (league_id, user_id, role) values (p_org_id, uid, p_role)
    on conflict (league_id, user_id) do update set role = excluded.role;
  else
    if exists (select 1 from public.clubs where id = p_org_id and owner_id = uid) then raise exception 'errors.alreadyOwner'; end if;
    insert into public.club_admins (club_id, user_id, role) values (p_org_id, uid, p_role)
    on conflict (club_id, user_id) do update set role = excluded.role;
  end if;
  return uid;
end $$;
