import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Pill, TeamBadge, type PillTone } from '@/components/ui';
import { Line, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { formatDateTime } from '@/lib/use-load';

export type GameRow = {
  id: string;
  scheduled_at: string;
  status: string;
  home_score: number;
  away_score: number;
  home: { name: string; logo_url?: string | null } | null;
  away: { name: string; logo_url?: string | null } | null;
};

export const gameSelect =
  'id, scheduled_at, status, home_score, away_score, home:teams!games_home_team_id_fkey(name, logo_url), away:teams!games_away_team_id_fkey(name, logo_url)';

export function statusTone(status: string): PillTone {
  return status === 'live' ? 'lamp' : status === 'final' ? 'neutral' : status === 'scheduled' ? 'brand' : 'warning';
}

export function competitionTone(status: string): PillTone {
  return status === 'active' ? 'success' : status === 'registration' ? 'brand' : 'neutral';
}

// 比賽卡（草野球式）：左側色條（進行中＝黃色），客隊在上、主隊在下，右側大比分
export function GameCard({ game, footer }: { game: GameRow; footer?: React.ReactNode }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const played = game.status === 'final' || game.status === 'live';
  const awayWin = played && game.away_score > game.home_score;
  const homeWin = played && game.home_score > game.away_score;

  const line = (name: string, score: number, win: boolean, logo?: string | null) => (
    <View style={styles.team}>
      <TeamBadge name={name} size={28} uri={logo} />
      <ThemedText type="headline" style={{ flex: 1 }} themeColor={played && !win ? 'textSecondary' : 'text'} numberOfLines={1}>
        {name}
      </ThemedText>
      {played ? (
        <ThemedText type="subtitle" style={{ fontVariant: ['tabular-nums'] }} themeColor={win || game.status === 'live' ? 'text' : 'textSecondary'}>
          {score}
        </ThemedText>
      ) : null}
    </View>
  );

  return (
    <Pressable
      onPress={() => router.push(`/game/${game.id}`)}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.backgroundElement,
          borderColor: theme.border,
          borderLeftColor: game.status === 'live' ? theme.lamp : theme.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      <View style={styles.meta}>
        <Pill label={t(`gameStatus.${game.status}`)} tone={statusTone(game.status)} dot={game.status === 'live'} />
        <ThemedText type="small" themeColor="textSecondary">
          {formatDateTime(game.scheduled_at, locale)}
        </ThemedText>
      </View>
      {line(game.away?.name ?? '?', game.away_score, awayWin, game.away?.logo_url)}
      {line(game.home?.name ?? '?', game.home_score, homeWin, game.home?.logo_url)}
      {footer}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 12, paddingLeft: 12, paddingRight: Spacing.three, borderRadius: Radius.md, gap: 8, borderWidth: Line, borderLeftWidth: 7 },
  meta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  team: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
