-- 階段 D：友誼賽、隊徽與球員照片、追蹤球員

-- ── 友誼賽：不屬於任何聯賽，由俱樂部建立；不計入排名與個人數據 ──
alter table public.games alter column competition_id drop not null;
alter table public.games add column if not exists friendly_club_id uuid references public.clubs (id) on delete cascade;
alter table public.games add constraint games_friendly_owner
  check ((competition_id is null) = (friendly_club_id is not null));
create index if not exists games_friendly_club_idx on public.games (friendly_club_id);

create policy "friendly read" on public.games for select using (competition_id is null);
create policy "friendly club write" on public.games for all
  using (competition_id is null and private.is_club_admin(friendly_club_id))
  with check (competition_id is null and private.is_club_admin(friendly_club_id)
              and friendly_club_id in (private.team_club(home_team_id), private.team_club(away_team_id)));

-- 友誼賽的開始記分：建立的俱樂部或兩隊俱樂部（start_game 已涵蓋兩隊俱樂部）

-- ── 追蹤球員 ──
create table public.player_follows (
  user_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, player_id)
);
alter table public.player_follows enable row level security;
create policy "player follows own" on public.player_follows for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function private.game_audience(g public.games) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select f.user_id from public.follows f
   where f.team_id in (g.home_team_id, g.away_team_id)
      or f.league_id = private.competition_league(g.competition_id)
  union
  select p.user_id from public.team_rosters r join public.players p on p.id = r.player_id
   where r.team_id in (g.home_team_id, g.away_team_id) and p.user_id is not null
  union
  select pg.user_id from public.team_rosters r join public.player_guardians pg on pg.player_id = r.player_id
   where r.team_id in (g.home_team_id, g.away_team_id)
  union
  select pf.user_id from public.team_rosters r join public.player_follows pf on pf.player_id = r.player_id
   where r.team_id in (g.home_team_id, g.away_team_id);
$$;

-- ── 隊徽與球員照片（公開讀取；只有該俱樂部管理員能上傳） ──
alter table public.teams add column if not exists logo_url text;
alter table public.players add column if not exists photo_url text;

insert into storage.buckets (id, name, public) values ('media', 'media', true) on conflict (id) do nothing;

-- 路徑格式：teams/<team id>.<副檔名>、players/<player id>.<副檔名>
create or replace function private.media_can_write(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  kind text := split_part(p_name, '/', 1);
  rid uuid;
begin
  begin
    rid := split_part(split_part(p_name, '/', 2), '.', 1)::uuid;
  exception when others then
    return false;
  end;
  if kind = 'teams' then return private.is_club_admin(private.team_club(rid)); end if;
  if kind = 'players' then return private.is_club_admin(private.player_club(rid)); end if;
  return false;
end $$;

create policy "media read" on storage.objects for select using (bucket_id = 'media');
create policy "media club insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and private.media_can_write(name));
create policy "media club update" on storage.objects for update to authenticated
  using (bucket_id = 'media' and private.media_can_write(name))
  with check (bucket_id = 'media' and private.media_can_write(name));
create policy "media club delete" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and private.media_can_write(name));
