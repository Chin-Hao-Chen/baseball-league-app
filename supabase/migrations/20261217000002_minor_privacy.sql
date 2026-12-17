-- 未成年球員的隱私：姓名、照片等球員資料只有相關的人看得到。
-- 未成年：出生年在 18 年內，或有家長（已連結或已填家長 Email）。
-- 看得到的人：本人與家長、同俱樂部的工作人員與球員、球員俱樂部所在聯盟的工作人員、
-- 同聯盟其他俱樂部的工作人員、和球員的球隊交手過或排了比賽的俱樂部工作人員、平台管理員。
-- 其他人（包括沒登入的球迷）看不到這一列；比賽畫面只會顯示背號。

create or replace function private.is_minor(p_player_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.player_private pp
                  where pp.player_id = p_player_id
                    and (pp.birth_year > extract(year from now())::int - 18 or pp.guardian_email is not null))
      or exists (select 1 from public.player_guardians where player_id = p_player_id);
$$;

create or replace function private.can_see_minor(p_player_id uuid, p_club_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin()
      or private.is_own_player(p_player_id)
      or private.is_club_staff(p_club_id)
      or exists (select 1 from public.players p
                  where p.club_id = p_club_id and p.id in (select private.my_player_ids()))
      or exists (select 1 from public.league_clubs lc
                  where lc.club_id = p_club_id and lc.status = 'active'
                    and (private.is_league_staff(lc.league_id)
                         or exists (select 1 from public.league_clubs other
                                     where other.league_id = lc.league_id and other.status = 'active'
                                       and private.is_club_staff(other.club_id))))
      or exists (select 1 from public.games g
                   join public.teams mine on mine.id in (g.home_team_id, g.away_team_id) and mine.club_id = p_club_id
                   join public.teams opp on opp.id in (g.home_team_id, g.away_team_id) and opp.id <> mine.id
                  where private.is_club_staff(opp.club_id));
$$;

grant execute on function private.is_minor(uuid) to anon, authenticated;
grant execute on function private.can_see_minor(uuid, uuid) to anon, authenticated;

alter policy "players read" on public.players
  using (not private.is_minor(id) or private.can_see_minor(id, club_id));
