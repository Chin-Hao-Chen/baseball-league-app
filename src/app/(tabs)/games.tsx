import { useState } from 'react';

import { GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { LeagueSwitcher } from '@/components/league-switcher';
import { ProfileButton } from '@/components/profile-button';
import { EmptyState, ErrorText, Screen, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useFollows } from '@/lib/follows';
import { useLeagueScope } from '@/lib/league-scope';
import { myGamesFilter } from '@/lib/my-filter';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Scope = 'mine' | 'all';
type When = 'upcoming' | 'results';

// Game：賽程與賽果；「我的」＝我和孩子的球隊、追蹤的球隊與聯盟。頂部的聯盟切換與 Home、Stats 連動，選了聯盟時只看該聯盟的比賽
export default function GamesScreen() {
  const { t } = useI18n();
  const { session, roles } = useAuth();
  const follows = useFollows();
  const { league } = useLeagueScope();
  const [scope, setScope] = useState<Scope>(session ? 'mine' : 'all');
  const [when, setWhen] = useState<When>('upcoming');
  const key = [scope, when, league?.id ?? '', ...roles.players.map((p) => p.id), ...roles.children.map((c) => c.id), ...follows.leagues, ...follows.teams].join(',');

  const { data, error } = useLoad(async () => {
    // 選了聯盟時用 inner join 只取該聯盟聯賽的比賽（友誼賽不屬於任何聯盟，不會出現）
    let query = league
      ? supabase.from('games').select(`${gameSelect}, competition:competitions!inner(league_id)`).eq('competition.league_id', league.id).limit(50)
      : supabase.from('games').select(gameSelect).limit(50);
    if (when === 'upcoming') {
      query = query
        .in('status', ['scheduled', 'live', 'postponed'])
        .gte('scheduled_at', new Date(Date.now() - 6 * 3600 * 1000).toISOString())
        .order('scheduled_at');
    } else {
      query = query.eq('status', 'final').order('scheduled_at', { ascending: false });
    }
    if (scope === 'mine') {
      const filter = await myGamesFilter(roles, follows);
      if (!filter) return [];
      query = query.or(filter);
    }
    return must<GameRow[]>(query);
  }, [key]);

  return (
    <Screen tab title={t('games.title')} headerRight={<ProfileButton />}>
      <LeagueSwitcher />
      {session ? (
        <Segmented
          options={[
            { value: 'mine', label: t('games.mine') },
            { value: 'all', label: t('games.all') },
          ]}
          value={scope}
          onChange={setScope}
        />
      ) : null}
      <Segmented
        options={[
          { value: 'upcoming', label: t('games.upcoming') },
          { value: 'results', label: t('games.results') },
        ]}
        value={when}
        onChange={setWhen}
      />
      <ErrorText message={error} />
      {data?.length === 0 ? (
        <EmptyState icon="baseball-outline" text={scope === 'mine' ? t('games.emptyMine') : t('games.empty')} />
      ) : null}
      {data?.map((g) => (
        <GameCard key={g.id} game={g} />
      ))}
    </Screen>
  );
}
