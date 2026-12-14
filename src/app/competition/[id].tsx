import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { competitionTone, GameCard, gameSelect } from '@/components/game-card';
import { StandingsTable, type ScoredGame } from '@/components/standings';
import { EmptyState, ErrorText, Pill, Screen, Segmented } from '@/components/ui';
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
  competition_entries: { status: string; team: { id: string; name: string; logo_url: string | null; club: { name: string } | null } | null }[];
};

type Tab = 'standings' | 'schedule' | 'results';

export default function CompetitionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('standings');
  const { data, error } = useLoad(
    async () => {
      const [competition, games] = await Promise.all([
        must<Competition>(
          supabase
            .from('competitions')
            .select('id, name, level, season, status, league:leagues(name), competition_entries(status, team:teams(id, name, logo_url, club:clubs(name)))')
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

      {tab === 'standings' && data ? <StandingsTable teams={teams} games={data.games} /> : null}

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

