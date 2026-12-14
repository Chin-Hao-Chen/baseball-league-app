import { useLocalSearchParams } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { LinkRow, SectionTitle } from '@/components/rows';
import { ErrorText, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { competitionStatusLabel, must, useLoad } from '@/lib/use-load';

type League = {
  id: string;
  name: string;
  country: string | null;
  competitions: { id: string; name: string; level: string | null; season: string; status: string }[];
  league_clubs: { status: string; club: { id: string; name: string } | null }[];
};

export default function LeagueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useLoad(
    () =>
      must<League>(
        supabase
          .from('leagues')
          .select('id, name, country, competitions(id, name, level, season, status), league_clubs(status, club:clubs(id, name))')
          .eq('id', id)
          .single(),
      ),
    [id],
  );

  const clubs = data?.league_clubs.filter((c) => c.status === 'active' && c.club) ?? [];
  const competitions = [...(data?.competitions ?? [])].sort((a, b) => b.season.localeCompare(a.season));

  return (
    <Screen title={data?.name ?? ''}>
      <ErrorText message={error} />
      {data?.country ? <ThemedText themeColor="textSecondary">{data.country}</ThemedText> : null}
      <SectionTitle>聯賽</SectionTitle>
      {competitions.length === 0 && <ThemedText themeColor="textSecondary">還沒有聯賽。</ThemedText>}
      {competitions.map((c) => (
        <LinkRow
          key={c.id}
          href={`/competition/${c.id}`}
          title={c.name}
          subtitle={[c.level, c.season, competitionStatusLabel[c.status]].filter(Boolean).join(' · ')}
        />
      ))}
      <SectionTitle>俱樂部（{clubs.length}）</SectionTitle>
      {clubs.map((c) => (
        <ThemedText key={c.club!.id}>{c.club!.name}</ThemedText>
      ))}
    </Screen>
  );
}
