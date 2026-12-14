import { ErrorText, EmptyState, ListItem, Screen, Section, TeamBadge } from '@/components/ui';
import { GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { useI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type LeagueRow = { id: string; name: string; country: string | null; competitions: { id: string }[] };

// 探索：不需登入即可瀏覽公開聯盟與近期比賽
export default function ExploreScreen() {
  const { t } = useI18n();
  const { data, error } = useLoad(async () => {
    const [leagues, games] = await Promise.all([
      must<LeagueRow[]>(supabase.from('leagues').select('id, name, country, competitions(id)').eq('is_public', true).order('name')),
      must<GameRow[]>(
        supabase
          .from('games')
          .select(gameSelect)
          .in('status', ['live', 'scheduled', 'final'])
          .gte('scheduled_at', new Date(Date.now() - 3 * 86400 * 1000).toISOString())
          .order('scheduled_at')
          .limit(4),
      ),
    ]);
    return { leagues, games };
  });

  return (
    <Screen tab title={t('explore.title')} subtitle={t('explore.subtitle')}>
      <ErrorText message={error} />
      {data && data.games.length > 0 ? (
        <Section title={t('explore.games')}>
          {data.games.map((g) => (
            <GameCard key={g.id} game={g} />
          ))}
        </Section>
      ) : null}
      <Section title={t('explore.leagues')}>
        {data?.leagues.length === 0 && <EmptyState icon="trophy-outline" text={t('explore.empty')} />}
        {data?.leagues.map((l) => (
          <ListItem
            key={l.id}
            href={`/league/${l.id}`}
            leading={<TeamBadge name={l.name} size={44} />}
            title={l.name}
            subtitle={[l.country, t('explore.competitions', { n: l.competitions.length })].filter(Boolean).join(' · ')}
          />
        ))}
      </Section>
    </Screen>
  );
}
