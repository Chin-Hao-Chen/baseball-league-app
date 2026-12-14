import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, EmptyState, Pill, Section, Segmented, TeamBadge } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Status = 'yes' | 'maybe' | 'no';
type Row = { player_id: string; status: Status; player: { first_name: string; last_name: string } | null };

// 比賽頁的出勤：我（或孩子）在這場比賽的球隊裡就能回覆；有權限的人可以看到誰會到、誰未定
export function GameAttendance({ gameId, homeTeamId, awayTeamId }: { gameId: string; homeTeamId: string; awayTeamId: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  const { session, roles } = useAuth();
  const people = [
    ...(roles.player ? [{ id: roles.player.id, name: `${roles.player.first_name} ${roles.player.last_name}` }] : []),
    ...roles.children.map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name}` })),
  ];
  const ids = people.map((p) => p.id);

  const { data, reload } = useLoad(async () => {
    if (!session) return null;
    const [rows, rosters] = await Promise.all([
      must<Row[]>(supabase.from('game_attendance').select('player_id, status, player:players(first_name, last_name)').eq('game_id', gameId)),
      ids.length
        ? must<{ player_id: string }[]>(
            supabase.from('team_rosters').select('player_id').in('player_id', ids).in('team_id', [homeTeamId, awayTeamId]),
          )
        : Promise.resolve([]),
    ]);
    return { rows, mine: new Set(rosters.map((r) => r.player_id)) };
  }, [gameId, session?.user.id, ids.join(',')]);

  if (!data) return null;
  const involved = people.filter((p) => data.mine.has(p.id));
  // 只看得到自己的回覆時，不顯示名單（代表沒有看隊友出勤的權限）
  const others = data.rows.filter((r) => !ids.includes(r.player_id));
  if (involved.length === 0 && others.length === 0) return null;

  async function reply(playerId: string, status: Status) {
    await supabase.from('game_attendance').upsert({ game_id: gameId, player_id: playerId, status, updated_at: new Date().toISOString() });
    reload();
  }

  const options: { value: Status; label: string; color: string }[] = [
    { value: 'yes', label: t('attendance.yes'), color: theme.success },
    { value: 'maybe', label: t('attendance.maybe'), color: theme.warning },
    { value: 'no', label: t('attendance.no'), color: theme.accent },
  ];
  const tone = { yes: 'success', maybe: 'warning', no: 'accent' } as const;

  return (
    <Section title={t('game.attendance')}>
      {involved.map((p) => (
        <Card key={p.id}>
          <ThemedText type="smallBold">{t('game.yourReply', { name: p.name })}</ThemedText>
          <Segmented options={options} value={data.rows.find((r) => r.player_id === p.id)?.status ?? null} onChange={(s) => reply(p.id, s)} />
        </Card>
      ))}
      {data.rows.length === 0 ? (
        <EmptyState icon="people-outline" text={t('game.noAttendance')} />
      ) : (
        <Card style={{ gap: 12 }}>
          {(['yes', 'maybe', 'no'] as const).map((s) => {
            const list = data.rows.filter((r) => r.status === s && r.player);
            if (list.length === 0) return null;
            return (
              <View key={s} style={{ gap: 8 }}>
                <Pill label={`${t(`attendance.${s}`)} · ${list.length}`} tone={tone[s]} />
                {list.map((r) => (
                  <View key={r.player_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <TeamBadge name={`${r.player!.first_name} ${r.player!.last_name}`} size={26} />
                    <ThemedText type="small">
                      {r.player!.first_name} {r.player!.last_name}
                    </ThemedText>
                  </View>
                ))}
              </View>
            );
          })}
        </Card>
      )}
    </Section>
  );
}
