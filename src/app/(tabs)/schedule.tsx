import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, EmptyState, ErrorText, Icon, Screen, Segmented } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Status = 'yes' | 'no' | 'maybe';
type Attendance = { game_id: string; player_id: string; status: Status };
type Data = { games: GameRow[]; mine: Map<string, Status>; counts: Map<string, number> };

// 我的賽程：所屬球隊的未來比賽與簽到
export default function ScheduleScreen() {
  const { session, roles } = useAuth();
  const { t } = useI18n();
  const theme = useTheme();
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

  async function checkIn(gameId: string, status: Status) {
    const { error } = await supabase
      .from('game_attendance')
      .upsert({ game_id: gameId, player_id: playerId!, status, updated_at: new Date().toISOString() });
    setActionError(error ? error.message : null);
    reload();
  }

  const options: { value: Status; label: string; color: string }[] = [
    { value: 'yes', label: t('attendance.yes'), color: theme.success },
    { value: 'maybe', label: t('attendance.maybe'), color: theme.warning },
    { value: 'no', label: t('attendance.no'), color: theme.accent },
  ];

  return (
    <Screen tab title={t('schedule.title')} subtitle={t('schedule.subtitle')}>
      {!session ? (
        <Card>
          <EmptyState icon="calendar-outline" text={t('schedule.signedOut')} />
          <Button icon="log-in-outline" label={t('common.signIn')} onPress={() => router.push('/sign-in')} />
        </Card>
      ) : !playerId ? (
        <EmptyState icon="link-outline" text={t('schedule.noPlayer')} />
      ) : (
        <>
          <ErrorText message={error ?? actionError} />
          {data?.games.length === 0 && <EmptyState icon="calendar-outline" text={t('schedule.empty')} />}
          {data?.games.map((g) => (
            <GameCard
              key={g.id}
              game={g}
              footer={
                <View style={{ gap: 10, marginTop: 4 }}>
                  <Segmented options={options} value={data.mine.get(g.id) ?? null} onChange={(s) => checkIn(g.id, s)} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon name="people" size={16} color={theme.success} />
                    <ThemedText type="small" themeColor="textSecondary">
                      {t('attendance.going', { n: data.counts.get(g.id) ?? 0 })}
                    </ThemedText>
                  </View>
                </View>
              }
            />
          ))}
        </>
      )}
    </Screen>
  );
}
