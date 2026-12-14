import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { statusTone } from '@/components/game-card';
import { ThemedText } from '@/components/themed-text';
import { Card, ErrorText, Icon, IconTile, ListItem, Pill, Screen, Section, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { formatDateTime, must, useLoad } from '@/lib/use-load';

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
  const { t, locale } = useI18n();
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
  const white = { color: '#fff' };
  const dim = { color: 'rgba(255,255,255,0.7)' };

  const side = (name: string, label: string) => (
    <View style={styles.side}>
      <TeamBadge name={name} size={60} />
      <ThemedText type="smallBold" style={[white, { textAlign: 'center' }]} numberOfLines={2}>
        {name}
      </ThemedText>
      <ThemedText type="small" style={dim}>
        {label}
      </ThemedText>
    </View>
  );

  return (
    <Screen>
      <ErrorText message={error} />
      {g ? (
        <>
          <Card tone="brand" style={{ paddingVertical: 24 }}>
            <View style={{ alignItems: 'center' }}>
              <View style={styles.pillOnBrand}>
                <Pill label={t(`gameStatus.${g.status}`)} tone={statusTone(g.status)} dot={g.status === 'live'} />
              </View>
            </View>
            <View style={styles.score}>
              {side(g.away?.name ?? '?', t('common.away'))}
              <ThemedText type="score" style={white}>
                {played ? `${g.away_score}–${g.home_score}` : t('common.vs')}
              </ThemedText>
              {side(g.home?.name ?? '?', t('common.home'))}
            </View>
            <View style={styles.when}>
              <Icon name="time-outline" size={16} color="rgba(255,255,255,0.7)" />
              <ThemedText type="small" style={dim}>
                {formatDateTime(g.scheduled_at, locale)}
              </ThemedText>
            </View>
          </Card>
          {g.venue ? (
            <Section title={t('game.venue')}>
              <ListItem leading={<IconTile name="location" tone="accent" />} title={g.venue.name} subtitle={g.venue.address ?? undefined} />
            </Section>
          ) : null}
          {g.competition ? (
            <Section title={t('game.seeCompetition')}>
              <ListItem href={`/competition/${g.competition.id}`} leading={<IconTile name="trophy" />} title={g.competition.name} />
            </Section>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  score: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  side: { flex: 1, alignItems: 'center', gap: 6 },
  when: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 6 },
  pillOnBrand: { backgroundColor: '#fff', borderRadius: 999 },
});
