import { useEffect, useState } from 'react';

import { router, useLocalSearchParams } from 'expo-router';

import { ClubVenues } from '@/components/club-venues';
import { DeleteButton } from '@/components/delete-button';
import { competitionTone, GameCard, gameSelect, type GameRow } from '@/components/game-card';
import { GameEditor } from '@/components/game-editor';
import { RulesEditor } from '@/components/rules-editor';
import { RosterImport } from '@/components/imports';
import { RolePill } from '@/components/manage-section';
import { OrgMembers } from '@/components/org-members';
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
import { clubRole, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { parseWhen } from '@/lib/csv';
import { FRIENDLY_DEFAULTS, rulesToJson, type GameRules } from '@/lib/scoring/rules';
import { must, useLoad } from '@/lib/use-load';

type Player = {
  id: string;
  first_name: string;
  last_name: string;
  user_id: string | null;
  archived_at: string | null;
  player_private: { claim_code: string | null; email: string | null; guardian_email: string | null } | null;
  team_rosters: { team_id: string }[];
};

type ClubData = {
  club: {
    id: string;
    name: string;
    archived_at: string | null;
    teams: { id: string; name: string; archived_at: string | null; is_external: boolean }[];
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
  friendlies: GameRow[];
  upcoming: Game[];
};

type Game = { id: string; scheduled_at: string; status: string; home: { name: string } | null; away: { name: string } | null };

const entryTone = { pending: 'warning', approved: 'success', rejected: 'accent' } as const;

// 俱樂部管理：聯盟邀請、球隊、球員、報名聯賽、轉會。
// 擁有者：全部（刪除、封存、指派角色）；管理員：新增和編輯；記錄員：只看得到比賽，進去排名單與記分
export default function ManageClubScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { roles, refreshRoles } = useAuth();
  const { t } = useI18n();
  const clubId = id ?? roles.clubs[0]?.id ?? '';
  const role = clubRole(roles, clubId);
  const isOwner = role === 'owner';
  const canEdit = role === 'owner' || role === 'admin';
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, error, reload } = useLoad(async (): Promise<ClubData> => {
    const club = await must<ClubData['club']>(
      supabase
        .from('clubs')
        .select('id, name, archived_at, teams(id, name, archived_at, is_external), league_invitations(id, status, league:leagues(name)), league_clubs(status, league:leagues(id, name))')
        .eq('id', clubId)
        .single(),
    );
    // 外部對手（只填隊名的對手球隊）不算俱樂部自己的球隊
    club.teams = club.teams.filter((x) => !x.is_external);
    const leagueIds = club.league_clubs.filter((l) => l.status === 'active' && l.league).map((l) => l.league!.id);
    const teamIds = club.teams.map((team) => team.id);
    const gameFields = 'id, scheduled_at, status, home:teams!games_home_team_id_fkey(name), away:teams!games_away_team_id_fkey(name)';
    const [players, openCompetitions, entries, transfers, friendlies, upcoming] = await Promise.all([
      must<Player[]>(
        supabase
          .from('players')
          .select('id, first_name, last_name, user_id, archived_at, player_private(claim_code, email, guardian_email), team_rosters(team_id)')
          .eq('club_id', clubId)
          .is('guest_game_id', null) // 客串球員只屬於單場比賽，不列在俱樂部名單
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
      must<ClubData['friendlies']>(
        supabase
          .from('games')
          .select(gameSelect)
          .eq('friendly_club_id', clubId)
          .order('scheduled_at', { ascending: false })
          .limit(20),
      ),
      teamIds.length
        ? must<Game[]>(
            supabase
              .from('games')
              .select(gameFields)
              .in('status', ['scheduled', 'live'])
              .or(`home_team_id.in.(${teamIds.join(',')}),away_team_id.in.(${teamIds.join(',')})`)
              .order('scheduled_at')
              .limit(30),
          )
        : Promise.resolve([]),
    ]);
    return { club, players, openCompetitions, entries, transfers, friendlies, upcoming };
  }, [clubId]);

  async function run(query: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await query;
    setActionError(error ? error.message : null);
    reload();
  }

  if (!clubId || !role) {
    return (
      <Screen title={t('manage.myClub')}>
        <EmptyState icon="shield-outline" text={t('manage.noClub')} />
      </Screen>
    );
  }

  const club = data?.club;
  const invitations = club?.league_invitations.filter((i) => i.status === 'pending') ?? [];
  const leagues = club?.league_clubs.filter((l) => l.status === 'active' && l.league) ?? [];
  const unassigned = data?.players.filter((p) => p.team_rosters.length === 0 && !p.archived_at) ?? [];
  const activeTeams = club?.teams.filter((x) => !x.archived_at) ?? [];
  const archive = (table: 'teams' | 'players' | 'clubs', rowId: string, on: boolean) =>
    supabase.from(table).update({ archived_at: on ? new Date().toISOString() : null }).eq('id', rowId);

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
      <Row gap={6}>
        <RolePill role={role} />
        {club?.archived_at ? <Pill label={t('access.archived')} tone="warning" /> : null}
      </Row>

      {role === 'scorer' ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t('access.scorerNote')}
          </ThemedText>
          <Section title={t('access.games')}>
            {data && data.upcoming.length === 0 ? <EmptyState icon="baseball-outline" text={t('access.noGames')} /> : null}
            {data?.upcoming.map((g) => (
              <ListItem
                key={g.id}
                href={`/game/${g.id}`}
                leading={<IconTile name="baseball-outline" />}
                title={`${g.away?.name ?? ''} @ ${g.home?.name ?? ''}`}
                subtitle={new Date(g.scheduled_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                trailing={g.status === 'live' ? <Pill label="LIVE" tone="accent" /> : undefined}
              />
            ))}
          </Section>
        </>
      ) : null}
      {role === 'scorer' ? null : (
      <>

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
          <ListItem
            key={l.league!.id}
            href={`/league/${l.league!.id}`}
            leading={<IconTile name="trophy" />}
            title={l.league!.name}
            trailingAction
            trailing={isOwner ? <DeleteButton label={t('common.leaveLeague')} onDelete={() => supabase.from('league_clubs').delete().eq('league_id', l.league!.id).eq('club_id', clubId)} onDone={reload} /> : undefined}
          />
        ))}
      </Section>

      <Section title={t('manageClub.teams')}>
        {club?.teams.map((team) => (
          <ListItem
            key={team.id}
            href={`/manage/team/${team.id}`}
            leading={<TeamBadge name={team.name} />}
            title={team.name}
            subtitle={[
              team.archived_at ? t('access.archived') : null,
              t('manageClub.playersCount', { n: data?.players.filter((p) => p.team_rosters.some((r) => r.team_id === team.id)).length ?? 0 }),
            ]
              .filter(Boolean)
              .join(' · ')}
          />
        ))}
        <CreateTeam clubId={clubId} onDone={reload} />
      </Section>

      {club && activeTeams.length > 0 && (
        <Section title={t('tools.friendly')}>
          {data?.friendlies.map((g) =>
            canEdit ? <GameEditor key={g.id} game={g} onSaved={reload} canDelete={isOwner} /> : <GameCard key={g.id} game={g} />,
          )}
          <CreateFriendly clubId={clubId} teams={activeTeams} onDone={reload} />
        </Section>
      )}

      {data && data.openCompetitions.length > 0 && (
        <Section title={t('manageClub.enter')}>
          {data.openCompetitions.map((c) => (
            <EnterCompetition
              key={c.id}
              competition={c}
              teams={club?.teams ?? []}
              activeTeams={activeTeams}
              entries={data.entries.filter((e) => e.competition_id === c.id)}
              onEnter={(teamId) => run(supabase.from('competition_entries').insert({ competition_id: c.id, team_id: teamId }))}
              onWithdraw={(teamId) => supabase.from('competition_entries').delete().eq('competition_id', c.id).eq('team_id', teamId)}
              onChanged={reload}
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
              p.archived_at ? t('access.archived') : null,
              p.team_rosters.length === 0 ? t('manageClub.unassigned') : t('manageClub.teamsCount', { n: p.team_rosters.length }),
              !p.user_id ? p.player_private?.email : null,
              p.player_private?.guardian_email ? t('manageClub.guardianWaiting', { email: p.player_private.guardian_email }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            trailingAction
            trailing={
              <Row gap={6}>
                {p.user_id ? (
                  <Pill label={t('manageClub.claimed')} tone="success" />
                ) : p.player_private?.claim_code ? (
                  <Pill label={p.player_private.claim_code} tone="brand" />
                ) : null}
                {isOwner && p.archived_at ? (
                  <Button compact variant="secondary" icon="refresh" label={t('access.restore')} onPress={() => run(archive('players', p.id, false))} />
                ) : isOwner ? (
                  <DeleteButton onDelete={() => supabase.from('players').delete().eq('id', p.id)} onArchive={() => archive('players', p.id, true)} onDone={reload} />
                ) : null}
              </Row>
            }
          />
        ))}
        <CreatePlayer clubId={clubId} onDone={reload} />
        {data ? <RosterImport clubId={clubId} teams={club?.teams ?? []} players={data.players} onDone={reload} /> : null}
      </Section>

      <ClubVenues clubId={clubId} canDelete={isOwner} />

      {isOwner ? <OrgMembers kind="club" orgId={clubId} /> : null}

      {club && isOwner ? (
        <Section title={t('common.dangerZone')}>
          {club.archived_at ? (
            <Button icon="refresh" variant="secondary" label={`${t('access.restore')} · ${club.name}`} onPress={() => run(archive('clubs', club.id, false)).then(refreshRoles)} />
          ) : (
          <DeleteButton
            compact={false}
            label={`${t('common.delete')} · ${club.name}`}
            warning={t('common.deleteClubWarn')}
            onDelete={() => supabase.from('clubs').delete().eq('id', club.id)}
            onArchive={() => archive('clubs', club.id, true)}
            onDone={async () => {
              await refreshRoles();
              router.replace('/profile');
            }}
          />
          )}
        </Section>
      ) : null}
      </>
      )}
    </Screen>
  );
}

function EnterCompetition({
  competition,
  teams,
  activeTeams,
  entries,
  onEnter,
  onWithdraw,
  onChanged,
}: {
  competition: { name: string; level: string | null; season: string };
  teams: { id: string; name: string }[];
  activeTeams: { id: string; name: string }[];
  entries: { team_id: string; status: string }[];
  onEnter: (teamId: string) => void;
  onWithdraw: (teamId: string) => PromiseLike<{ error: { message: string; code?: string } | null }>;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const [team, setTeam] = useState<string | null>(null);
  const available = activeTeams.filter((x) => !entries.some((e) => e.team_id === x.id));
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
          {e.status === 'pending' ? <DeleteButton label={t('common.withdraw')} onDelete={() => onWithdraw(e.team_id)} onDone={onChanged} /> : null}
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

// 友誼賽：自己的球隊對任何球隊（含其他俱樂部），或對不在 App 上的外部對手（只填隊名）。
// 不計入排名；可以自己設定規則與是否計入個人成績
function CreateFriendly({ clubId, teams, onDone }: { clubId: string; teams: { id: string; name: string }[]; onDone: () => void }) {
  const { t } = useI18n();
  const [mine, setMine] = useState<string | null>(teams[0]?.id ?? null);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ id: string; name: string; club: { name: string } | null }[]>([]);
  const [opponent, setOpponent] = useState<{ id: string; name: string } | null>(null);
  const [mode, setMode] = useState<'app' | 'external'>('app');
  const [externalName, setExternalName] = useState('');
  const [rules, setRules] = useState<GameRules>(FRIENDLY_DEFAULTS);
  const [counts, setCounts] = useState(true);
  const { data: pastOpponents } = useLoad(
    () => must<{ id: string; name: string }[]>(supabase.from('teams').select('id, name').eq('club_id', clubId).eq('is_external', true).is('archived_at', null).order('name')),
    [clubId],
  );
  const [side, setSide] = useState<'home' | 'away'>('home');
  const [venue, setVenue] = useState<string | null>(null);
  const { data: venues } = useLoad(() => must<{ id: string; name: string }[]>(supabase.from('venues').select('id, name').eq('club_id', clubId).order('name')), [clubId]);
  const [when, setWhen] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      const { data } = await supabase.from('teams').select('id, name, club:clubs(name)').is('archived_at', null).eq('is_external', false).ilike('name', `%${q.replace(/[%_]/g, '')}%`).neq('id', mine ?? '').limit(8);
      if (live) setFound((data as unknown as typeof found) ?? []);
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, mine]);

  async function submit(close: () => void) {
    const date = parseWhen(when);
    if (!date) return setError(t('tools.badDate'));
    const name = externalName.trim();
    if (!mine || (mode === 'app' && (!opponent || mine === opponent.id)) || (mode === 'external' && !name)) return setError(t('tools.sameTeam'));
    setBusy(true);
    let opponentId = opponent?.id ?? null;
    if (mode === 'external') {
      // 同名的外部對手重複使用，戰績才會累積在同一支隊
      const known = pastOpponents?.find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (known) opponentId = known.id;
      else {
        const { data: created, error: e } = await supabase.from('teams').insert({ club_id: clubId, name, is_external: true }).select('id').single();
        if (e || !created) {
          setBusy(false);
          return setError(e?.message ?? null);
        }
        opponentId = created.id as string;
      }
    }
    const { error } = await supabase.from('games').insert({
      friendly_club_id: clubId,
      home_team_id: side === 'home' ? mine : opponentId,
      away_team_id: side === 'home' ? opponentId : mine,
      scheduled_at: date.toISOString(),
      venue_id: venue,
      rules: rulesToJson(rules),
      counts_for_stats: counts,
    });
    setBusy(false);
    if (error) return setError(error.message);
    setError(null);
    setWhen('');
    setOpponent(null);
    setExternalName('');
    setQuery('');
    close();
    onDone();
  }

  return (
    <AddPanel label={t('tools.newFriendly')}>
      {(close) => (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t('tools.friendlyHint')}
          </ThemedText>
          <ThemedText type="label" themeColor="textSecondary">
            {t('tools.myTeam')}
          </ThemedText>
          <Segmented wrap options={teams.map((x) => ({ value: x.id, label: x.name }))} value={mine} onChange={setMine} />
          <ThemedText type="label" themeColor="textSecondary">
            {t('tools.opponent')}
          </ThemedText>
          <Segmented
            options={[
              { value: 'app', label: t('sandlot.opponentApp') },
              { value: 'external', label: t('sandlot.opponentExternal') },
            ]}
            value={mode}
            onChange={(v) => setMode(v as 'app' | 'external')}
          />
          {mode === 'external' ? (
            <>
              <Field label={t('sandlot.opponentName')} value={externalName} onChangeText={setExternalName} placeholder="Riverside Owls" />
              {pastOpponents && pastOpponents.length > 0 ? (
                <Segmented wrap options={pastOpponents.map((x) => ({ value: x.name, label: x.name }))} value={externalName.trim() || null} onChange={setExternalName} />
              ) : null}
              <ThemedText type="small" themeColor="textSecondary">
                {t('sandlot.opponentExternalHint')}
              </ThemedText>
            </>
          ) : opponent ? (
            <ListItem leading={<TeamBadge name={opponent.name} size={32} />} title={opponent.name} trailingAction trailing={<Button variant="secondary" icon="close" label={t('tools.remove')} onPress={() => setOpponent(null)} />} />
          ) : (
            <>
              <Field label={t('tools.searchTeam')} value={query} onChangeText={setQuery} placeholder="Barracudas" />
              {(query.trim().length >= 2 ? found : []).map((x) => (
                <ListItem key={x.id} onPress={() => setOpponent({ id: x.id, name: x.name })} leading={<TeamBadge name={x.name} size={32} />} title={x.name} subtitle={x.club?.name} />
              ))}
            </>
          )}
          <Segmented
            wrap
            options={[
              { value: 'home', label: t('tools.weAreHome') },
              { value: 'away', label: t('tools.weAreAway') },
            ]}
            value={side}
            onChange={(v) => setSide(v as 'home' | 'away')}
          />
          {venues && venues.length > 0 ? (
            <>
              <ThemedText type="label" themeColor="textSecondary">
                {t('common.venues')}
              </ThemedText>
              <Segmented wrap options={venues.map((v) => ({ value: v.id, label: v.name }))} value={venue} onChange={setVenue} />
            </>
          ) : null}
          <Field label={t('manageCompetition.start')} value={when} onChangeText={setWhen} placeholder="2027-04-12 14:00" />
          <RulesEditor value={rules} onChange={setRules} />
          <ThemedText type="label" themeColor="textSecondary">
            {t('sandlot.countsForStats')}
          </ThemedText>
          <Segmented
            wrap
            options={[
              { value: 'yes', label: t('sandlot.counts') },
              { value: 'no', label: t('sandlot.notCounts') },
            ]}
            value={counts ? 'yes' : 'no'}
            onChange={(v) => setCounts(v === 'yes')}
          />
          <ErrorText message={error} />
          <Button
            icon="add"
            label={t('tools.create')}
            onPress={() => submit(close)}
            busy={busy}
            disabled={(mode === 'app' ? !opponent : !externalName.trim()) || !when.trim()}
          />
        </>
      )}
    </AddPanel>
  );
}
