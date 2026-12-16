import { useEffect } from 'react';

import { GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { EmptyState, ErrorText } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useFollows } from '@/lib/follows';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type LiveRow = GameRow & { home_team_id: string; away_team_id: string; competition: { league_id: string } | null };

// 即時比賽：喜愛的球隊（追蹤的球隊＋自己或孩子所屬球隊）的比賽優先，其次追蹤聯盟的比賽，再來是其他進行中的比賽。
// 傳入 leagueId 時只顯示該聯盟的比賽。沒有進行中的比賽時，顯示接下來的比賽（一樣喜愛的球隊優先）。比分透過 Realtime 自動更新。
export function LiveGames({ limit = 3, leagueId }: { limit?: number; leagueId?: string | null }) {
  const { t } = useI18n();
  const { roles } = useAuth();
  const follows = useFollows();
  const key = [...follows.teams, ...follows.leagues, ...roles.players.map((p) => p.id), ...roles.children.map((c) => c.id)].sort().join(',');

  const { data, error, reload } = useLoad(async () => {
    const favorites = new Set(follows.teams);
    const playerIds = [...roles.players.map((p) => p.id), ...roles.children.map((c) => c.id)];
    const select = `${gameSelect}, home_team_id, away_team_id, competition:competitions(league_id)`;
    const [rosters, live, next] = await Promise.all([
      playerIds.length ? must<{ team_id: string }[]>(supabase.from('team_rosters').select('team_id').in('player_id', playerIds)) : [],
      must<LiveRow[]>(supabase.from('games').select(select).eq('status', 'live').order('scheduled_at').limit(30)),
      must<LiveRow[]>(
        supabase.from('games').select(select).eq('status', 'scheduled').gte('scheduled_at', new Date().toISOString()).order('scheduled_at').limit(30),
      ),
    ]);
    for (const r of rosters) favorites.add(r.team_id);
    const rank = (g: LiveRow) =>
      favorites.has(g.home_team_id) || favorites.has(g.away_team_id) ? 0 : g.competition && follows.leagues.has(g.competition.league_id) ? 1 : 2;
    // sort 是穩定排序，同一優先順序內維持開賽時間先後
    const byRank = (rows: LiveRow[]) => [...rows].sort((a, b) => rank(a) - rank(b));
    // 選了聯盟時只看該聯盟的比賽
    const inLeague = (rows: LiveRow[]) => (leagueId ? rows.filter((g) => g.competition?.league_id === leagueId) : rows);
    return { live: byRank(inLeague(live)), next: byRank(inLeague(next)) };
  }, [key, leagueId]);

  // 任何比賽的比分或狀態變動時重新讀取（開賽、得分、比賽結束）
  useEffect(() => {
    const channel = supabase
      .channel('home-live-games')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'games' }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [reload]);

  if (error) return <ErrorText message={error} />;
  if (!data) return null;
  if (data.live.length > 0) return data.live.slice(0, limit).map((g) => <GameCard key={g.id} game={g} />);
  return (
    <>
      <EmptyState icon="radio-outline" text={data.next.length ? t('home.noLiveNext') : t('home.noLive')} />
      {data.next.slice(0, 1).map((g) => (
        <GameCard key={g.id} game={g} />
      ))}
    </>
  );
}
