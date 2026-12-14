import { useState } from 'react';

import { competitionTone } from '@/components/game-card';
import { ThemedText } from '@/components/themed-text';
import {
  AddPanel,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Grow,
  IconTile,
  ListItem,
  Pill,
  Row,
  Screen,
  Section,
  Segmented,
  TeamBadge,
} from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Player = {
  id: string;
  first_name: string;
  last_name: string;
  user_id: string | null;
  player_private: { claim_code: string | null; email: string | null; guardian_email: string | null } | null;
  team_rosters: { team_id: string }[];
};

type ClubData = {
  club: {
    id: string;
    name: string;
    teams: { id: string; name: string }[];
    league_invitations: { id: string; status: string; league: { name: string } | null }[];
    league_clubs: { status: string; league: { id: string; name: string } | null }[];
  };
  players: Player[];
  openCompetitions: { id: string; name: string; level: string | null; season: string; league_id: string }[];
  entries: { competition_id: string; team_id: string; status: string }[];
  transfers: {
    id: string;
    from_club: { name: string } | null;
    player: { first_name: string; last_name: string } | null;
  }[];
};

const entryTone = { pending: 'warning', approved: 'success', rejected: 'accent' } as const;

// 俱樂部管理：聯盟邀請、球隊、球員、報名聯賽、轉會
export default function ManageClubScreen() {
  const { roles } = useAuth();
  const { t } = useI18n();
  const clubId = roles.club?.id ?? '';
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, error, reload } = useLoad(async (): Promise<ClubData> => {
    const club = await must<ClubData['club']>(
      supabase
        .from('clubs')
        .select('id, name, teams(id, name), league_invitations(id, status, league:leagues(name)), league_clubs(status, league:leagues(id, name))')
        .eq('id', clubId)
        .single(),
    );
    const leagueIds = club.league_clubs.filter((l) => l.status === 'active' && l.league).map((l) => l.league!.id);
    const teamIds = club.teams.map((team) => team.id);
    const [players, openCompetitions, entries, transfers] = await Promise.all([
      must<Player[]>(
        supabase
          .from('players')
          .select('id, first_name, last_name, user_id, player_private(claim_code, email, guardian_email), team_rosters(team_id)')
          .eq('club_id', clubId)
          .order('last_name'),
      ),
      leagueIds.length
        ? must<ClubData['openCompetitions']>(
            supabase.from('competitions').select('id, name, level, season, league_id').in('league_id', leagueIds).eq('status', 'registration'),
          )
        : Promise.resolve([]),
      teamIds.length
        ? must<ClubData['entries']>(supabase.from('competition_entries').select('competition_id, team_id, status').in('team_id', teamIds))
        : Promise.resolve([]),
      must<ClubData['transfers']>(
        supabase
          .from('club_transfer_requests')
          .select('id, from_club:clubs!club_transfer_requests_from_club_id_fkey(name), player:players(first_name, last_name)')
          .eq('to_club_id', clubId)
          .eq('status', 'pending'),
      ),
    ]);
    return { club, players, openCompetitions, entries, transfers };
  }, [clubId]);

  async function run(query: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await query;
    setActionError(error ? error.message : null);
    reload();
  }

  if (!clubId) {
    return (
      <Screen title={t('manage.myClub')}>
        <EmptyState icon="shield-outline" text={t('manage.noClub')} />
      </Screen>
    );
  }

  const club = data?.club;
  const invitations = club?.league_invitations.filter((i) => i.status === 'pending') ?? [];
  const leagues = club?.league_clubs.filter((l) => l.status === 'active' && l.league) ?? [];
  const unassigned = data?.players.filter((p) => p.team_rosters.length === 0) ?? [];

  const decide = (approve: () => void, reject: () => void, approveLabel: string) => (
    <Row>
      <Grow>
        <Button icon="checkmark" label={approveLabel} onPress={approve} />
      </Grow>
      <Grow>
        <Button icon="close" label={t('common.decline')} variant="secondary" onPress={reject} />
      </Grow>
    </Row>
  );

  return (
    <Screen title={club?.name ?? ''} subtitle={t('manage.myClub')}>
      <ErrorText message={error ?? actionError} />

      {invitations.length > 0 && (
        <Section title={t('manageClub.invitations')}>
          {invitations.map((i) => (
            <Card key={i.id}>
              <Row gap={12}>
                <IconTile name="mail-unread" tone="accent" />
                <Grow>
                  <ThemedText type="headline">{t('manageClub.invitedBy', { league: i.league?.name ?? '' })}</ThemedText>
                </Grow>
              </Row>
              {decide(
                () => run(supabase.rpc('respond_invitation', { p_invitation_id: i.id, p_accept: true })),
                () => run(supabase.rpc('respond_invitation', { p_invitation_id: i.id, p_accept: false })),
                t('common.accept'),
              )}
            </Card>
          ))}
        </Section>
      )}

      {data && data.transfers.length > 0 && (
        <Section title={t('manageClub.transfers')}>
          {data.transfers.map((tr) => (
            <Card key={tr.id}>
              <Row gap={12}>
                <TeamBadge name={`${tr.player?.first_name} ${tr.player?.last_name}`} />
                <Grow>
                  <ThemedText type="headline">
                    {tr.player?.first_name} {tr.player?.last_name}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {t('manageClub.transferFrom', { club: tr.from_club?.name ?? '' })}
                  </ThemedText>
                </Grow>
              </Row>
              {decide(
                () => run(supabase.rpc('decide_transfer', { p_request_id: tr.id, p_approve: true })),
                () => run(supabase.rpc('decide_transfer', { p_request_id: tr.id, p_approve: false })),
                t('common.approve'),
              )}
            </Card>
          ))}
        </Section>
      )}

      <Section title={t('manageClub.leagues')}>
        {data && leagues.length === 0 && <EmptyState icon="trophy-outline" text={t('manageClub.noLeagues')} />}
        {leagues.map((l) => (
          <ListItem key={l.league!.id} href={`/league/${l.league!.id}`} leading={<IconTile name="trophy" />} title={l.league!.name} />
        ))}
      </Section>

      <Section title={t('manageClub.teams')}>
        {club?.teams.map((team) => (
          <ListItem
            key={team.id}
            href={`/manage/team/${team.id}`}
            leading={<TeamBadge name={team.name} />}
            title={team.name}
            subtitle={t('manageClub.playersCount', {
              n: data?.players.filter((p) => p.team_rosters.some((r) => r.team_id === team.id)).length ?? 0,
            })}
          />
        ))}
        <CreateTeam clubId={clubId} onDone={reload} />
      </Section>

      {data && data.openCompetitions.length > 0 && (
        <Section title={t('manageClub.enter')}>
          {data.openCompetitions.map((c) => (
            <EnterCompetition
              key={c.id}
              competition={c}
              teams={club?.teams ?? []}
              entries={data.entries.filter((e) => e.competition_id === c.id)}
              onEnter={(teamId) => run(supabase.from('competition_entries').insert({ competition_id: c.id, team_id: teamId }))}
            />
          ))}
        </Section>
      )}

      <Section title={t('manageClub.players')}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('manageClub.summary', { n: data?.players.length ?? 0, u: unassigned.length })}
        </ThemedText>
        {data?.players.map((p) => (
          <ListItem
            key={p.id}
            leading={<TeamBadge name={`${p.first_name} ${p.last_name}`} size={36} />}
            title={`${p.first_name} ${p.last_name}`}
            subtitle={[
              p.team_rosters.length === 0 ? t('manageClub.unassigned') : t('manageClub.teamsCount', { n: p.team_rosters.length }),
              !p.user_id ? p.player_private?.email : null,
              p.player_private?.guardian_email ? t('manageClub.guardianWaiting', { email: p.player_private.guardian_email }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            trailing={
              p.user_id ? (
                <Pill label={t('manageClub.claimed')} tone="success" />
              ) : p.player_private?.claim_code ? (
                <Pill label={p.player_private.claim_code} tone="brand" />
              ) : null
            }
          />
        ))}
        <CreatePlayer clubId={clubId} onDone={reload} />
      </Section>
    </Screen>
  );
}

function EnterCompetition({
  competition,
  teams,
  entries,
  onEnter,
}: {
  competition: { name: string; level: string | null; season: string };
  teams: { id: string; name: string }[];
  entries: { team_id: string; status: string }[];
  onEnter: (teamId: string) => void;
}) {
  const { t } = useI18n();
  const [team, setTeam] = useState<string | null>(null);
  const available = teams.filter((x) => !entries.some((e) => e.team_id === x.id));
  return (
    <Card>
      <Row gap={12}>
        <IconTile name="trophy" />
        <Grow>
          <ThemedText type="headline">{competition.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[competition.level, competition.season].filter(Boolean).join(' · ')}
          </ThemedText>
        </Grow>
        <Pill label={t('competitionStatus.registration')} tone={competitionTone('registration')} />
      </Row>
      {entries.map((e) => (
        <Row key={e.team_id}>
          <Grow>
            <ThemedText type="small">{teams.find((x) => x.id === e.team_id)?.name}</ThemedText>
          </Grow>
          <Pill label={t(`entryStatus.${e.status}`)} tone={entryTone[e.status as keyof typeof entryTone] ?? 'neutral'} />
        </Row>
      ))}
      {available.length > 0 ? (
        <>
          <Segmented wrap options={available.map((x) => ({ value: x.id, label: x.name }))} value={team} onChange={setTeam} />
          <Button icon="enter-outline" label={t('manageClub.enterButton')} onPress={() => team && onEnter(team)} disabled={!team} />
        </>
      ) : null}
    </Card>
  );
}

function CreateTeam({ clubId, onDone }: { clubId: string; onDone: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function submit(close: () => void) {
    const { error } = await supabase.from('teams').insert({ club_id: clubId, name: name.trim() });
    setError(error ? error.message : null);
    if (!error) {
      setName('');
      close();
      onDone();
    }
  }
  return (
    <AddPanel label={t('manageClub.newTeam')}>
      {(close) => (
        <>
          <Field label={t('manageClub.teamName')} value={name} onChangeText={setName} placeholder={t('manageClub.teamPlaceholder')} />
          <ErrorText message={error} />
          <Button icon="add" label={t('manageClub.newTeam')} onPress={() => submit(close)} disabled={name.trim().length < 1} />
        </>
      )}
    </AddPanel>
  );
}

function CreatePlayer({ clubId, onDone }: { clubId: string; onDone: () => void }) {
  const { t } = useI18n();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [email, setEmail] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const { data, error } = await supabase
      .from('players')
      .insert({ club_id: clubId, first_name: first.trim(), last_name: last.trim() })
      .select('id')
      .single();
    if (error) return setError(error.message);
    // 個資與認領碼另存一張表，只有俱樂部管理員和球員本人看得到
    const res = await supabase.from('player_private').insert({ player_id: data.id, birth_year: Number(birthYear) || null, email: email.trim().toLowerCase() || null, guardian_email: guardianEmail.trim().toLowerCase() || null });
    setError(res.error ? res.error.message : null);
    setFirst('');
    setLast('');
    setBirthYear('');
    setEmail('');
    setGuardianEmail('');
    onDone();
  }

  return (
    <AddPanel label={t('manageClub.newPlayer')}>
      {() => (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t('manageClub.newPlayerHint')}
          </ThemedText>
          <Row>
            <Grow>
              <Field label={t('manageClub.firstName')} value={first} onChangeText={setFirst} />
            </Grow>
            <Grow>
              <Field label={t('manageClub.lastName')} value={last} onChangeText={setLast} />
            </Grow>
          </Row>
          <Field
            label={`${t('manageClub.email')} (${t('common.optional')})`}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="name@example.com"
          />
          <Field
            label={`${t('manageClub.guardianEmail')} (${t('common.optional')})`}
            value={guardianEmail}
            onChangeText={setGuardianEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="parent@example.com"
          />
          <Field
            label={`${t('manageClub.birthYear')} (${t('common.optional')})`}
            value={birthYear}
            onChangeText={setBirthYear}
            keyboardType="number-pad"
          />
          <ErrorText message={error} />
          <Button icon="person-add" label={t('manageClub.newPlayer')} onPress={submit} disabled={!first.trim() || !last.trim()} />
        </>
      )}
    </AddPanel>
  );
}
