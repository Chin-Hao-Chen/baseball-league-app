import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Accent } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDateTime, gameStatusLabel } from '@/lib/use-load';

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <ThemedText type="smallBold" themeColor="textSecondary" style={{ marginTop: Spacing.two }}>
      {children}
    </ThemedText>
  );
}

export function LinkRow({ href, title, subtitle }: { href: Href; title: string; subtitle?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.row, { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.7 : 1 }]}>
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold">{title}</ThemedText>
          {subtitle ? (
            <ThemedText type="small" themeColor="textSecondary">
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
        <ThemedText themeColor="textSecondary">›</ThemedText>
    </Pressable>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.chip, { backgroundColor: on ? Accent : theme.backgroundSelected }]}>
            <ThemedText type="small" style={on ? { color: '#fff' } : undefined}>
              {o.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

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

export function GameLine({ game }: { game: GameRow }) {
  const played = game.status === 'final' || game.status === 'live';
  return (
    <LinkRow
      href={`/game/${game.id}`}
      title={`${game.away?.name ?? '?'}  ${played ? `${game.away_score} : ${game.home_score}` : 'vs'}  ${game.home?.name ?? '?'}`}
      subtitle={`${formatDateTime(game.scheduled_at)} · ${gameStatusLabel[game.status] ?? game.status}`}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
});
