-- 球場改屬俱樂部；補齊各項刪除（只新增、修改，不移除任何東西）

-- 1. 球場：由俱樂部管理（舊的聯盟球場歸給該聯盟第一個已加入的俱樂部）
alter table public.venues add column if not exists club_id uuid references public.clubs (id) on delete cascade;
update public.venues v set club_id = (
  select lc.club_id from public.league_clubs lc where lc.league_id = v.league_id and lc.status = 'active' order by lc.club_id limit 1
) where club_id is null;
alter table public.venues alter column league_id drop not null;
alter table public.venues add constraint venues_owner check (club_id is not null or league_id is not null);
create index if not exists venues_club_idx on public.venues (club_id);

alter policy "venues read" on public.venues using (true);
alter policy "venues admin write" on public.venues
  using (case when club_id is not null then private.is_club_admin(club_id) else private.is_league_admin(league_id) end)
  with check (case when club_id is not null then private.is_club_admin(club_id) else private.is_league_admin(league_id) end);

-- 2. 刪除球隊時先刪掉該隊的比賽；刪除俱樂部時先刪掉其球員（避免外鍵擋住）
create or replace function private.before_team_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.games where home_team_id = old.id or away_team_id = old.id;
  return old;
end $$;
create trigger teams_cascade_games before delete on public.teams
  for each row execute function private.before_team_delete();

create or replace function private.before_club_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.teams where club_id = old.id;
  delete from public.players where club_id = old.id;
  return old;
end $$;
create trigger clubs_cascade_players before delete on public.clubs
  for each row execute function private.before_club_delete();

-- 3. 聯盟可刪除邀請、移除俱樂部；俱樂部可退出聯盟、刪除收到的邀請
create policy "invitations delete" on public.league_invitations for delete
  using (private.is_league_admin(league_id) or private.is_club_admin(club_id));
create policy "league_clubs delete" on public.league_clubs for delete
  using (private.is_league_admin(league_id) or private.is_club_admin(club_id));

-- 4. 球員可刪除自己送出、尚未核准的轉會申請
create policy "transfers player delete" on public.club_transfer_requests for delete
  using (private.is_own_player(player_id) and status <> 'approved');
