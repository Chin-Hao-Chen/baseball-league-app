-- 1. 球迷追蹤：可以追蹤球隊或聯盟，Home 與 Game 分頁會優先顯示這些比賽
-- 2. 不公開的聯盟：除了聯盟管理員，加入此聯盟的俱樂部的管理者、球員與家長也看得到

create table public.follows (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  league_id  uuid references public.leagues (id) on delete cascade,
  team_id    uuid references public.teams (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(league_id, team_id) = 1)
);
create unique index follows_league_uniq on public.follows (user_id, league_id) where league_id is not null;
create unique index follows_team_uniq on public.follows (user_id, team_id) where team_id is not null;
alter table public.follows enable row level security;
create policy "follows own" on public.follows for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create function private.can_view_league(p_league_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_league_public(p_league_id)
      or private.is_league_admin(p_league_id)
      or exists (
        select 1 from public.league_clubs lc
         where lc.league_id = p_league_id and lc.status = 'active'
           and (private.is_club_admin(lc.club_id)
                or exists (select 1 from public.players p
                            where p.club_id = lc.club_id
                              and p.id in (select private.my_player_ids())))
      );
$$;
grant execute on function private.can_view_league(uuid) to anon, authenticated;

alter policy "leagues read" on public.leagues
  using (private.can_view_league(id));
alter policy "competitions read" on public.competitions
  using (private.can_view_league(league_id));
alter policy "venues read" on public.venues
  using (private.can_view_league(league_id));
alter policy "league_clubs read" on public.league_clubs
  using (private.can_view_league(league_id) or private.is_club_admin(club_id));
alter policy "entries read" on public.competition_entries
  using (private.can_view_league(private.competition_league(competition_id))
         or private.is_club_admin(private.team_club(team_id)));
alter policy "games read" on public.games
  using (private.can_view_league(private.competition_league(competition_id))
         or private.is_club_admin(private.team_club(home_team_id))
         or private.is_club_admin(private.team_club(away_team_id)));
