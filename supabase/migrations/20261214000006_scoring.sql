-- 第 4 步：逐球記分（移植自草野球）
-- 比賽事件存在 game_events（每個動作一筆，依 seq 重播），先發名單存在 game_lineups。
-- games.live_state 是記分員同步上來的精簡快照（局數、出局、壘包、逐局比分），列表與觀看頁直接讀它。

alter table public.games add column if not exists live_state jsonb;

-- 開始記分：聯盟管理員或兩隊俱樂部管理員可以開始；開始的人成為這場的記分員（同一時間只有一人）。
-- 聯盟管理員可以接手已鎖定的比賽。
create or replace function public.start_game(p_game_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.games;
  league_admin boolean;
begin
  select * into g from public.games where id = p_game_id for update;
  if not found then raise exception 'not found'; end if;
  league_admin := private.is_league_admin(private.competition_league(g.competition_id));
  if not (league_admin
          or private.is_club_admin(private.team_club(g.home_team_id))
          or private.is_club_admin(private.team_club(g.away_team_id))) then
    raise exception 'not allowed';
  end if;
  if g.status not in ('scheduled', 'live') then raise exception 'not allowed'; end if;
  if g.status = 'live' and g.scorer_user_id is not null and g.scorer_user_id <> auth.uid() and not league_admin then
    raise exception 'scorer locked';
  end if;
  update public.games set status = 'live', scorer_user_id = auth.uid() where id = p_game_id;
end $$;

-- 記分中同步比分與快照（只改這三個欄位）
create or replace function public.update_live(p_game_id uuid, p_away int, p_home int, p_state jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_score_game(p_game_id) then raise exception 'not allowed'; end if;
  update public.games set away_score = p_away, home_score = p_home, live_state = p_state where id = p_game_id;
end $$;

-- 完成比賽：寫入最終比分並結束（之後只有聯盟管理員能修改）
create or replace function public.finish_game(p_game_id uuid, p_away int, p_home int, p_state jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_score_game(p_game_id) then raise exception 'not allowed'; end if;
  update public.games
     set away_score = p_away, home_score = p_home, live_state = p_state, status = 'final'
   where id = p_game_id;
end $$;

revoke all on function public.start_game(uuid) from public, anon;
revoke all on function public.update_live(uuid, int, int, jsonb) from public, anon;
revoke all on function public.finish_game(uuid, int, int, jsonb) from public, anon;
grant execute on function public.start_game(uuid) to authenticated;
grant execute on function public.update_live(uuid, int, int, jsonb) to authenticated;
grant execute on function public.finish_game(uuid, int, int, jsonb) to authenticated;

-- 讓 realtime 刪除事件（上一步）時也帶出 game_id，觀看頁才知道要重新載入
alter table public.game_events replica identity full;
