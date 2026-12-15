import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DeleteButton } from '@/components/delete-button';
import { GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, Card, EmptyState, ErrorText, Field, Grow, ListItem, Row, Screen, Section, Segmented, TeamBadge } from '@/components/ui';
import { ScheduleImport } from '@/components/imports';
import { useI18n } from '@/i18n';
import { leagueRole, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { must, parseDateTime, useLoad } from '@/lib/use-load';

type Entry = { status: string; team: { id: string; name: string; club: { name: string } | null } | null };
type Data = {
  competition: { id: string; name: string; status: string; league_id: string; competition_entries: Entry[] };
  games: (GameRow & { home_team_id: string; away_team_id: string })[];
  venues: { id: string; name: string }[];
};

const competitionStatuses = ['draft', 'registration', 'active', 'finished'];
const gameStatuses = ['scheduled', 'live', 'final', 'postponed', 'cancelled'];

// 聯盟管理員：聯賽狀態、審核報名、排賽程、輸入比分
export default function ManageCompetitionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const { roles } = useAuth();
  const { data, error, reload } = useLoad(async (): Promise<Data> => {
    const competition = await must<Data['competition']>(
      supabase
        .from('competitions')
        .select('id, name, status, league_id, competition_entries(status, team:teams(id, name, club:clubs(name)))')
        .eq('id', id)
        .single(),
    );
    const [games, venues] = await Promise.all([
      must<Data['games']>(
        supabase.from('games').select(`${gameSelect}, home_team_id, away_team_id`).eq('competition_id', id).order('scheduled_at'),
      ),
      // 球場屬於各俱樂部：列出這個聯盟所有俱樂部的球場
      must<Data['venues']>(
        supabase.from('venues').select('id, name, club:clubs!inner(league_clubs!inner(league_id, status))').eq('club.league_clubs.league_id', competition.league_id).eq('club.league_clubs.status', 'active').order('name'),
      ),
    ]);
    return { competition, games, venues };
  }, [id]);

  const [actionError, setActionError] = useState<string | null>(null);
  const c = data?.competition;
  const role = leagueRole(roles, c?.league_id);
  const isOwner = role === 'owner';
  const pending = c?.competition_entries.filter((e) => e.status === 'pending' && e.team) ?? [];
  const approved = c?.competition_entries.filter((e) => e.status === 'approved' && e.team).map((e) => e.team!) ?? [];

  async function run(query: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await query;
    setActionError(error ? error.message : null);
    reload();
  }

  const setEntry = (teamId: string, status: string) =>
    run(supabase.from('competition_entries').update({ status }).eq('competition_id', c!.id).eq('team_id', teamId));

  return (
    <Screen title={c?.name ?? ''}>
      <ErrorText message={error ?? actionError} />
      {c ? (
        <>
          <Section title={t('manageCompetition.status')}>
            <Segmented
              wrap
              options={competitionStatuses.map((value) => ({ value, label: t(`competitionStatus.${value}`) }))}
              value={c.status}
              onChange={(status) => run(supabase.from('competitions').update({ status }).eq('id', c.id))}
            />
          </Section>

          {pending.length > 0 ? (
            <Section title={`${t('manageCompetition.pendingEntries')} · ${pending.length}`}>
              {pending.map((e) => (
                <Card key={e.team!.id}>
                  <Row gap={12}>
                    <TeamBadge name={e.team!.name} />
                    <Grow>
                      <ThemedText type="headline">{e.team!.name}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {e.team!.club?.name}
                      </ThemedText>
                    </Grow>
                  </Row>
                  <Row>
                    <Grow>
                      <Button icon="checkmark" label={t('common.approve')} onPress={() => setEntry(e.team!.id, 'approved')} />
                    </Grow>
                    <Grow>
                      <Button icon="close" label={t('common.reject')} variant="secondary" onPress={() => setEntry(e.team!.id, 'rejected')} />
                    </Grow>
                  </Row>
                </Card>
              ))}
            </Section>
          ) : null}

          <Section title={`${t('manageCompetition.teams')} · ${approved.length}`}>
            {approved.map((team) => (
              <ListItem
                key={team.id}
                leading={<TeamBadge name={team.name} />}
                title={team.name}
                subtitle={team.club?.name}
                trailingAction
                trailing={<DeleteButton label={t('common.remove')} onDelete={() => supabase.from('competition_entries').delete().eq('competition_id', c.id).eq('team_id', team.id)} onDone={reload} />}
              />
            ))}
          </Section>

          <Section title={t('manageCompetition.schedule')}>
            {data.games.map((g) => (
              <GameEditor key={g.id} game={g} onSaved={reload} canDelete={isOwner && !['live', 'final'].includes(g.status)} />
            ))}
            {approved.length >= 2 ? (
              <CreateGame competitionId={c.id} teams={approved} venues={data.venues} onDone={reload} />
            ) : (
              <EmptyState icon="calendar-outline" text={t('manageCompetition.needTwo')} />
            )}
            {approved.length >= 2 ? <ScheduleImport competitionId={c.id} teams={approved} venues={data.venues} onDone={reload} /> : null}
          </Section>

          {isOwner ? (
          <Section title={t('common.dangerZone')}>
            <DeleteButton
              compact={false}
              label={`${t('common.delete')} · ${c.name}`}
              warning={t('common.deleteCompetitionWarn')}
              onDelete={() => supabase.from('competitions').delete().eq('id', c.id)}
              onDone={() => router.back()}
            />
          </Section>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function CreateGame({
  competitionId,
  teams,
  venues,
  onDone,
}: {
  competitionId: string;
  teams: { id: string; name: string }[];
  venues: { id: string; name: string }[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [away, setAway] = useState<string | null>(null);
  const [home, setHome] = useState<string | null>(null);
  const [venue, setVenue] = useState<string | null>(null);
  const [when, setWhen] = useState('');
  const [error, setError] = useState<string | null>(null);
  const teamOptions = teams.map((team) => ({ value: team.id, label: team.name }));

  async function submit(close: () => void) {
    const date = parseDateTime(when);
    if (!date) return setError('errors.dateFormat');
    if (!home || !away || home === away) return setError('errors.twoTeams');
    const { error } = await supabase.from('games').insert({
      competition_id: competitionId,
      home_team_id: home,
      away_team_id: away,
      venue_id: venue,
      scheduled_at: date.toISOString(),
    });
    setError(error ? error.message : null);
    if (!error) {
      setWhen('');
      close();
      onDone();
    }
  }

  const label = (text: string) => (
    <ThemedText type="label" themeColor="textSecondary">
      {text}
    </ThemedText>
  );

  return (
    <AddPanel label={t('manageCompetition.newGame')}>
      {(close) => (
        <>
          {label(t('common.away'))}
          <Segmented wrap options={teamOptions} value={away} onChange={setAway} />
          {label(t('common.home'))}
          <Segmented wrap options={teamOptions} value={home} onChange={setHome} />
          {venues.length > 0 ? (
            <>
              {label(t('game.venue'))}
              <Segmented wrap options={venues.map((v) => ({ value: v.id, label: v.name }))} value={venue} onChange={setVenue} />
            </>
          ) : null}
          <Field label={t('manageCompetition.start')} value={when} onChangeText={setWhen} placeholder="2027-04-12 14:00" />
          <ErrorText message={error} />
          <Button icon="add" label={t('manageCompetition.create')} onPress={() => submit(close)} />
        </>
      )}
    </AddPanel>
  );
}

// 第 4 步會改成逐球記錄；在那之前，聯盟管理員可以直接輸入比分
function GameEditor({ game, onSaved, canDelete }: { game: GameRow; onSaved: () => void; canDelete: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [away, setAway] = useState(String(game.away_score));
  const [home, setHome] = useState(String(game.home_score));
  const [status, setStatus] = useState(game.status);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const { error } = await supabase
      .from('games')
      .update({ status, away_score: Number(away) || 0, home_score: Number(home) || 0 })
      .eq('id', game.id);
    setError(error ? error.message : null);
    if (!error) {
      setOpen(false);
      onSaved();
    }
  }

  return (
    <GameCard
      game={game}
      footer={
        open ? (
          <View style={{ gap: 10 }}>
            <Row>
              <Grow>
                <Field
                  label={t('manageCompetition.runs', { team: game.away?.name ?? t('common.away') })}
                  value={away}
                  onChangeText={setAway}
                  keyboardType="number-pad"
                />
              </Grow>
              <Grow>
                <Field
                  label={t('manageCompetition.runs', { team: game.home?.name ?? t('common.home') })}
                  value={home}
                  onChangeText={setHome}
                  keyboardType="number-pad"
                />
              </Grow>
            </Row>
            <Segmented wrap options={gameStatuses.map((value) => ({ value, label: t(`gameStatus.${value}`) }))} value={status} onChange={setStatus} />
            <ErrorText message={error} />
            <Row>
              <Grow>
                <Button label={t('common.cancel')} variant="secondary" onPress={() => setOpen(false)} />
              </Grow>
              <Grow>
                <Button label={t('common.save')} onPress={save} />
              </Grow>
            </Row>
            {canDelete ? <DeleteButton compact={false} onDelete={() => supabase.from('games').delete().eq('id', game.id)} onDone={onSaved} /> : null}
          </View>
        ) : (
          <Button compact icon="create-outline" label={t('manageCompetition.editScore')} variant="secondary" onPress={() => setOpen(true)} />
        )
      }
    />
  );
}
