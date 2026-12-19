import { createContext, useContext, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

export type LeagueRow = { id: string; name: string };

type LeagueScope = {
  // 所有聯盟（讀取中為 null）
  leagues: LeagueRow[] | null;
  // 頂部切換列要列出的聯盟：全部聯盟（公開資訊，每個人看到的都一樣）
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
  const [picked, setPicked] = useState<string | null>(null);

  const { data: leagues } = useLoad(
    () => must<LeagueRow[]>(supabase.from('leagues').select('id, name').order('name')),
    [],
  );
  const shownLeagues = leagues ?? [];
  const switchable = shownLeagues.length > 1;
  const league = switchable ? (shownLeagues.find((l) => l.id === picked) ?? shownLeagues[0]) : null;

  return (
    <LeagueScopeContext.Provider value={{ leagues, shownLeagues, switchable, league, pickLeague: setPicked }}>
      {children}
    </LeagueScopeContext.Provider>
  );
}

export function useLeagueScope(): LeagueScope {
  const scope = useContext(LeagueScopeContext);
  if (!scope) throw new Error('useLeagueScope must be used inside LeagueScopeProvider');
  return scope;
}
