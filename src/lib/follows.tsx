import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

type Kind = 'league' | 'team' | 'player';

const EMPTY: Set<string> = new Set();

type FollowsState = {
  leagues: Set<string>;
  teams: Set<string>;
  players: Set<string>;
  isFollowing: (kind: Kind, id: string) => boolean;
  toggle: (kind: Kind, id: string) => Promise<void>;
  setTeams: (ids: string[], on: boolean) => Promise<void>;
};

const FollowsContext = createContext<FollowsState>({
  leagues: new Set(),
  teams: new Set(),
  players: new Set(),
  isFollowing: () => false,
  toggle: async () => {},
  setTeams: async () => {},
});

// 球迷追蹤的聯盟、球隊與球員（聯盟、球隊、球員頁上的 ☆；追蹤俱樂部＝追蹤它所有的球隊）
export function FollowsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  // 記下資料屬於哪個帳號；登出或換帳號時，舊帳號的追蹤不會被顯示
  const [owner, setOwner] = useState<string | undefined>(undefined);
  const [rawLeagues, setLeagues] = useState<Set<string>>(EMPTY);
  const [rawTeams, setTeams] = useState<Set<string>>(EMPTY);
  const [rawPlayers, setPlayers] = useState<Set<string>>(EMPTY);
  const mine = userId !== undefined && owner === userId;
  const leagues = mine ? rawLeagues : EMPTY;
  const teams = mine ? rawTeams : EMPTY;
  const players = mine ? rawPlayers : EMPTY;

  useEffect(() => {
    if (!userId) return;
    let live = true;
    Promise.all([supabase.from('player_follows').select('player_id'), supabase.from('follows').select('league_id, team_id')]).then(
      ([p, f]) => {
        if (!live) return;
        setPlayers(new Set((p.data ?? []).map((x) => x.player_id as string)));
        setLeagues(new Set((f.data ?? []).flatMap((x) => (x.league_id ? [x.league_id as string] : []))));
        setTeams(new Set((f.data ?? []).flatMap((x) => (x.team_id ? [x.team_id as string] : []))));
        setOwner(userId);
      },
    );
    return () => {
      live = false;
    };
  }, [userId]);

  const toggle = useCallback(
    async (kind: Kind, id: string) => {
      if (!userId) {
        router.push('/sign-in');
        return;
      }
      if (kind === 'player') {
        const next = new Set(players);
        if (players.has(id)) {
          next.delete(id);
          setPlayers(next);
          await supabase.from('player_follows').delete().eq('player_id', id);
        } else {
          next.add(id);
          setPlayers(next);
          await supabase.from('player_follows').insert({ player_id: id });
        }
        return;
      }
      const column = kind === 'league' ? 'league_id' : 'team_id';
      const set = kind === 'league' ? leagues : teams;
      const update = kind === 'league' ? setLeagues : setTeams;
      const next = new Set(set);
      if (set.has(id)) {
        next.delete(id);
        update(next);
        await supabase.from('follows').delete().eq(column, id);
      } else {
        next.add(id);
        update(next);
        const { error } = await supabase.from('follows').insert(kind === 'league' ? { league_id: id } : { team_id: id });
        if (error) update(set);
      }
    },
    [userId, leagues, teams, players],
  );

  // 一次追蹤／取消追蹤多支球隊（俱樂部頁的「追蹤俱樂部」＝追蹤它所有的球隊）
  const setTeamsFollowed = useCallback(
    async (ids: string[], on: boolean) => {
      if (!userId) {
        router.push('/sign-in');
        return;
      }
      const change = ids.filter((id) => teams.has(id) !== on);
      if (!change.length) return;
      const next = new Set(teams);
      change.forEach((id) => (on ? next.add(id) : next.delete(id)));
      setTeams(next);
      const { error } = on
        ? await supabase.from('follows').insert(change.map((id) => ({ team_id: id })))
        : await supabase.from('follows').delete().in('team_id', change);
      if (error) setTeams(teams);
    },
    [userId, teams],
  );

  const isFollowing = useCallback((kind: Kind, id: string) => (kind === 'league' ? leagues : kind === 'team' ? teams : players).has(id), [leagues, teams, players]);

  return <FollowsContext.Provider value={{ leagues, teams, players, isFollowing, toggle, setTeams: setTeamsFollowed }}>{children}</FollowsContext.Provider>;
}

export function useFollows() {
  return useContext(FollowsContext);
}
