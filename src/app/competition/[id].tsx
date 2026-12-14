import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { competitionTone, GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { ThemedText } from '@/components/themed-text';
import { Card, EmptyState, ErrorText, Pill, Screen, Segmented, TeamBadge } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Competition = {
  id: string;
  name: string;
  level: string | null;
  season: string;
  status: string;
  league: { name: string } | null;
  competition_entries: { status: string; team: { id: string; name: string; club: { name: string } | null } | null }[];
};

type ScoredGame = GameRow & { home_team_id: string; away_team_id: string };

type Standing = { teamId: string; name: string; w: number; l: number; t: number; rs: number; ra: number };

// 依完賽比賽算出戰績：勝率排序，同勝率比得失分差
function standings(teams: { id: string; name: string }[], games: ScoredGame[]): Standing[] {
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

type Tab = 'standings' | 'schedule' | 'results';

export default function CompetitionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const theme = useTheme();
  const [tab, setTab] = useState<Tab>('standings');
  const { data, error } = useLoad(
    async () => {
      const [competition, games] = await Promise.all([
        must<Competition>(
          supabase
            .from('competitions')
            .select('id, name, level, season, status, league:leagues(name), competition_entries(status, team:teams(id, name, club:clubs(name)))')
            .eq('id', id)
            .single(),
        ),
        must<ScoredGame[]>(
          supabase.from('games').select(`${gameSelect}, home_team_id, away_team_id`).eq('competition_id', id).order('scheduled_at'),
        ),
      ]);
      return { competition, games };
    },
    [id],
  );

  const c = data?.competition;
  const teams = (c?.competition_entries ?? []).filter((e) => e.status === 'approved' && e.team).map((e) => e.team!);
  const table = data ? standings(teams, data.games) : [];
  const upcoming = data?.games.filter((g) => g.status !== 'final' && g.status !== 'cancelled') ?? [];
  const results = data?.games.filter((g) => g.status === 'final').reverse() ?? [];

  return (
    <Screen title={c?.name ?? ''} subtitle={c ? [c.league?.name, c.level, c.season].filter(Boolean).join(' · ') : undefined}>
      <ErrorText message={error} />
      {c ? <Pill label={t(`competitionStatus.${c.status}`)} tone={competitionTone(c.status)} /> : null}
      <Segmented
        options={[
          { value: 'standings', label: t('competition.standings') },
          { value: 'schedule', label: t('competition.schedule') },
          { value: 'results', label: t('competition.results') },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'standings' &&
        (table.length === 0 ? (
          <EmptyState icon="podium-outline" text={t('competition.noTeams')} />
        ) : (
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
        ))}

      {tab === 'schedule' &&
        (upcoming.length === 0 ? (
          <EmptyState icon="calendar-outline" text={t('competition.noUpcoming')} />
        ) : (
          upcoming.map((g) => <GameCard key={g.id} game={g} />)
        ))}

      {tab === 'results' &&
        (results.length === 0 ? (
          <EmptyState icon="baseball-outline" text={t('competition.noResults')} />
        ) : (
          results.map((g) => <GameCard key={g.id} game={g} />)
        ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'transparent' },
  rank: { width: 24 },
  team: { flex: 1 },
  num: { width: 38, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
