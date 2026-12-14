import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Pill, shadow, TeamBadge } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { formatDateTime } from '@/lib/use-load';

export type GameRow = {
  id: string;
  scheduled_at: string;
  status: string;
  home_score: number;
  away_score: number;
  home: { name: string } | null;
  away: { name: string } | null;
};

export const gameSelect =
  'id, scheduled_at, status, home_score, away_score, home:teams!games_home_team_id_fkey(name), away:teams!games_away_team_id_fkey(name)';

export function statusTone(status: string) {
  return status === 'live' ? 'accent' : status === 'final' ? 'neutral' : status === 'scheduled' ? 'brand' : 'warning';
}

export function competitionTone(status: string) {
  return status === 'active' ? 'success' : status === 'registration' ? 'brand' : 'neutral';
}

// 比賽卡：客隊在上、主隊在下，右側比分
export function GameCard({ game, footer }: { game: GameRow; footer?: React.ReactNode }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const played = game.status === 'final' || game.status === 'live';
  const awayWin = played && game.away_score > game.home_score;
  const homeWin = played && game.home_score > game.away_score;

  const line = (name: string, score: number, win: boolean) => (
    <View style={styles.team}>
      <TeamBadge name={name} size={30} />
      <ThemedText type="headline" style={{ flex: 1, opacity: played && !win ? 0.6 : 1 }} numberOfLines={1}>
        {name}
      </ThemedText>
      {played ? (
        <ThemedText type="subtitle" style={{ fontVariant: ['tabular-nums'], opacity: win ? 1 : 0.6 }}>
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
        shadow(theme.shadow),
        { backgroundColor: theme.backgroundElement, borderColor: theme.border, opacity: pressed ? 0.85 : 1 },
      ]}>
      <View style={styles.meta}>
        <Pill label={t(`gameStatus.${game.status}`)} tone={statusTone(game.status)} dot={game.status === 'live'} />
        <ThemedText type="small" themeColor="textSecondary">
          {formatDateTime(game.scheduled_at, locale)}
        </ThemedText>
      </View>
      {line(game.away?.name ?? '?', game.away_score, awayWin)}
      {line(game.home?.name ?? '?', game.home_score, homeWin)}
      {footer}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, borderRadius: Radius.lg, gap: 10, borderWidth: StyleSheet.hairlineWidth },
  meta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  team: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
