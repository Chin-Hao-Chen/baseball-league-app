import { useState } from 'react';

import { Leaders } from '@/components/leaders';
import { LeagueSwitcher } from '@/components/league-switcher';
import { ProfileButton } from '@/components/profile-button';
import { EmptyState, ErrorText, IconTile, ListItem, Screen, Section, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useCompetitions } from '@/lib/competitions';
import { useLeagueScope } from '@/lib/league-scope';

// Stats：各聯賽的球員數據排行（排名表在 Home）；頂部的聯盟切換與 Home、Games 連動
export default function StatsScreen() {
  const { t } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  const { league } = useLeagueScope();
  const { data: allCompetitions, error } = useCompetitions();
  const competitions = league ? allCompetitions?.filter((c) => c.league_id === league.id) : allCompetitions;

  const current = competitions?.find((c) => c.id === picked) ?? competitions?.[0];

  return (
    <Screen tab title={t('stats.title')} subtitle={t('stats.subtitle')} headerRight={<ProfileButton />}>
      <ErrorText message={error} />
      <LeagueSwitcher />
      {competitions?.length === 0 ? <EmptyState icon="podium-outline" text={t(league ? 'league.noCompetitions' : 'stats.empty')} /> : null}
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
