import { useEffect } from 'react';

import { GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { EmptyState, ErrorText } from '@/components/ui';
import { useI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type LiveRow = GameRow & { competition: { league_id: string } | null };

// 即時比賽：依開賽時間列出進行中的比賽（公開資訊，每個人看到的都一樣）。
// 傳入 leagueId 時只顯示該聯盟的比賽。沒有進行中的比賽時，顯示接下來的一場。比分透過 Realtime 自動更新。
export function LiveGames({ limit = 3, leagueId }: { limit?: number; leagueId?: string | null }) {
  const { t } = useI18n();

  const { data, error, reload } = useLoad(async () => {
    const select = `${gameSelect}, competition:competitions(league_id)`;
    const [live, next] = await Promise.all([
      must<LiveRow[]>(supabase.from('games').select(select).eq('status', 'live').order('scheduled_at').limit(30)),
      must<LiveRow[]>(
        supabase.from('games').select(select).eq('status', 'scheduled').gte('scheduled_at', new Date().toISOString()).order('scheduled_at').limit(30),
      ),
    ]);
    // 選了聯盟時只看該聯盟的比賽
    const inLeague = (rows: LiveRow[]) => (leagueId ? rows.filter((g) => g.competition?.league_id === leagueId) : rows);
    return { live: inLeague(live), next: inLeague(next) };
  }, [leagueId]);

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
