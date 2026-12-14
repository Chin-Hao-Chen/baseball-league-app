-- 棒球聯盟平台：核心資料表、權限（RLS）與資料庫函式
-- 對應規格文件「棒球聯盟平台：資料模型與權限規格」

create extension if not exists pgcrypto with schema extensions;

-- ───────────── 列舉型別 ─────────────
create type public.competition_status as enum ('draft', 'registration', 'active', 'finished');
create type public.invitation_status  as enum ('pending', 'accepted', 'declined', 'revoked');
create type public.membership_status  as enum ('active', 'removed');
create type public.entry_status       as enum ('pending', 'approved', 'rejected');
create type public.roster_role        as enum ('player', 'coach', 'manager');
create type public.game_status        as enum ('scheduled', 'live', 'final', 'postponed', 'cancelled');
create type public.attendance_status  as enum ('yes', 'no', 'maybe');
create type public.transfer_status    as enum ('pending', 'approved', 'rejected', 'cancelled');
create type public.bat_throw_hand     as enum ('L', 'R', 'S');
create type public.half_inning        as enum ('top', 'bottom');
create type public.team_side          as enum ('home', 'away');

-- ───────────── 使用者 ─────────────
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  avatar_url   text,
  locale       text not null default 'zh-TW',
  created_at   timestamptz not null default now()
);

-- 新使用者註冊時自動建立 profile
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── 聯盟與聯賽 ─────────────
create table public.leagues (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null unique references public.profiles (id) on delete restrict, -- 一人一個聯盟
  name       text not null,
  country    text,
  logo_url   text,
  is_public  boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.league_admins (  -- 協同管理員
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  primary key (league_id, user_id)
);

create table public.competitions (
  id         uuid primary key default gen_random_uuid(),
  league_id  uuid not null references public.leagues (id) on delete cascade,
  name       text not null,
  level      text,            -- 例：甲級、乙級
  season     text not null,   -- 例：2027
  format     text,            -- 例：雙循環
  status     public.competition_status not null default 'draft',
  rules      jsonb not null default '{"innings": 9, "designated_hitter": true}',
  created_at timestamptz not null default now()
);
create index on public.competitions (league_id);

create table public.venues (
  id        uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  name      text not null,
  address   text
);

-- ───────────── 俱樂部、球隊、球員 ─────────────
create table public.clubs (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null unique references public.profiles (id) on delete restrict, -- 一人一個俱樂部
  name       text not null,
  city       text,
  logo_url   text,
  created_at timestamptz not null default now()
);

create table public.club_admins (  -- 協同管理員
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (club_id, user_id)
);

create table public.league_invitations (
  id         uuid primary key default gen_random_uuid(),
  league_id  uuid not null references public.leagues (id) on delete cascade,
  club_id    uuid not null references public.clubs (id) on delete cascade,
  status     public.invitation_status not null default 'pending',
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index league_invitations_one_pending
  on public.league_invitations (league_id, club_id) where status = 'pending';

create table public.league_clubs (
  league_id uuid not null references public.leagues (id) on delete cascade,
  club_id   uuid not null references public.clubs (id) on delete cascade,
  status    public.membership_status not null default 'active',
  joined_at timestamptz not null default now(),
  primary key (league_id, club_id)
);

create table public.teams (
  id         uuid primary key default gen_random_uuid(),
  club_id    uuid not null references public.clubs (id) on delete cascade,
  name       text not null,
  short_name text,
  color      text,
  created_at timestamptz not null default now()
);
create index on public.teams (club_id);

-- 球員必須隸屬俱樂部，但可以不在任何球隊
create table public.players (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references public.clubs (id) on delete restrict,
  user_id     uuid unique references public.profiles (id) on delete set null, -- 認領後綁定
  first_name  text not null,
  last_name   text not null,
  bats        public.bat_throw_hand,
  throws      public.bat_throw_hand,
  positions   text[] not null default '{}',
  created_at  timestamptz not null default now()
);
create index on public.players (club_id);

-- 個資另存，只有本人與俱樂部管理員可讀
create table public.player_private (
  player_id  uuid primary key references public.players (id) on delete cascade,
  claim_code text unique default encode(extensions.gen_random_bytes(6), 'hex'), -- 認領碼，認領後清空
  birth_year int,
  phone      text,
  email      text
);

create table public.team_rosters (
  team_id       uuid not null references public.teams (id) on delete cascade,
  player_id     uuid not null references public.players (id) on delete cascade,
  jersey_number text,
  role          public.roster_role not null default 'player',
  primary key (team_id, player_id)
);

create table public.club_transfer_requests (
  id           uuid primary key default gen_random_uuid(),
  player_id    uuid not null references public.players (id) on delete cascade,
  from_club_id uuid not null references public.clubs (id) on delete cascade,
  to_club_id   uuid not null references public.clubs (id) on delete cascade,
  status       public.transfer_status not null default 'pending',
  created_at   timestamptz not null default now(),
  decided_at   timestamptz,
  check (from_club_id <> to_club_id)
);
create unique index transfer_one_pending
  on public.club_transfer_requests (player_id) where status = 'pending';

create table public.competition_entries (
  competition_id uuid not null references public.competitions (id) on delete cascade,
  team_id        uuid not null references public.teams (id) on delete cascade,
  status         public.entry_status not null default 'pending',
  created_at     timestamptz not null default now(),
  primary key (competition_id, team_id)
);

-- ───────────── 比賽 ─────────────
create table public.games (
  id             uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  home_team_id   uuid not null references public.teams (id),
  away_team_id   uuid not null references public.teams (id),
  venue_id       uuid references public.venues (id) on delete set null,
  scheduled_at   timestamptz not null,
  status         public.game_status not null default 'scheduled',
  home_score     int not null default 0,
  away_score     int not null default 0,
  scorer_user_id uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  check (home_team_id <> away_team_id)
);
create index on public.games (competition_id, scheduled_at);

create table public.game_attendance (
  game_id    uuid not null references public.games (id) on delete cascade,
  player_id  uuid not null references public.players (id) on delete cascade,
  status     public.attendance_status not null,
  note       text,
  updated_at timestamptz not null default now(),
  primary key (game_id, player_id)
);

create table public.game_lineups (
  id            uuid primary key default gen_random_uuid(),
  game_id       uuid not null references public.games (id) on delete cascade,
  side          public.team_side not null,
  player_id     uuid not null references public.players (id),
  batting_order int check (batting_order between 1 and 9),
  position      text,
  is_starter    boolean not null default true,
  entered_at_seq int  -- 替補上場時對應的事件序號
);
create index on public.game_lineups (game_id);

create table public.game_events (
  id         bigint generated always as identity primary key,
  game_id    uuid not null references public.games (id) on delete cascade,
  seq        int not null,
  inning     int not null check (inning >= 1),
  half       public.half_inning not null,
  type       text not null,   -- pitch / pa_result / baserunning / fielding / substitution
  payload    jsonb not null default '{}',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (game_id, seq)
);

-- ───────────── 權限輔助函式 ─────────────
create function public.is_league_admin(p_league_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.leagues l where l.id = p_league_id and l.owner_id = auth.uid())
      or exists (select 1 from public.league_admins a where a.league_id = p_league_id and a.user_id = auth.uid());
$$;

create function public.is_club_admin(p_club_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.clubs c where c.id = p_club_id and c.owner_id = auth.uid())
      or exists (select 1 from public.club_admins a where a.club_id = p_club_id and a.user_id = auth.uid());
$$;

create function public.is_league_public(p_league_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_public from public.leagues where id = p_league_id), false);
$$;

create function public.competition_league(p_competition_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select league_id from public.competitions where id = p_competition_id;
$$;

create function public.team_club(p_team_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select club_id from public.teams where id = p_team_id;
$$;

create function public.is_own_player(p_player_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.players where id = p_player_id and user_id = auth.uid());
$$;

create function public.player_club(p_player_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select club_id from public.players where id = p_player_id;
$$;

-- 比賽記錄員：指定的記錄員；未指定時由主隊俱樂部管理員記錄
create function public.can_score_game(p_game_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.games g
    where g.id = p_game_id and g.status = 'live'
      and (g.scorer_user_id = auth.uid()
           or (g.scorer_user_id is null and public.is_club_admin(public.team_club(g.home_team_id))))
  );
$$;

-- ───────────── RLS ─────────────
alter table public.profiles               enable row level security;
alter table public.leagues                enable row level security;
alter table public.league_admins          enable row level security;
alter table public.competitions           enable row level security;
alter table public.venues                 enable row level security;
alter table public.clubs                  enable row level security;
alter table public.club_admins            enable row level security;
alter table public.league_invitations     enable row level security;
alter table public.league_clubs           enable row level security;
alter table public.teams                  enable row level security;
alter table public.players                enable row level security;
alter table public.player_private         enable row level security;
alter table public.team_rosters           enable row level security;
alter table public.club_transfer_requests enable row level security;
alter table public.competition_entries    enable row level security;
alter table public.games                  enable row level security;
alter table public.game_attendance        enable row level security;
alter table public.game_lineups           enable row level security;
alter table public.game_events            enable row level security;

-- profiles
create policy "profiles readable" on public.profiles for select using (true);
create policy "profiles self update" on public.profiles for update using (id = auth.uid());

-- leagues
create policy "leagues read" on public.leagues for select
  using (is_public or public.is_league_admin(id));
create policy "leagues create own" on public.leagues for insert to authenticated
  with check (owner_id = auth.uid());
create policy "leagues admin update" on public.leagues for update using (public.is_league_admin(id));
create policy "leagues owner delete" on public.leagues for delete using (owner_id = auth.uid());

-- league_admins（只有擁有者能加減協同管理員）
create policy "league_admins read" on public.league_admins for select using (public.is_league_admin(league_id));
create policy "league_admins owner manage" on public.league_admins for all
  using (exists (select 1 from public.leagues l where l.id = league_id and l.owner_id = auth.uid()))
  with check (exists (select 1 from public.leagues l where l.id = league_id and l.owner_id = auth.uid()));

-- competitions / venues
create policy "competitions read" on public.competitions for select
  using (public.is_league_public(league_id) or public.is_league_admin(league_id));
create policy "competitions admin write" on public.competitions for all
  using (public.is_league_admin(league_id)) with check (public.is_league_admin(league_id));
create policy "venues read" on public.venues for select
  using (public.is_league_public(league_id) or public.is_league_admin(league_id));
create policy "venues admin write" on public.venues for all
  using (public.is_league_admin(league_id)) with check (public.is_league_admin(league_id));

-- clubs
create policy "clubs read" on public.clubs for select using (true);
create policy "clubs create own" on public.clubs for insert to authenticated
  with check (owner_id = auth.uid());
create policy "clubs admin update" on public.clubs for update using (public.is_club_admin(id));
create policy "clubs owner delete" on public.clubs for delete using (owner_id = auth.uid());

create policy "club_admins read" on public.club_admins for select using (public.is_club_admin(club_id));
create policy "club_admins owner manage" on public.club_admins for all
  using (exists (select 1 from public.clubs c where c.id = club_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.clubs c where c.id = club_id and c.owner_id = auth.uid()));

-- league_invitations：聯盟發出／撤回；俱樂部透過 respond_invitation() 回覆
create policy "invitations read" on public.league_invitations for select
  using (public.is_league_admin(league_id) or public.is_club_admin(club_id));
create policy "invitations league create" on public.league_invitations for insert
  with check (public.is_league_admin(league_id) and status = 'pending' and invited_by = auth.uid());
create policy "invitations league revoke" on public.league_invitations for update
  using (public.is_league_admin(league_id) and status = 'pending')
  with check (status = 'revoked');

-- league_clubs：不開放直接新增；聯盟可移除俱樂部
create policy "league_clubs read" on public.league_clubs for select
  using (public.is_league_public(league_id) or public.is_league_admin(league_id) or public.is_club_admin(club_id));
create policy "league_clubs league update" on public.league_clubs for update
  using (public.is_league_admin(league_id));

-- teams
create policy "teams read" on public.teams for select using (true);
create policy "teams club write" on public.teams for all
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));

-- players（公開資料：姓名、位置；個資在 player_private）
create policy "players read" on public.players for select using (true);
create policy "players club write" on public.players for insert
  with check (public.is_club_admin(club_id));
create policy "players club update" on public.players for update
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));
create policy "players club delete" on public.players for delete using (public.is_club_admin(club_id));

create policy "player_private read" on public.player_private for select
  using (public.is_own_player(player_id) or public.is_club_admin(public.player_club(player_id)));
create policy "player_private write" on public.player_private for all
  using (public.is_own_player(player_id) or public.is_club_admin(public.player_club(player_id)))
  with check (public.is_own_player(player_id) or public.is_club_admin(public.player_club(player_id)));

-- team_rosters：球員必須屬於該球隊的俱樂部
create policy "rosters read" on public.team_rosters for select using (true);
create policy "rosters club write" on public.team_rosters for all
  using (public.is_club_admin(public.team_club(team_id)))
  with check (public.is_club_admin(public.team_club(team_id))
              and public.player_club(player_id) = public.team_club(team_id));

-- club_transfer_requests
create policy "transfers read" on public.club_transfer_requests for select
  using (public.is_own_player(player_id) or public.is_club_admin(from_club_id) or public.is_club_admin(to_club_id));
create policy "transfers player create" on public.club_transfer_requests for insert
  with check (public.is_own_player(player_id) and status = 'pending'
              and from_club_id = public.player_club(player_id));
create policy "transfers player cancel" on public.club_transfer_requests for update
  using (public.is_own_player(player_id) and status = 'pending')
  with check (status = 'cancelled');

-- competition_entries：球隊所屬俱樂部必須已加入該聯盟
create policy "entries read" on public.competition_entries for select
  using (public.is_league_public(public.competition_league(competition_id))
         or public.is_league_admin(public.competition_league(competition_id))
         or public.is_club_admin(public.team_club(team_id)));
create policy "entries club create" on public.competition_entries for insert
  with check (
    status = 'pending'
    and public.is_club_admin(public.team_club(team_id))
    and exists (select 1 from public.league_clubs lc
                where lc.league_id = public.competition_league(competition_id)
                  and lc.club_id = public.team_club(team_id) and lc.status = 'active'));
create policy "entries league decide" on public.competition_entries for update
  using (public.is_league_admin(public.competition_league(competition_id)));
create policy "entries delete" on public.competition_entries for delete
  using (public.is_league_admin(public.competition_league(competition_id))
         or (status = 'pending' and public.is_club_admin(public.team_club(team_id))));

-- games
create policy "games read" on public.games for select
  using (public.is_league_public(public.competition_league(competition_id))
         or public.is_league_admin(public.competition_league(competition_id))
         or public.is_club_admin(public.team_club(home_team_id))
         or public.is_club_admin(public.team_club(away_team_id)));
create policy "games league write" on public.games for all
  using (public.is_league_admin(public.competition_league(competition_id)))
  with check (public.is_league_admin(public.competition_league(competition_id)));
create policy "games scorer update" on public.games for update
  using (public.can_score_game(id));

-- game_attendance：本人或俱樂部管理員；同隊成員可看
create policy "attendance read" on public.game_attendance for select
  using (public.is_own_player(player_id)
         or public.is_club_admin(public.player_club(player_id))
         or exists (select 1 from public.team_rosters r1
                    join public.team_rosters r2 on r1.team_id = r2.team_id
                    join public.players me on me.id = r2.player_id and me.user_id = auth.uid()
                    where r1.player_id = game_attendance.player_id));
create policy "attendance write" on public.game_attendance for all
  using (public.is_own_player(player_id) or public.is_club_admin(public.player_club(player_id)))
  with check (public.is_own_player(player_id) or public.is_club_admin(public.player_club(player_id)));

-- game_lineups / game_events
create policy "lineups read" on public.game_lineups for select
  using (exists (select 1 from public.games g where g.id = game_id));
create policy "lineups write" on public.game_lineups for all
  using (public.can_score_game(game_id)
         or exists (select 1 from public.games g where g.id = game_id
                    and public.is_club_admin(public.team_club(case when side = 'home' then g.home_team_id else g.away_team_id end))))
  with check (public.can_score_game(game_id)
         or exists (select 1 from public.games g where g.id = game_id
                    and public.is_club_admin(public.team_club(case when side = 'home' then g.home_team_id else g.away_team_id end))));

create policy "events read" on public.game_events for select
  using (exists (select 1 from public.games g where g.id = game_id));
create policy "events scorer insert" on public.game_events for insert
  with check (public.can_score_game(game_id) and created_by = auth.uid());
create policy "events scorer undo" on public.game_events for delete
  using (public.can_score_game(game_id));
create policy "events league fix" on public.game_events for all
  using (exists (select 1 from public.games g where g.id = game_id
                 and public.is_league_admin(public.competition_league(g.competition_id))))
  with check (exists (select 1 from public.games g where g.id = game_id
                 and public.is_league_admin(public.competition_league(g.competition_id))));

-- ───────────── 流程函式 ─────────────

-- 俱樂部回覆聯盟邀請
create function public.respond_invitation(p_invitation_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare inv public.league_invitations;
begin
  select * into inv from public.league_invitations where id = p_invitation_id for update;
  if inv.id is null or inv.status <> 'pending' then raise exception 'invitation not pending'; end if;
  if not public.is_club_admin(inv.club_id) then raise exception 'not allowed'; end if;

  update public.league_invitations
     set status = case when p_accept then 'accepted'::public.invitation_status else 'declined' end,
         responded_at = now()
   where id = p_invitation_id;

  if p_accept then
    insert into public.league_clubs (league_id, club_id) values (inv.league_id, inv.club_id)
    on conflict (league_id, club_id) do update set status = 'active', joined_at = now();
  end if;
end $$;

-- 球員用認領碼綁定自己的帳號
create function public.claim_player(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.players where user_id = auth.uid()) then
    raise exception 'account already linked to a player';
  end if;
  select pp.player_id into pid
    from public.player_private pp join public.players p on p.id = pp.player_id
   where pp.claim_code = p_code and p.user_id is null
   for update;
  if pid is null then raise exception 'invalid code'; end if;
  update public.players set user_id = auth.uid() where id = pid;
  update public.player_private set claim_code = null where player_id = pid;
  return pid;
end $$;

-- 新俱樂部核准或拒絕轉會
create function public.decide_transfer(p_request_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare req public.club_transfer_requests;
begin
  select * into req from public.club_transfer_requests where id = p_request_id for update;
  if req.id is null or req.status <> 'pending' then raise exception 'request not pending'; end if;
  if not public.is_club_admin(req.to_club_id) then raise exception 'not allowed'; end if;

  update public.club_transfer_requests
     set status = case when p_approve then 'approved'::public.transfer_status else 'rejected' end,
         decided_at = now()
   where id = p_request_id;

  if p_approve then
    delete from public.team_rosters r
     using public.teams t
     where r.team_id = t.id and t.club_id = req.from_club_id and r.player_id = req.player_id;
    update public.players set club_id = req.to_club_id where id = req.player_id;
  end if;
end $$;

revoke execute on function public.respond_invitation(uuid, boolean) from public, anon;
revoke execute on function public.claim_player(text) from public, anon;
revoke execute on function public.decide_transfer(uuid, boolean) from public, anon;
grant execute on function public.respond_invitation(uuid, boolean) to authenticated;
grant execute on function public.claim_player(text) to authenticated;
grant execute on function public.decide_transfer(uuid, boolean) to authenticated;

-- 即時比分：球迷端訂閱
alter publication supabase_realtime add table public.games, public.game_events;
