import { useState } from 'react';

import { gameSelect } from '@/components/game-card';
import { LiveGames } from '@/components/live-games';
import { ProfileButton } from '@/components/profile-button';
import { StandingsTable, type ScoredGame } from '@/components/standings';
import { EmptyState, ErrorText, ListItem, Screen, Section, Segmented, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useCompetitions } from '@/lib/competitions';
import { useLeagueScope } from '@/lib/league-scope';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Entry = { status: string; team: { id: string; name: string; logo_url: string | null } | null };

// Home（由上往下）：聯盟切換 → 即時比賽 → 聯盟排名表 → 所有聯盟。只放公開資訊，每個人看到的都一樣（個人的「我的下一場」在 Club 分頁）
export default function HomeScreen() {
  const { t } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  // 聯盟切換與 Games、Stats 分頁共用：在這裡切換，其他分頁也跟著換
  const { leagues, shownLeagues, switchable, league, pickLeague: setPickedLeague } = useLeagueScope();

  const { data: allCompetitions, error } = useCompetitions();
  const competitions = league ? allCompetitions?.filter((c) => c.league_id === league.id) : allCompetitions;
  const current = competitions?.find((c) => c.id === picked) ?? competitions?.[0];

  const { data: table } = useLoad(async () => {
    if (!current) return null;
    const [entries, games] = await Promise.all([
      must<Entry[]>(supabase.from('competition_entries').select('status, team:teams(id, name, logo_url)').eq('competition_id', current.id)),
      must<ScoredGame[]>(supabase.from('games').select(`${gameSelect}, home_team_id, away_team_id`).eq('competition_id', current.id)),
    ]);
    return { teams: entries.filter((e) => e.status === 'approved' && e.team).map((e) => e.team!), games };
  }, [current?.id]);

  return (
    <Screen tab title={t('home.title')} subtitle={t('explore.subtitle')} headerRight={<ProfileButton />}>
      <ErrorText message={error} />
      {switchable ? (
        <Segmented scroll options={shownLeagues.map((l) => ({ value: l.id, label: l.name }))} value={league?.id ?? null} onChange={setPickedLeague} />
      ) : null}
      <Section title={t('home.live')}>
        <LiveGames leagueId={league?.id} />
      </Section>

      <Section title={current ? [t('home.standings'), current.league?.name, current.season].filter(Boolean).join(' · ') : t('home.standings')}>
        {competitions?.length === 0 ? <EmptyState icon="podium-outline" text={t(league ? 'league.noCompetitions' : 'stats.empty')} /> : null}
        {competitions && competitions.length > 1 ? (
          <Segmented wrap options={competitions.map((c) => ({ value: c.id, label: c.name }))} value={current?.id ?? null} onChange={setPicked} />
        ) : null}
        {table ? <StandingsTable teams={table.teams} games={table.games} follow={false} /> : null}
      </Section>

      <Section title={t('home.leagues')}>
        {leagues?.length === 0 && <EmptyState icon="trophy-outline" text={t('explore.empty')} />}
        {shownLeagues.map((l) => (
          <ListItem key={l.id} href={`/league/${l.id}`} leading={<TeamBadge name={l.name} size={44} />} title={l.name} />
        ))}
      </Section>

    </Screen>
  );
}
