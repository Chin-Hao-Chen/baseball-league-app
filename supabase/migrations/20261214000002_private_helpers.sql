-- 權限輔助函式移到不對外公開的 private schema，避免被當成 API 呼叫
create schema if not exists private;
grant usage on schema private to anon, authenticated;

alter function public.is_league_admin(uuid)    set schema private;
alter function public.is_club_admin(uuid)      set schema private;
alter function public.is_league_public(uuid)   set schema private;
alter function public.competition_league(uuid) set schema private;
alter function public.team_club(uuid)          set schema private;
alter function public.is_own_player(uuid)      set schema private;
alter function public.player_club(uuid)        set schema private;
alter function public.can_score_game(uuid)     set schema private;

create or replace function private.is_league_admin(p_league_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.leagues l where l.id = p_league_id and l.owner_id = auth.uid())
      or exists (select 1 from public.league_admins a where a.league_id = p_league_id and a.user_id = auth.uid());
$$;

create or replace function private.is_club_admin(p_club_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.clubs c where c.id = p_club_id and c.owner_id = auth.uid())
      or exists (select 1 from public.club_admins a where a.club_id = p_club_id and a.user_id = auth.uid());
$$;

create or replace function private.can_score_game(p_game_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.games g
    where g.id = p_game_id and g.status = 'live'
      and (g.scorer_user_id = auth.uid()
           or (g.scorer_user_id is null and private.is_club_admin(private.team_club(g.home_team_id))))
  );
$$;

create or replace function public.respond_invitation(p_invitation_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare inv public.league_invitations;
begin
  select * into inv from public.league_invitations where id = p_invitation_id for update;
  if inv.id is null or inv.status <> 'pending' then raise exception 'invitation not pending'; end if;
  if not private.is_club_admin(inv.club_id) then raise exception 'not allowed'; end if;

  update public.league_invitations
     set status = case when p_accept then 'accepted'::public.invitation_status else 'declined' end,
         responded_at = now()
   where id = p_invitation_id;

  if p_accept then
    insert into public.league_clubs (league_id, club_id) values (inv.league_id, inv.club_id)
    on conflict (league_id, club_id) do update set status = 'active', joined_at = now();
  end if;
end $$;

create or replace function public.decide_transfer(p_request_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare req public.club_transfer_requests;
begin
  select * into req from public.club_transfer_requests where id = p_request_id for update;
  if req.id is null or req.status <> 'pending' then raise exception 'request not pending'; end if;
  if not private.is_club_admin(req.to_club_id) then raise exception 'not allowed'; end if;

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

-- 觸發器函式不需要被直接呼叫
revoke execute on function public.handle_new_user() from public, anon, authenticated;
