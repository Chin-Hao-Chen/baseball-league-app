import { StyleSheet, View } from 'react-native';

import { FollowButton } from '@/components/follow-button';
import type { GameRow } from '@/components/game-card';
import { ThemedText } from '@/components/themed-text';
import { Card, EmptyState, TeamBadge } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';

export type ScoredGame = GameRow & { home_team_id: string; away_team_id: string };

type Standing = { teamId: string; name: string; w: number; l: number; t: number; rs: number; ra: number };

// 依完賽比賽算出戰績：勝率排序，同勝率比得失分差
export function standings(teams: { id: string; name: string }[], games: ScoredGame[]): Standing[] {
  const table = new Map<string, Standing>(teams.map((t) => [t.id, { teamId: t.id, name: t.name, w: 0, l: 0, t: 0, rs: 0, ra: 0 }]));
  for (const g of games) {
    if (g.status !== 'final') continue;
    const home = table.get(g.home_team_id);
    const away = table.get(g.away_team_id);
    if (!home || !away) continue;
    home.rs += g.home_score;
    home.ra += g.away_score;
    away.rs += g.away_score;
    away.ra += g.home_score;
    if (g.home_score > g.away_score) {
      home.w++;
      away.l++;
    } else if (g.home_score < g.away_score) {
      away.w++;
      home.l++;
    } else {
      home.t++;
      away.t++;
    }
  }
  const pct = (s: Standing) => (s.w + s.l + s.t === 0 ? 0 : (s.w + s.t / 2) / (s.w + s.l + s.t));
  return [...table.values()].sort((a, b) => pct(b) - pct(a) || b.rs - b.ra - (a.rs - a.ra));
}

// 排名表：勝、敗、和、得失分差；每支球隊旁有追蹤星號
export function StandingsTable({ teams, games }: { teams: { id: string; name: string }[]; games: ScoredGame[] }) {
  const { t } = useI18n();
  const theme = useTheme();
  const table = standings(teams, games);
  if (table.length === 0) return <EmptyState icon="podium-outline" text={t('competition.noTeams')} />;
  return (
    <Card style={{ paddingHorizontal: 0, paddingVertical: 8, gap: 0 }}>
      <View style={[styles.tr, { borderBottomColor: theme.border }]}>
        <ThemedText type="label" themeColor="textSecondary" style={styles.rank}>
          #
        </ThemedText>
        <ThemedText type="label" themeColor="textSecondary" style={styles.team}>
          {t('competition.team')}
        </ThemedText>
        {[t('competition.w'), t('competition.l'), t('competition.t'), t('competition.diff')].map((h, i) => (
          <ThemedText key={i} type="label" themeColor="textSecondary" style={styles.num}>
            {h}
          </ThemedText>
        ))}
      </View>
      {table.map((s, i) => {
        const diff = s.rs - s.ra;
        return (
          <View key={s.teamId} style={[styles.tr, i < table.length - 1 && { borderBottomColor: theme.border }]}>
            <ThemedText type="smallBold" style={[styles.rank, i === 0 && { color: theme.brand }]}>
              {i + 1}
            </ThemedText>
            <View style={[styles.team, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
              <TeamBadge name={s.name} size={28} />
              <ThemedText type="smallBold" numberOfLines={1} style={{ flex: 1 }}>
                {s.name}
              </ThemedText>
              <FollowButton kind="team" id={s.teamId} size={16} />
            </View>
            <ThemedText type="smallBold" style={styles.num}>
              {s.w}
            </ThemedText>
            <ThemedText type="small" style={styles.num}>
              {s.l}
            </ThemedText>
            <ThemedText type="small" style={styles.num}>
              {s.t}
            </ThemedText>
            <ThemedText
              type="small"
              style={[styles.num, { color: diff > 0 ? theme.success : diff < 0 ? theme.accent : theme.textSecondary }]}>
              {diff > 0 ? `+${diff}` : diff}
            </ThemedText>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'transparent' },
  rank: { width: 24 },
  team: { flex: 1 },
  num: { width: 34, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
