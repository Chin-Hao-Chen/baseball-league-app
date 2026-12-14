import { useState } from 'react';

import { gameSelect } from '@/components/game-card';
import { Leaders } from '@/components/leaders';
import { ProfileButton } from '@/components/profile-button';
import { StandingsTable, type ScoredGame } from '@/components/standings';
import { EmptyState, ErrorText, IconTile, ListItem, Screen, Section, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useFollows } from '@/lib/follows';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Competition = { id: string; name: string; season: string; status: string; league_id: string; league: { name: string } | null };
type Entry = { status: string; team: { id: string; name: string; logo_url: string | null } | null };

const statusOrder: Record<string, number> = { active: 0, registration: 1, finished: 2, draft: 3 };

// Stats：各聯賽排名（第 4 步之後加入球員數據）
export default function StatsScreen() {
  const { t } = useI18n();
  const follows = useFollows();
  const [picked, setPicked] = useState<string | null>(null);

  const { data: competitions, error } = useLoad(async () => {
    const rows = await must<Competition[]>(supabase.from('competitions').select('id, name, season, status, league_id, league:leagues(name)'));
    // 追蹤中的聯盟優先，其次進行中的聯賽、球季新的在前
    return rows.sort(
      (a, b) =>
        Number(follows.leagues.has(b.league_id)) - Number(follows.leagues.has(a.league_id)) ||
        (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9) ||
        b.season.localeCompare(a.season),
    );
  }, [[...follows.leagues].join(',')]);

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
    <Screen tab title={t('stats.title')} subtitle={t('stats.subtitle')} headerRight={<ProfileButton />}>
      <ErrorText message={error} />
      {competitions?.length === 0 ? <EmptyState icon="podium-outline" text={t('stats.empty')} /> : null}
      {competitions && competitions.length > 1 ? (
        <Segmented
          wrap
          options={competitions.map((c) => ({ value: c.id, label: c.name }))}
          value={current?.id ?? null}
          onChange={setPicked}
        />
      ) : null}
      {current ? (
        <Section title={[current.league?.name, current.season].filter(Boolean).join(' · ')}>
          {table ? <StandingsTable teams={table.teams} games={table.games} /> : null}
          <ListItem href={`/competition/${current.id}`} leading={<IconTile name="calendar" />} title={current.name} subtitle={t('game.seeCompetition')} />
        </Section>
      ) : null}
      {current ? (
        <Section title={t('leaders.title')}>
          <Leaders competitionId={current.id} />
        </Section>
      ) : null}
    </Screen>
  );
}
