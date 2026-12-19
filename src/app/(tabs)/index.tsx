import { useState } from 'react';

import { FollowButton } from '@/components/follow-button';
import { gameSelect } from '@/components/game-card';
import { LiveGames } from '@/components/live-games';
import { MyGames } from '@/components/my-games';
import { ProfileButton } from '@/components/profile-button';
import { StandingsTable, type ScoredGame } from '@/components/standings';
import { EmptyState, ErrorText, ListItem, Screen, Section, Segmented, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useCompetitions } from '@/lib/competitions';
import { useFollows } from '@/lib/follows';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type LeagueRow = { id: string; name: string };
type Entry = { status: string; team: { id: string; name: string; logo_url: string | null } | null };

// Home（由上往下）：即時比賽 → 聯盟排名表 → 觀看的聯盟（追蹤多個聯盟時，頂部可切換聯盟）；球員與家長最後再加上「我的下一場」可回覆出勤
export default function HomeScreen() {
  const { t } = useI18n();
  const { roles } = useAuth();
  const follows = useFollows();
  const hasPeople = Boolean(roles.player) || roles.children.length > 0;
  const [picked, setPicked] = useState<string | null>(null);
  const [pickedLeague, setPickedLeague] = useState<string | null>(null);

  const { data: leagues } = useLoad(
    () => must<LeagueRow[]>(supabase.from('leagues').select('id, name').order('name')),
    [],
  );
  // 有追蹤聯盟時只列追蹤的；還沒追蹤任何聯盟時列出全部，方便點 ☆ 追蹤
  const followingLeagues = leagues?.filter((l) => follows.leagues.has(l.id)) ?? [];
  const shownLeagues = followingLeagues.length ? followingLeagues : (leagues ?? []);
  // 有兩個以上聯盟可看時（追蹤的聯盟，或還沒追蹤時的全部聯盟），即時比賽與排名表用同一個聯盟切換
  const switchable = shownLeagues.length > 1;
  const league = switchable ? (shownLeagues.find((l) => l.id === pickedLeague) ?? shownLeagues[0]) : null;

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
        {table ? <StandingsTable teams={table.teams} games={table.games} /> : null}
      </Section>

      <Section title={followingLeagues.length ? t('home.watchedLeagues') : t('home.leagues')}>
        {leagues?.length === 0 && <EmptyState icon="trophy-outline" text={t('explore.empty')} />}
        {shownLeagues.map((l) => (
          <ListItem
            key={l.id}
            href={`/league/${l.id}`}
            leading={<TeamBadge name={l.name} size={44} />}
            title={l.name}
            trailingAction
            trailing={<FollowButton kind="league" id={l.id} />}
          />
        ))}
        {leagues && leagues.length > 0 && !followingLeagues.length ? <EmptyState icon="star-outline" text={t('home.followHint')} /> : null}
      </Section>

      {hasPeople ? (
        <Section title={t('home.myNext')}>
          <MyGames limit={3} />
        </Section>
      ) : null}
    </Screen>
  );
}
