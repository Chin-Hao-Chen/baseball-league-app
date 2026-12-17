import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, EmptyState, Segmented, TeamBadge, teamColor } from '@/components/ui';
import { Line, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { loadScoredGames } from '@/lib/scoring/data';
import { aggregate, CATEGORIES, rank, type Category } from '@/lib/scoring/stats';
import { useLoad } from '@/lib/use-load';

export function useCompetitionLeaders(competitionId: string | undefined) {
  return useLoad(async () => {
    if (!competitionId) return null;
    const bundle = await loadScoredGames({ competitionId });
    // 看不到名字的球員（未成年）不列入領先榜
    const totals = [...aggregate(bundle.games).values()].filter((x) => bundle.names[x.pid]);
    return { ...bundle, totals };
  }, [competitionId]);
}

// 領先榜（草野球式）：每個項目前三名卡片，下方「看更多」
export function Leaders({ competitionId }: { competitionId: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  const [kind, setKind] = useState<'bat' | 'pit'>('bat');
  const { data } = useCompetitionLeaders(competitionId);
  if (!data) return null;
  if (!data.games.length) return <EmptyState icon="stats-chart-outline" text={t('stats.more')} />;
  const cats = CATEGORIES.filter((c) => c.kind === kind).slice(0, 4);
  return (
    <>
      <Segmented
        options={[
          { value: 'bat', label: t('leaders.batting') },
          { value: 'pit', label: t('leaders.pitching') },
        ]}
        value={kind}
        onChange={setKind}
      />
      {cats.map((c) => (
        <LeaderCard key={c.key} cat={c} competitionId={competitionId} data={data} />
      ))}
      <ThemedText type="small" themeColor="textSecondary" style={{ color: theme.textSecondary }}>
        {t(kind === 'bat' ? 'leaders.qualifiedBat' : 'leaders.qualifiedPit')}
      </ThemedText>
    </>
  );
}

function LeaderCard({ cat, competitionId, data }: { cat: Category; competitionId: string; data: NonNullable<ReturnType<typeof useCompetitionLeaders>['data']> }) {
  const { t } = useI18n();
  const theme = useTheme();
  const top = rank(data.totals, cat, data.teamGames).slice(0, 3);
  return (
    <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
      <ThemedText type="smallBold" style={[styles.cardTitle, { borderBottomColor: theme.border }]}>
        {t(`leaders.cat.${cat.key}`)}
      </ThemedText>
      {top.length ? (
        <>
          <View style={styles.top3}>
            {top.map((r) => {
              const name = data.names[r.t.pid] ?? '?';
              return (
                <Pressable
                  key={r.t.pid}
                  accessibilityRole="button"
                  onPress={() => router.push(`/player/${r.t.pid}`)}
                  style={[styles.tile, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
                  <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11, lineHeight: 14 }}>
                    #{r.rank}
                  </ThemedText>
                  <TeamBadge name={name} size={34} />
                  <ThemedText type="smallBold" numberOfLines={1} style={{ fontSize: 13 }}>
                    {name}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, color: teamColor(data.teamNames[r.t.team] ?? '') }}>
                    {data.teamNames[r.t.team] ?? ''}
                  </ThemedText>
                  <ThemedText style={{ fontSize: 20, lineHeight: 26, fontWeight: 900 }}>{cat.fmt(r.v)}</ThemedText>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/leaders/[id]', params: { id: competitionId, cat: cat.key } })}
            style={[styles.more, { borderColor: theme.border }]}>
            <ThemedText type="smallBold">{t('leaders.seeAll')} ›</ThemedText>
          </Pressable>
        </>
      ) : (
        <ThemedText type="small" themeColor="textSecondary" style={{ padding: 14, textAlign: 'center' }}>
          {t('leaders.empty')}
        </ThemedText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  cardTitle: { paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1 },
  top3: { flexDirection: 'row', gap: 8, padding: 10 },
  tile: { flex: 1, alignItems: 'center', gap: 3, padding: 8, borderRadius: Radius.md, borderWidth: Line, minWidth: 0 },
  more: { marginHorizontal: 10, marginBottom: 10, paddingVertical: 10, alignItems: 'center', borderRadius: Radius.sm, borderWidth: Line },
});
