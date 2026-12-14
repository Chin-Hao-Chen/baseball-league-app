-- 推播通知：比賽開始、得分、比賽結束時，通知追蹤這兩隊或這個聯盟的人，以及兩隊的球員與家長。
-- 透過 pg_net 直接呼叫 Expo 推播服務（不需要另外的伺服器）。

create extension if not exists pg_net with schema extensions;

create table public.push_tokens (
  token      text primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
create policy "push tokens own read" on public.push_tokens for select using (user_id = auth.uid());
create policy "push tokens own delete" on public.push_tokens for delete using (user_id = auth.uid());

-- 同一支手機換帳號登入時，把裝置改綁到目前的帳號
create or replace function public.register_push_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_token is null or p_token !~ '^Expo(nent)?PushToken\[' then raise exception 'not allowed'; end if;
  insert into public.push_tokens (token, user_id) values (p_token, auth.uid())
  on conflict (token) do update set user_id = auth.uid(), updated_at = now();
end $$;
revoke all on function public.register_push_token(text) from public, anon;
grant execute on function public.register_push_token(text) to authenticated;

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
   where r.team_id in (g.home_team_id, g.away_team_id);
$$;

create or replace function private.notify_game() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  away text;
  home text;
  title text;
  body text;
  msgs jsonb;
begin
  if new.status = 'live' and old.status is distinct from 'live' then body := '🔴 LIVE';
  elsif new.status = 'final' and old.status is distinct from 'final' then body := 'FINAL';
  elsif new.status = 'live' and (new.home_score <> old.home_score or new.away_score <> old.away_score) then body := '⚾';
  else return new;
  end if;
  select name into away from public.teams where id = new.away_team_id;
  select name into home from public.teams where id = new.home_team_id;
  title := format('%s %s – %s %s', away, new.away_score, new.home_score, home);
  for msgs in
    select jsonb_agg(jsonb_build_object('to', t.token, 'title', title, 'body', body, 'sound', 'default', 'data', jsonb_build_object('url', '/game/' || new.id)))
      from (select pt.token, (row_number() over () - 1) / 100 as chunk
              from public.push_tokens pt
             where pt.user_id in (select private.game_audience(new))
               and pt.user_id is distinct from new.scorer_user_id) t
     group by t.chunk
  loop
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := msgs, headers := '{"Content-Type": "application/json"}'::jsonb);
  end loop;
  return new;
end $$;

create trigger games_notify after update on public.games
  for each row execute function private.notify_game();
