import { createContext, useContext, useState, type ReactNode } from 'react';

import { useFollows } from '@/lib/follows';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

export type LeagueRow = { id: string; name: string };

type LeagueScope = {
  // 所有聯盟（讀取中為 null）
  leagues: LeagueRow[] | null;
  // 追蹤中的聯盟
  followingLeagues: LeagueRow[];
  // 頂部切換列要列出的聯盟：有追蹤時只列追蹤的，還沒追蹤時列全部
  shownLeagues: LeagueRow[];
  // 有兩個以上聯盟可看時才顯示切換列
  switchable: boolean;
  // 目前選的聯盟；不能切換時為 null（各分頁顯示全部）
  league: LeagueRow | null;
  pickLeague: (id: string) => void;
};

const LeagueScopeContext = createContext<LeagueScope | null>(null);

// Home、Games、Stats 共用的聯盟切換：在任一分頁切換聯盟，其他分頁跟著換
export function LeagueScopeProvider({ children }: { children: ReactNode }) {
  const follows = useFollows();
  const [picked, setPicked] = useState<string | null>(null);

  const { data: leagues } = useLoad(
    () => must<LeagueRow[]>(supabase.from('leagues').select('id, name').order('name')),
    [],
  );
  const followingLeagues = leagues?.filter((l) => follows.leagues.has(l.id)) ?? [];
  const shownLeagues = followingLeagues.length ? followingLeagues : (leagues ?? []);
  const switchable = shownLeagues.length > 1;
  const league = switchable ? (shownLeagues.find((l) => l.id === picked) ?? shownLeagues[0]) : null;

  return (
    <LeagueScopeContext.Provider value={{ leagues, followingLeagues, shownLeagues, switchable, league, pickLeague: setPicked }}>
      {children}
    </LeagueScopeContext.Provider>
  );
}

export function useLeagueScope(): LeagueScope {
  const scope = useContext(LeagueScopeContext);
  if (!scope) throw new Error('useLeagueScope must be used inside LeagueScopeProvider');
  return scope;
}
