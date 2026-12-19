import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { FollowButton } from '@/components/follow-button';
import { GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, EmptyState, ErrorText, ListItem, Screen, Section, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { clubRole, useAuth } from '@/lib/auth';
import { useFollows } from '@/lib/follows';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Club = {
  id: string;
  name: string;
  teams: { id: string; name: string; logo_url: string | null; archived_at: string | null; is_external: boolean }[];
  league_clubs: { status: string; league: { id: string; name: string } | null }[];
};

type Player = { id: string; first_name: string; last_name: string; photo_url: string | null; positions: string[]; archived_at: string | null };

// 公開俱樂部頁：一鍵追蹤整個俱樂部（＝它所有的球隊）、所屬聯盟、球隊（也可單隊追蹤）、球員名單、近期比賽；有管理角色的人多一個「管理」按鈕
export default function ClubScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const { roles } = useAuth();
  const role = clubRole(roles, id);
  const follows = useFollows();

  const { data, error } = useLoad(async () => {
    const club = await must<Club>(
      supabase
        .from('clubs')
        .select('id, name, teams(id, name, logo_url, archived_at, is_external), league_clubs(status, league:leagues(id, name))')
        .eq('id', id)
        .single(),
    );
    const teamIds = club.teams.filter((x) => !x.archived_at && !x.is_external).map((x) => x.id);
    const ids = teamIds.join(',');
    const [players, games] = await Promise.all([
      must<Player[]>(supabase.from('players').select('id, first_name, last_name, photo_url, positions, archived_at').eq('club_id', id).is('archived_at', null).order('last_name')),
      teamIds.length
        ? must<GameRow[]>(
            supabase.from('games').select(gameSelect).or(`home_team_id.in.(${ids}),away_team_id.in.(${ids})`).order('scheduled_at', { ascending: false }).limit(10),
          )
        : Promise.resolve([] as GameRow[]),
    ]);
    return { club, players, games };
  }, [id]);

  if (!data) return <Screen><ErrorText message={error} /></Screen>;
  const { club, players, games } = data;
  const teams = club.teams.filter((x) => !x.archived_at && !x.is_external);
  const followingAll = teams.length > 0 && teams.every((x) => follows.teams.has(x.id));
  const leagues = club.league_clubs.filter((l) => l.status === 'active' && l.league).map((l) => l.league!);

  return (
    <Screen
      hero={
        <Card tone="brand">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <TeamBadge name={club.name} size={56} />
            <View style={{ flex: 1, gap: 2 }}>
              <ThemedText type="subtitle" style={{ color: '#fff' }}>
                {club.name}
              </ThemedText>
              <ThemedText type="small" style={{ color: 'rgba(255,255,255,0.75)' }}>
                {[t('club.teams', { n: teams.length }), leagues.length ? leagues.map((l) => l.name).join(', ') : null].filter(Boolean).join(' · ')}
              </ThemedText>
            </View>
          </View>
          {teams.length ? (
            <Button
              variant="secondary"
              icon={followingAll ? 'star' : 'star-outline'}
              label={followingAll ? t('club.followingClub') : t('club.followClub')}
              onPress={() => follows.setTeams(teams.map((x) => x.id), !followingAll)}
            />
          ) : null}
          {role ? <Button icon="settings-outline" label={t('club.manage')} onPress={() => router.push(`/manage/club?id=${club.id}`)} /> : null}
        </Card>
      }>
      <ErrorText message={error} />
      {leagues.length ? (
        <Section title={t('club.leaguesTitle')}>
          {leagues.map((l) => (
            <ListItem
              key={l.id}
              href={`/league/${l.id}`}
              leading={<TeamBadge name={l.name} />}
              title={l.name}
            />
          ))}
        </Section>
      ) : null}
      <Section title={t('club.teamsTitle')}>
        {teams.length === 0 ? <EmptyState icon="people-outline" text={t('club.noTeams')} /> : null}
        {teams.map((x) => (
          <ListItem key={x.id} leading={<TeamBadge name={x.name} uri={x.logo_url} />} title={x.name} trailingAction trailing={<FollowButton kind="team" id={x.id} />} />
        ))}
      </Section>
      <Section title={t('club.players')}>
        {players.length === 0 ? <EmptyState icon="person-outline" text={t('club.noPlayers')} /> : null}
        {players.map((p) => {
          const name = `${p.first_name} ${p.last_name}`.trim();
          return (
            <ListItem
              key={p.id}
              href={`/player/${p.id}`}
              leading={<TeamBadge name={name} uri={p.photo_url} />}
              title={name}
              subtitle={p.positions.map((x) => t(`score.pos.${x}`)).join(' · ') || undefined}
            />
          );
        })}
      </Section>
      <Section title={t('club.games')}>
        {games.length === 0 ? <EmptyState icon="baseball-outline" text={t('club.noGames')} /> : null}
        {games.map((g) => (
          <GameCard key={g.id} game={g} />
        ))}
      </Section>
    </Screen>
  );
}
