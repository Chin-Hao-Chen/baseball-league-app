import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

type Kind = 'league' | 'team' | 'player';

type FollowsState = {
  leagues: Set<string>;
  teams: Set<string>;
  players: Set<string>;
  isFollowing: (kind: Kind, id: string) => boolean;
  toggle: (kind: Kind, id: string) => Promise<void>;
};

const FollowsContext = createContext<FollowsState>({
  leagues: new Set(),
  teams: new Set(),
  players: new Set(),
  isFollowing: () => false,
  toggle: async () => {},
});

// 球迷追蹤的聯盟、球隊與球員；Home 與 Game 分頁用來挑出「我關心的比賽」
export function FollowsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [leagues, setLeagues] = useState<Set<string>>(new Set());
  const [teams, setTeams] = useState<Set<string>>(new Set());
  const [players, setPlayers] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!userId) {
      setLeagues(new Set());
      setTeams(new Set());
      setPlayers(new Set());
      return;
    }
    supabase
      .from('player_follows')
      .select('player_id')
      .then(({ data }) => setPlayers(new Set((data ?? []).map((f) => f.player_id as string))));
    supabase
      .from('follows')
      .select('league_id, team_id')
      .then(({ data }) => {
        setLeagues(new Set((data ?? []).flatMap((f) => (f.league_id ? [f.league_id as string] : []))));
        setTeams(new Set((data ?? []).flatMap((f) => (f.team_id ? [f.team_id as string] : []))));
      });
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
        await supabase.from('follows').insert(kind === 'league' ? { league_id: id } : { team_id: id });
      }
    },
    [userId, leagues, teams, players],
  );

  const isFollowing = useCallback((kind: Kind, id: string) => (kind === 'league' ? leagues : kind === 'team' ? teams : players).has(id), [leagues, teams, players]);

  return <FollowsContext.Provider value={{ leagues, teams, players, isFollowing, toggle }}>{children}</FollowsContext.Provider>;
}

export function useFollows() {
  return useContext(FollowsContext);
}
