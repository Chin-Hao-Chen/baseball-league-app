import { useState } from 'react';
import { View } from 'react-native';

import { GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { ThemedText } from '@/components/themed-text';
import { EmptyState, ErrorText, Icon, Screen, Segmented, TeamBadge } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Status = 'yes' | 'no' | 'maybe';
type Attendance = { game_id: string; player_id: string; status: Status };
type ScheduleGame = GameRow & { home_team_id: string; away_team_id: string };
type Person = { id: string; name: string };
type Data = {
  games: ScheduleGame[];
  teamsOf: Map<string, Set<string>>; // 球員 id → 所屬球隊
  status: Map<string, Status>; // `${game}:${player}` → 出勤
  counts: Map<string, number>;
};

// 我的賽程：自己和孩子（家長）所屬球隊的未來比賽，並回覆出勤
export default function ScheduleScreen() {
  const { session, roles } = useAuth();
  const { t } = useI18n();
  const theme = useTheme();
  const [actionError, setActionError] = useState<string | null>(null);

  const people: Person[] = [
    ...(roles.player ? [{ id: roles.player.id, name: `${roles.player.first_name} ${roles.player.last_name}` }] : []),
    ...roles.children.map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name}` })),
  ];
  const ids = people.map((p) => p.id);
  const key = ids.join(',');

  const { data, error, reload } = useLoad(async (): Promise<Data | null> => {
    if (ids.length === 0) return null;
    const rosters = await must<{ team_id: string; player_id: string }[]>(
      supabase.from('team_rosters').select('team_id, player_id').in('player_id', ids),
    );
    const teamsOf = new Map<string, Set<string>>();
    for (const r of rosters) teamsOf.set(r.player_id, (teamsOf.get(r.player_id) ?? new Set()).add(r.team_id));
    const teamIds = [...new Set(rosters.map((r) => r.team_id))];
    if (teamIds.length === 0) return { games: [], teamsOf, status: new Map(), counts: new Map() };
    const list = teamIds.join(',');
    const games = await must<ScheduleGame[]>(
      supabase
        .from('games')
        .select(`${gameSelect}, home_team_id, away_team_id`)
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
    const status = new Map(attendance.filter((a) => ids.includes(a.player_id)).map((a) => [`${a.game_id}:${a.player_id}`, a.status]));
    const counts = new Map<string, number>();
    for (const a of attendance) if (a.status === 'yes') counts.set(a.game_id, (counts.get(a.game_id) ?? 0) + 1);
    return { games, teamsOf, status, counts };
  }, [key]);

  async function reply(gameId: string, playerId: string, value: Status) {
    const { error } = await supabase
      .from('game_attendance')
      .upsert({ game_id: gameId, player_id: playerId, status: value, updated_at: new Date().toISOString() });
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
        <SignInPrompt icon="calendar-outline" text={t('schedule.signedOut')} />
      ) : people.length === 0 ? (
        <EmptyState icon="link-outline" text={t('schedule.noPlayer')} />
      ) : (
        <>
          <ErrorText message={error ?? actionError} />
          {data?.games.length === 0 && <EmptyState icon="calendar-outline" text={t('schedule.empty')} />}
          {data?.games.map((g) => {
            // 這場比賽跟我家哪些人有關
            const involved = people.filter((p) => {
              const teams = data.teamsOf.get(p.id);
              return teams?.has(g.home_team_id) || teams?.has(g.away_team_id);
            });
            return (
              <GameCard
                key={g.id}
                game={g}
                footer={
                  <View style={{ gap: 12, marginTop: 4 }}>
                    {involved.map((p) => (
                      <View key={p.id} style={{ gap: 6 }}>
                        {people.length > 1 ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <TeamBadge name={p.name} size={22} />
                            <ThemedText type="smallBold">{p.name}</ThemedText>
                          </View>
                        ) : null}
                        <Segmented options={options} value={data.status.get(`${g.id}:${p.id}`) ?? null} onChange={(s) => reply(g.id, p.id, s)} />
                      </View>
                    ))}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Icon name="people" size={16} color={theme.success} />
                      <ThemedText type="small" themeColor="textSecondary">
                        {t('attendance.going', { n: data.counts.get(g.id) ?? 0 })}
                      </ThemedText>
                    </View>
                  </View>
                }
              />
            );
          })}
        </>
      )}
    </Screen>
  );
}
