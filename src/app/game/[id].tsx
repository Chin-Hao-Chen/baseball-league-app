import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { LinkRow } from '@/components/rows';
import { Card, ErrorText, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { formatDateTime, gameStatusLabel, must, useLoad } from '@/lib/use-load';

type Game = {
  id: string;
  scheduled_at: string;
  status: string;
  home_score: number;
  away_score: number;
  competition: { id: string; name: string } | null;
  venue: { name: string; address: string | null } | null;
  home: { name: string } | null;
  away: { name: string } | null;
};

// 比賽頁：逐局記錄與即時比分會在第 4 步加入
export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: g, error } = useLoad(
    () =>
      must<Game>(
        supabase
          .from('games')
          .select(
            'id, scheduled_at, status, home_score, away_score, competition:competitions(id, name), venue:venues(name, address), home:teams!games_home_team_id_fkey(name), away:teams!games_away_team_id_fkey(name)',
          )
          .eq('id', id)
          .single(),
      ),
    [id],
  );

  const played = g && (g.status === 'final' || g.status === 'live');

  return (
    <Screen title="比賽">
      <ErrorText message={error} />
      {g ? (
        <>
          <Card>
            <View style={styles.score}>
              <View style={styles.side}>
                <ThemedText type="small" themeColor="textSecondary">客隊</ThemedText>
                <ThemedText type="smallBold">{g.away?.name}</ThemedText>
              </View>
              <ThemedText type="subtitle">{played ? `${g.away_score} : ${g.home_score}` : 'vs'}</ThemedText>
              <View style={[styles.side, { alignItems: 'flex-end' }]}>
                <ThemedText type="small" themeColor="textSecondary">主隊</ThemedText>
                <ThemedText type="smallBold">{g.home?.name}</ThemedText>
              </View>
            </View>
            <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
              {gameStatusLabel[g.status]} · {formatDateTime(g.scheduled_at)}
            </ThemedText>
          </Card>
          {g.venue ? (
            <Card>
              <ThemedText type="smallBold">{g.venue.name}</ThemedText>
              {g.venue.address ? <ThemedText type="small" themeColor="textSecondary">{g.venue.address}</ThemedText> : null}
            </Card>
          ) : null}
          {g.competition ? <LinkRow href={`/competition/${g.competition.id}`} title={g.competition.name} subtitle="查看聯賽排名與賽程" /> : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  score: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  side: { flex: 1 },
});
