-- 草野球（沒有聯盟、只打友誼賽的業餘球隊）需要的調整：
-- 1. 比賽自己的規則與「是否計入個人成績」（友誼賽用；聯賽比賽沿用聯賽規則）
-- 2. 外部對手：不在 App 上的對手，由俱樂部只填隊名建立
-- 3. 客串球員：只屬於某一場比賽的臨時球員，不需要帳號
-- 4. 一個帳號可以在不同俱樂部各有一個球員檔案
-- 5. 打序人數不再固定 9 人（全員打擊、8 人比賽）

-- ───────────── 1. 比賽規則與成績 ─────────────
-- rules 為空時用聯賽的規則；欄位：innings、reentry、flex_lineup、time_limit（分鐘）
alter table public.games add column rules jsonb;
alter table public.games add column counts_for_stats boolean not null default true;

-- ───────────── 2. 外部對手 ─────────────
alter table public.teams add column is_external boolean not null default false;

-- 外部對手不能報名聯賽
alter policy "entries club create" on public.competition_entries
  with check (
    status = 'pending'
    and private.is_club_admin(private.team_club(team_id))
    and not exists (select 1 from public.teams where id = team_id and (archived_at is not null or is_external))
    and exists (select 1 from public.league_clubs lc
                where lc.league_id = private.competition_league(competition_id)
                  and lc.club_id = private.team_club(team_id) and lc.status = 'active'));

-- ───────────── 3. 客串球員 ─────────────
alter table public.players add column guest_game_id uuid references public.games (id) on delete cascade;
alter table public.players add column guest_team_id uuid references public.teams (id) on delete cascade;
alter table public.players add column guest_number text;
alter table public.players add constraint players_guest_pair check ((guest_game_id is null) = (guest_team_id is null));
create index players_guest_game_idx on public.players (guest_game_id) where guest_game_id is not null;

-- 新增客串：能開始記分的人（聯盟或兩隊俱樂部的任何角色）都能加；比賽已經開始時直接放進替補
create function public.add_game_guest(p_game_id uuid, p_side public.team_side, p_name text, p_number text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  g public.games;
  team uuid;
  pid uuid;
begin
  if not private.is_active() then raise exception 'not allowed'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'missing name'; end if;
  select * into g from public.games where id = p_game_id;
  if not found then raise exception 'not found'; end if;
  if g.status not in ('scheduled', 'live') then raise exception 'not allowed'; end if;
  if not ((g.competition_id is not null and private.is_league_staff(private.competition_league(g.competition_id)))
          or private.is_club_staff(private.team_club(g.home_team_id))
          or private.is_club_staff(private.team_club(g.away_team_id))) then
    raise exception 'not allowed';
  end if;
  team := case when p_side = 'home' then g.home_team_id else g.away_team_id end;
  insert into public.players (club_id, first_name, last_name, guest_game_id, guest_team_id, guest_number)
  values (private.team_club(team), trim(p_name), '', p_game_id, team, nullif(trim(coalesce(p_number, '')), ''))
  returning id into pid;
  if exists (select 1 from public.game_lineups where game_id = p_game_id) then
    insert into public.game_lineups (game_id, side, player_id, is_starter) values (p_game_id, p_side, pid, false);
  end if;
  return pid;
end $$;
revoke execute on function public.add_game_guest(uuid, public.team_side, text, text) from public, anon;
grant execute on function public.add_game_guest(uuid, public.team_side, text, text) to authenticated;

-- ───────────── 4. 一個帳號、每個俱樂部一個球員檔案 ─────────────
alter table public.players drop constraint players_user_id_key;
alter table public.players add constraint players_user_club_key unique (user_id, club_id);

create or replace function public.claim_player(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  pid uuid;
  cid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select pp.player_id, p.club_id into pid, cid
    from public.player_private pp join public.players p on p.id = pp.player_id
   where pp.claim_code = p_code and p.user_id is null
   for update;
  if pid is null then raise exception 'invalid code'; end if;
  if exists (select 1 from public.players where user_id = auth.uid() and club_id = cid) then
    raise exception 'already linked';
  end if;
  update public.players set user_id = auth.uid() where id = pid;
  update public.player_private set claim_code = null where player_id = pid;
  return pid;
end $$;

create or replace function public.my_player_invites()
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
     and not exists (select 1 from public.players mine where mine.user_id = auth.uid() and mine.club_id = p.club_id);
$$;

create or replace function public.accept_player_invite(p_player_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  if exists (select 1 from public.players mine join public.players p on p.club_id = mine.club_id
              where mine.user_id = auth.uid() and p.id = p_player_id) then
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

-- ───────────── 5. 打序人數 ─────────────
alter table public.game_lineups drop constraint game_lineups_batting_order_check;
alter table public.game_lineups add constraint game_lineups_batting_order_check check (batting_order between 1 and 30);
