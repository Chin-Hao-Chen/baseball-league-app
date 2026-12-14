import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCompetitionLeaders } from '@/components/leaders';
import { ThemedText } from '@/components/themed-text';
import { EmptyState, Screen, Segmented, TeamBadge } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { CATEGORIES, rank } from '@/lib/scoring/stats';

// 完整排行：選項目，列出前 20 名
export default function LeadersScreen() {
  const { id, cat } = useLocalSearchParams<{ id: string; cat?: string }>();
  const { t } = useI18n();
  const theme = useTheme();
  const [key, setKey] = useState(cat ?? 'avg');
  const { data } = useCompetitionLeaders(id);
  const c = CATEGORIES.find((x) => x.key === key) ?? CATEGORIES[0];
  const rows = data ? rank(data.totals, c, data.teamGames).slice(0, 20) : [];
  return (
    <Screen title={t('leaders.title')}>
      <Segmented wrap options={CATEGORIES.map((x) => ({ value: x.key, label: t(`leaders.cat.${x.key}`) }))} value={key} onChange={setKey} />
      {data && !rows.length ? <EmptyState icon="podium-outline" text={t('leaders.empty')} /> : null}
      <View>
        {rows.map((r, i) => {
          const name = data!.names[r.t.pid] ?? '?';
          return (
            <Pressable
              key={r.t.pid}
              accessibilityRole="button"
              onPress={() => router.push(`/player/${r.t.pid}`)}
              style={[styles.row, i < rows.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border }]}>
              <ThemedText themeColor="textSecondary" style={styles.rank}>
                {r.rank}
              </ThemedText>
              <TeamBadge name={name} size={48} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText type="headline" numberOfLines={1}>
                  {name}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {data!.teamNames[r.t.team] ?? ''}
                </ThemedText>
              </View>
              <ThemedText style={styles.value}>{c.fmt(r.v)}</ThemedText>
            </Pressable>
          );
        })}
      </View>
      {c.qualified ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t(c.kind === 'bat' ? 'leaders.qualifiedBat' : 'leaders.qualifiedPit')}
        </ThemedText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rank: { width: 26, textAlign: 'center', fontSize: 20, lineHeight: 26, fontWeight: 900 },
  value: { fontSize: 24, lineHeight: 30, fontWeight: 900, letterSpacing: -0.5 },
});
