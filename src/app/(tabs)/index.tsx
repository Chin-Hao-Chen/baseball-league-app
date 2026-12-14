import { FollowButton } from '@/components/follow-button';
import { GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { MyGames } from '@/components/my-games';
import { ProfileButton } from '@/components/profile-button';
import { EmptyState, ErrorText, ListItem, Screen, Section, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useFollows } from '@/lib/follows';
import { myGamesFilter } from '@/lib/my-filter';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type LeagueRow = { id: string; name: string; country: string | null; competitions: { id: string }[] };

// Home：我的下一場（可回覆出勤）、追蹤中的比賽（或最新比賽）、聯盟
export default function HomeScreen() {
  const { t } = useI18n();
  const { roles } = useAuth();
  const follows = useFollows();
  const hasPeople = Boolean(roles.player) || roles.children.length > 0;
  const followKey = [...follows.leagues, ...follows.teams].sort().join(',');

  const { data, error } = useLoad(async () => {
    const following = follows.leagues.size + follows.teams.size > 0;
    const filter = following ? await myGamesFilter({ ...roles, player: null, children: [] }, follows) : null;
    let query = supabase
      .from('games')
      .select(gameSelect)
      .in('status', ['live', 'scheduled', 'final'])
      .gte('scheduled_at', new Date(Date.now() - 7 * 86400 * 1000).toISOString())
      .order('scheduled_at')
      .limit(following ? 8 : 4);
    if (filter) query = query.or(filter);
    const [leagues, games] = await Promise.all([
      must<LeagueRow[]>(supabase.from('leagues').select('id, name, country, competitions(id)').order('name')),
      must<GameRow[]>(query),
    ]);
    return { leagues, games, following };
  }, [followKey]);

  return (
    <Screen tab title={t('home.title')} subtitle={t('explore.subtitle')} headerRight={<ProfileButton />}>
      <ErrorText message={error} />
      {hasPeople ? (
        <Section title={t('home.myNext')}>
          <MyGames limit={3} />
        </Section>
      ) : null}
      {data ? (
        <Section title={data.following ? t('home.following') : t('home.latest')}>
          {data.games.length === 0 ? <EmptyState icon="baseball-outline" text={t('games.empty')} /> : null}
          {data.games.map((g) => (
            <GameCard key={g.id} game={g} />
          ))}
          {!data.following ? <EmptyState icon="star-outline" text={t('home.followHint')} /> : null}
        </Section>
      ) : null}
      <Section title={t('home.leagues')}>
        {data?.leagues.length === 0 && <EmptyState icon="trophy-outline" text={t('explore.empty')} />}
        {data?.leagues.map((l) => (
          <ListItem
            key={l.id}
            href={`/league/${l.id}`}
            leading={<TeamBadge name={l.name} size={44} />}
            title={l.name}
            subtitle={[l.country, t('explore.competitions', { n: l.competitions.length })].filter(Boolean).join(' · ')}
            trailingAction
            trailing={<FollowButton kind="league" id={l.id} />}
          />
        ))}
      </Section>
    </Screen>
  );
}
