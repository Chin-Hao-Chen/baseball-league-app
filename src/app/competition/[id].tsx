import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GameLine, gameSelect, SectionTitle, type GameRow } from '@/components/rows';
import { Card, ErrorText, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { competitionStatusLabel, must, useLoad } from '@/lib/use-load';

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

export default function CompetitionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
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
          supabase
            .from('games')
            .select(`${gameSelect}, home_team_id, away_team_id`)
            .eq('competition_id', id)
            .order('scheduled_at'),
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
    <Screen title={c?.name ?? ''}>
      <ErrorText message={error} />
      {c ? (
        <ThemedText themeColor="textSecondary">
          {[c.league?.name, c.level, c.season, competitionStatusLabel[c.status]].filter(Boolean).join(' · ')}
        </ThemedText>
      ) : null}

      <SectionTitle>排名</SectionTitle>
      {table.length === 0 ? (
        <ThemedText themeColor="textSecondary">還沒有核准參賽的球隊。</ThemedText>
      ) : (
        <Card>
          <View style={styles.tr}>
            <ThemedText type="smallBold" style={styles.team}>球隊</ThemedText>
            {['勝', '敗', '和', '得失分'].map((h) => (
              <ThemedText key={h} type="smallBold" style={styles.num}>{h}</ThemedText>
            ))}
          </View>
          {table.map((s, i) => (
            <View key={s.teamId} style={styles.tr}>
              <ThemedText type="small" style={styles.team}>{`${i + 1}. ${s.name}`}</ThemedText>
              <ThemedText type="small" style={styles.num}>{s.w}</ThemedText>
              <ThemedText type="small" style={styles.num}>{s.l}</ThemedText>
              <ThemedText type="small" style={styles.num}>{s.t}</ThemedText>
              <ThemedText type="small" style={styles.num}>{s.rs - s.ra > 0 ? `+${s.rs - s.ra}` : s.rs - s.ra}</ThemedText>
            </View>
          ))}
        </Card>
      )}

      <SectionTitle>賽程</SectionTitle>
      {upcoming.length === 0 && <ThemedText themeColor="textSecondary">沒有尚未進行的比賽。</ThemedText>}
      {upcoming.map((g) => <GameLine key={g.id} game={g} />)}

      <SectionTitle>賽果</SectionTitle>
      {results.length === 0 && <ThemedText themeColor="textSecondary">還沒有完賽的比賽。</ThemedText>}
      {results.map((g) => <GameLine key={g.id} game={g} />)}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2 },
  team: { flex: 1 },
  num: { width: 52, textAlign: 'right' },
});
