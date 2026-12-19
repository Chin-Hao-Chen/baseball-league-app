import { useState } from 'react';

import { GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { LeagueSwitcher } from '@/components/league-switcher';
import { ProfileButton } from '@/components/profile-button';
import { EmptyState, ErrorText, Screen, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useLeagueScope } from '@/lib/league-scope';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type When = 'upcoming' | 'results';

// Games：公開的賽程與賽果，每個人看到的都一樣。頂部的聯盟切換與 Home、Stats 連動，選了聯盟時只看該聯盟的比賽
export default function GamesScreen() {
  const { t } = useI18n();
  const { league } = useLeagueScope();
  const [when, setWhen] = useState<When>('upcoming');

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
    return must<GameRow[]>(query);
  }, [when, league?.id ?? '']);

  return (
    <Screen tab title={t('games.title')} headerRight={<ProfileButton />}>
      <LeagueSwitcher />
      <Segmented
        options={[
          { value: 'upcoming', label: t('games.upcoming') },
          { value: 'results', label: t('games.results') },
        ]}
        value={when}
        onChange={setWhen}
      />
      <ErrorText message={error} />
      {data?.length === 0 ? <EmptyState icon="baseball-outline" text={t('games.empty')} /> : null}
      {data?.map((g) => (
        <GameCard key={g.id} game={g} />
      ))}
    </Screen>
  );
}
