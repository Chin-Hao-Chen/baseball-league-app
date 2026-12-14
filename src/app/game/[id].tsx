import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { FollowButton } from '@/components/follow-button';
import { GameAttendance } from '@/components/game-attendance';
import { statusTone } from '@/components/game-card';
import { CountDots, Diamond, LineScore } from '@/components/scoring/board';
import { PlayLog } from '@/components/scoring/play-log';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Icon, IconTile, ListItem, Pill, Screen, Section, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { playerLabel, useGameFeed } from '@/lib/scoring/data';
import { battingSide, currentBatter, fieldingSide, pitcherOf, snapshot } from '@/lib/scoring/engine';
import { supabase } from '@/lib/supabase';
import { formatDateTime, must, useLoad } from '@/lib/use-load';

type Game = {
  id: string;
  scheduled_at: string;
  status: string;
  home_score: number;
  away_score: number;
  home_team_id: string;
  away_team_id: string;
  competition: { id: string; name: string; league_id: string } | null;
  venue: { name: string; address: string | null } | null;
  home: { name: string; club_id: string; logo_url: string | null } | null;
  away: { name: string; club_id: string; logo_url: string | null } | null;
};

// 比賽頁：比分、即時比分表與比賽紀錄（記分員同步後即時更新）、出勤、場地
export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const { roles } = useAuth();
  const feed = useGameFeed(id);
  const { data: loaded, error } = useLoad(
    () =>
      must<Game>(
        supabase
          .from('games')
          .select(
            'id, scheduled_at, status, home_score, away_score, home_team_id, away_team_id, competition:competitions(id, name, league_id), venue:venues(name, address), home:teams!games_home_team_id_fkey(name, club_id, logo_url), away:teams!games_away_team_id_fkey(name, club_id, logo_url)',
          )
          .eq('id', id)
          .single(),
      ),
    [id],
  );

  // 即時更新的比分與狀態以 feed 為準
  const g = loaded && feed.ctx ? { ...loaded, status: feed.ctx.game.status, home_score: feed.ctx.game.home_score, away_score: feed.ctx.game.away_score } : loaded;
  const played = g && (g.status === 'final' || g.status === 'live');
  const canScore =
    !!g &&
    (g.status === 'scheduled' || g.status === 'live') &&
    ((!!roles.league && roles.league.id === g.competition?.league_id) || (!!roles.club && (roles.club.id === g.home?.club_id || roles.club.id === g.away?.club_id)));
  const st = feed.state;
  const fctx = feed.ctx;
  const white = { color: '#fff' };
  const dim = { color: 'rgba(255,255,255,0.7)' };

  const side = (name: string, label: string, teamId: string, logo?: string | null) => (
    <View style={styles.side}>
      <View>
        <TeamBadge name={name} size={60} uri={logo} />
        <View style={styles.star}>
          <FollowButton kind="team" id={teamId} size={18} />
        </View>
      </View>
      <ThemedText type="smallBold" style={[white, { textAlign: 'center' }]} numberOfLines={2}>
        {name}
      </ThemedText>
      <ThemedText type="small" style={dim}>
        {label}
      </ThemedText>
    </View>
  );

  return (
    <Screen>
      <ErrorText message={error} />
      {g ? (
        <>
          <Card tone="brand" style={{ paddingVertical: 24 }}>
            <View style={{ alignItems: 'center' }}>
              <View style={styles.pillOnBrand}>
                <Pill label={t(`gameStatus.${g.status}`)} tone={statusTone(g.status)} dot={g.status === 'live'} />
              </View>
            </View>
            <View style={styles.score}>
              {side(g.away?.name ?? '?', t('common.away'), g.away_team_id, g.away?.logo_url)}
              <ThemedText type="score" style={white}>
                {played ? `${g.away_score}–${g.home_score}` : t('common.vs')}
              </ThemedText>
              {side(g.home?.name ?? '?', t('common.home'), g.home_team_id, g.home?.logo_url)}
            </View>
            <View style={styles.when}>
              <Icon name="time-outline" size={16} color="rgba(255,255,255,0.7)" />
              <ThemedText type="small" style={dim}>
                {formatDateTime(g.scheduled_at, locale)}
              </ThemedText>
            </View>
          </Card>
          {canScore ? (
            <Button label={g.status === 'live' ? t('score.resume') : t('score.start')} icon="create-outline" onPress={() => router.push(`/score/${g.id}`)} />
          ) : null}
          {st && fctx ? (
            <Section title={g.status === 'live' ? t('score.liveTitle') : t('score.log')}>
              <LineScore
                names={[fctx.game.away?.name ?? '?', fctx.game.home?.name ?? '?']}
                snap={snapshot(st)}
                score={st.score}
                innings={st.innings}
                final={g.status === 'final'}
              />
              {g.status === 'live' && !st.over ? (
                <Card style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' }}>
                    <CountDots balls={st.balls} strikes={st.strikes} outs={st.outs} />
                    <Diamond size={100} bases={st.bases.map((b) => b !== null)} />
                  </View>
                  <ThemedText type="small" themeColor="textSecondary">
                    {t(st.top ? 'score.top' : 'score.bottom', { n: st.inning })}
                  </ThemedText>
                  <ThemedText type="smallBold">
                    {t('score.atBat')}: {playerLabel(fctx.players, currentBatter(st))} · {t('score.pitching')}: {playerLabel(fctx.players, pitcherOf(st, fieldingSide(st)))}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {(battingSide(st) === 0 ? fctx.game.away?.name : fctx.game.home?.name) ?? ''}
                  </ThemedText>
                </Card>
              ) : null}
              <PlayLog log={st.log} players={fctx.players} limit={30} />
            </Section>
          ) : null}
          <GameAttendance gameId={g.id} homeTeamId={g.home_team_id} awayTeamId={g.away_team_id} />
          {g.venue ? (
            <Section title={t('game.venue')}>
              <ListItem leading={<IconTile name="location" tone="accent" />} title={g.venue.name} subtitle={g.venue.address ?? undefined} />
            </Section>
          ) : null}
          {g.competition ? (
            <Section title={t('game.seeCompetition')}>
              <ListItem href={`/competition/${g.competition.id}`} leading={<IconTile name="trophy" />} title={g.competition.name} />
            </Section>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  score: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  side: { flex: 1, alignItems: 'center', gap: 6 },
  when: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 6 },
  star: { position: 'absolute', right: -8, bottom: -4, backgroundColor: '#fff', borderRadius: 14, padding: 3 },
  pillOnBrand: { backgroundColor: '#fff', borderRadius: 999 },
});
