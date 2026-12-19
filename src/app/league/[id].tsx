import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, EmptyState, ErrorText, IconTile, ListItem, Pill, Screen, Section, TeamBadge } from '@/components/ui';
import { FollowButton } from '@/components/follow-button';
import { competitionTone } from '@/components/game-card';
import { useI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type League = {
  id: string;
  name: string;
  country: string | null;
  competitions: { id: string; name: string; level: string | null; season: string; status: string }[];
  league_clubs: { status: string; club: { id: string; name: string; archived_at: string | null } | null }[];
};

export default function LeagueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const { data, error } = useLoad(
    () =>
      must<League>(
        supabase
          .from('leagues')
          .select('id, name, country, competitions(id, name, level, season, status), league_clubs(status, club:clubs(id, name, archived_at))')
          .eq('id', id)
          .single(),
      ),
    [id],
  );

  const clubs = data?.league_clubs.filter((c) => c.status === 'active' && c.club && !c.club.archived_at) ?? [];
  const competitions = [...(data?.competitions ?? [])].sort((a, b) => b.season.localeCompare(a.season));

  return (
    <Screen
      hero={
        data ? (
          <Card tone="brand">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <TeamBadge name={data.name} size={56} />
              <View style={{ flex: 1, gap: 2 }}>
                <ThemedText type="subtitle" style={{ color: '#fff' }}>
                  {data.name}
                </ThemedText>
                <ThemedText type="small" style={{ color: 'rgba(255,255,255,0.75)' }}>
                  {[data.country, t('explore.competitions', { n: competitions.length }), `${clubs.length} ${t('league.clubs')}`]
                    .filter(Boolean)
                    .join(' · ')}
                </ThemedText>
              </View>
              <FollowButton kind="league" id={data.id} light size={26} />
            </View>
          </Card>
        ) : null
      }>
      <ErrorText message={error} />
      <Section title={t('league.competitions')}>
        {data && competitions.length === 0 && <EmptyState icon="trophy-outline" text={t('league.noCompetitions')} />}
        {competitions.map((c) => (
          <ListItem
            key={c.id}
            href={`/competition/${c.id}`}
            leading={<IconTile name="trophy" />}
            title={c.name}
            subtitle={[c.level, c.season].filter(Boolean).join(' · ')}
            trailing={<Pill label={t(`competitionStatus.${c.status}`)} tone={competitionTone(c.status)} />}
          />
        ))}
      </Section>
      <Section title={t('league.clubs')}>
        {clubs.map((c) => (
          <ListItem key={c.club!.id} href={`/club/${c.club!.id}`} leading={<TeamBadge name={c.club!.name} />} title={c.club!.name} />
        ))}
      </Section>
    </Screen>
  );
}
