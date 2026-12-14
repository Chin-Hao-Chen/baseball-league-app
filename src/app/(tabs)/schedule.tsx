import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips, GameLine, gameSelect, type GameRow } from '@/components/rows';
import { Button, Card, ErrorText, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { friendlyError, must, useLoad } from '@/lib/use-load';

type Attendance = { game_id: string; player_id: string; status: 'yes' | 'no' | 'maybe' };
type Data = { games: GameRow[]; mine: Map<string, Attendance['status']>; counts: Map<string, number> };

const attendanceOptions = [
  { value: 'yes' as const, label: '會到' },
  { value: 'maybe' as const, label: '未定' },
  { value: 'no' as const, label: '不會到' },
];

// 我的賽程：所屬球隊的未來比賽與簽到
export default function ScheduleScreen() {
  const { session, roles } = useAuth();
  const playerId = roles.player?.id;
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, error, reload } = useLoad(async (): Promise<Data | null> => {
    if (!playerId) return null;
    const rosters = await must<{ team_id: string }[]>(supabase.from('team_rosters').select('team_id').eq('player_id', playerId));
    const teamIds = rosters.map((r) => r.team_id);
    if (teamIds.length === 0) return { games: [], mine: new Map(), counts: new Map() };
    const list = teamIds.join(',');
    const games = await must<GameRow[]>(
      supabase
        .from('games')
        .select(gameSelect)
        .or(`home_team_id.in.(${list}),away_team_id.in.(${list})`)
        .in('status', ['scheduled', 'live', 'postponed'])
        .gte('scheduled_at', new Date(Date.now() - 6 * 3600 * 1000).toISOString())
        .order('scheduled_at')
        .limit(30),
    );
    const attendance = games.length
      ? await must<Attendance[]>(
          supabase.from('game_attendance').select('game_id, player_id, status').in('game_id', games.map((g) => g.id)),
        )
      : [];
    const mine = new Map(attendance.filter((a) => a.player_id === playerId).map((a) => [a.game_id, a.status]));
    const counts = new Map<string, number>();
    for (const a of attendance) if (a.status === 'yes') counts.set(a.game_id, (counts.get(a.game_id) ?? 0) + 1);
    return { games, mine, counts };
  }, [playerId]);

  async function checkIn(gameId: string, status: Attendance['status']) {
    const { error } = await supabase
      .from('game_attendance')
      .upsert({ game_id: gameId, player_id: playerId!, status, updated_at: new Date().toISOString() });
    setActionError(error ? friendlyError(error.message) : null);
    reload();
  }

  return (
    <Screen title="我的賽程">
      {!session ? (
        <Card>
          <ThemedText>登入後就能看到你球隊的賽程並簽到。</ThemedText>
          <Button label="登入" onPress={() => router.push('/sign-in')} />
        </Card>
      ) : !playerId ? (
        <Card>
          <ThemedText>你的帳號還沒有連結球員檔案。請向俱樂部索取認領碼，到「個人」頁輸入。</ThemedText>
        </Card>
      ) : (
        <>
          <ErrorText message={error ?? actionError} />
          {data?.games.length === 0 && <ThemedText themeColor="textSecondary">目前沒有即將到來的比賽。</ThemedText>}
          {data?.games.map((g) => (
            <View key={g.id} style={{ gap: 6 }}>
              <GameLine game={g} />
              <Chips options={attendanceOptions} value={data.mine.get(g.id) ?? null} onChange={(s) => checkIn(g.id, s)} />
              <ThemedText type="small" themeColor="textSecondary">
                {data.counts.get(g.id) ?? 0} 位隊友會到
              </ThemedText>
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}
