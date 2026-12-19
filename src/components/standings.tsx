import { StyleSheet, View } from 'react-native';

import { FollowButton } from '@/components/follow-button';
import type { GameRow } from '@/components/game-card';
import { ThemedText } from '@/components/themed-text';
import { Card, EmptyState, TeamBadge } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';

export type ScoredGame = GameRow & { home_team_id: string; away_team_id: string };

type Standing = { teamId: string; name: string; logo?: string | null; w: number; l: number; t: number; rs: number; ra: number; gb: number };

// 依完賽比賽算出戰績：勝率排序，同勝率比得失分差
export function standings(teams: { id: string; name: string; logo_url?: string | null }[], games: ScoredGame[]): Standing[] {
  const table = new Map<string, Standing>(teams.map((t) => [t.id, { teamId: t.id, name: t.name, logo: t.logo_url, w: 0, l: 0, t: 0, rs: 0, ra: 0, gb: 0 }]));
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
  const rows = [...table.values()].sort((a, b) => winPct(b) - winPct(a) || b.rs - b.ra - (a.rs - a.ra));
  // 勝差：與第一名的（勝差＋敗差）÷ 2
  const top = rows[0];
  for (const r of rows) r.gb = top ? (top.w - r.w + (r.l - top.l)) / 2 : 0;
  return rows;
}

export function winPct(s: { w: number; l: number; t: number }) {
  return s.w + s.l + s.t === 0 ? 0 : (s.w + s.t / 2) / (s.w + s.l + s.t);
}

// 勝率顯示成 .750 這種棒球慣用格式
function fmtPct(s: Standing) {
  if (s.w + s.l + s.t === 0) return '—';
  return winPct(s).toFixed(3).replace(/^0/, '');
}

// 排名表（草野球式）：名次、隊徽與隊名、勝、敗、和、勝率、勝差；每支球隊旁有追蹤星號
// follow=false 時不顯示追蹤星號（Home 只放公開資訊）
export function StandingsTable({ teams, games, follow = true }: { teams: { id: string; name: string; logo_url?: string | null }[]; games: ScoredGame[]; follow?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const table = standings(teams, games);
  if (table.length === 0) return <EmptyState icon="podium-outline" text={t('competition.noTeams')} />;
  return (
    <Card style={{ paddingHorizontal: 0, paddingVertical: 0, gap: 0, overflow: 'hidden' }}>
      <View style={[styles.tr, { borderBottomColor: theme.border }]}>
        <View style={styles.rank} />
        <ThemedText themeColor="textSecondary" style={[styles.th, styles.team, { textAlign: 'left' }]}>
          {t('competition.team')}
        </ThemedText>
        {[t('competition.w'), t('competition.l'), t('competition.t'), t('competition.pct'), t('competition.gb')].map((h, i) => (
          <ThemedText key={i} themeColor="textSecondary" style={[styles.th, i === 3 ? styles.wide : styles.num]}>
            {h}
          </ThemedText>
        ))}
      </View>
      {table.map((s, i) => {
        return (
          <View key={s.teamId} style={[styles.tr, i < table.length - 1 && { borderBottomColor: theme.border }]}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.rank}>
              {i + 1}
            </ThemedText>
            <View style={[styles.team, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
              <TeamBadge name={s.name} size={26} uri={s.logo} />
              <ThemedText type="smallBold" numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: 900 }}>
                {s.name}
              </ThemedText>
              {follow ? <FollowButton kind="team" id={s.teamId} size={14} /> : null}
            </View>
            <ThemedText type="small" style={styles.num}>
              {s.w}
            </ThemedText>
            <ThemedText type="small" style={styles.num}>
              {s.l}
            </ThemedText>
            <ThemedText type="small" style={styles.num}>
              {s.t}
            </ThemedText>
            <ThemedText type="smallBold" style={styles.wide}>
              {fmtPct(s)}
            </ThemedText>
            <ThemedText type="small" style={styles.num}>
              {s.gb ? String(s.gb) : '—'}
            </ThemedText>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingLeft: 6, paddingRight: 8, borderBottomWidth: 1, borderBottomColor: 'transparent' },
  th: { fontSize: 11, lineHeight: 14, fontWeight: 700, textAlign: 'center' },
  rank: { width: 18, textAlign: 'center' },
  team: { flex: 1, paddingLeft: 4 },
  num: { width: 24, textAlign: 'center', fontVariant: ['tabular-nums'] },
  wide: { width: 42, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
