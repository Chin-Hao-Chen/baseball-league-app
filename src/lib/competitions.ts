import { useFollows } from '@/lib/follows';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

export type Competition = { id: string; name: string; season: string; status: string; league_id: string; league: { name: string } | null };

const statusOrder: Record<string, number> = { active: 0, registration: 1, finished: 2, draft: 3 };

// 所有聯賽：追蹤中的聯盟優先，其次進行中的聯賽、球季新的在前（Home 排名表與 Stats 共用）
export function useCompetitions() {
  const follows = useFollows();
  return useLoad(async () => {
    const rows = await must<Competition[]>(supabase.from('competitions').select('id, name, season, status, league_id, league:leagues(name)'));
    return rows.sort(
      (a, b) =>
        Number(follows.leagues.has(b.league_id)) - Number(follows.leagues.has(a.league_id)) ||
        (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9) ||
        b.season.localeCompare(a.season),
    );
  }, [[...follows.leagues].join(',')]);
}
