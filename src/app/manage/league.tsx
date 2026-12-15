import { useState } from 'react';
import { Switch } from 'react-native';

import { router, useLocalSearchParams } from 'expo-router';

import { DeleteButton } from '@/components/delete-button';
import { competitionTone } from '@/components/game-card';
import { RolePill } from '@/components/manage-section';
import { OrgMembers } from '@/components/org-members';
import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, Card, EmptyState, ErrorText, Field, Grow, IconTile, ListItem, Pill, Row, Screen, Section, TeamBadge } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { leagueRole, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type LeagueData = {
  id: string;
  name: string;
  is_public: boolean;
  competitions: { id: string; name: string; level: string | null; season: string; status: string }[];
  league_invitations: { id: string; status: string; created_at: string; club: { id: string; name: string } | null }[];
  league_clubs: { status: string; club: { id: string; name: string } | null }[];
};

type Upcoming = { id: string; scheduled_at: string; status: string; home: { name: string } | null; away: { name: string } | null }[];

// 聯盟管理：聯賽、邀請俱樂部（球場改由各俱樂部管理）。
// 擁有者：全部；管理員：新增和編輯，不能刪；記錄員：只看得到比賽，進去記分
export default function ManageLeagueScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { roles, refreshRoles } = useAuth();
  const { t } = useI18n();
  const theme = useTheme();
  const leagueId = id ?? roles.leagues[0]?.id;
  const role = leagueRole(roles, leagueId);
  const isOwner = role === 'owner';
  const canEdit = role === 'owner' || role === 'admin';
  const { data, error, reload } = useLoad(
    () =>
      must<LeagueData>(
        supabase
          .from('leagues')
          .select(
            'id, name, is_public, competitions(id, name, level, season, status), league_invitations(id, status, created_at, club:clubs(id, name)), league_clubs(status, club:clubs(id, name))',
          )
          .eq('id', leagueId ?? '')
          .single(),
      ),
    [leagueId],
  );
  // 記錄員看到的比賽；擁有者刪除聯盟前顯示會刪掉幾場比賽
  const { data: games } = useLoad(
    () =>
      must<Upcoming>(
        supabase
          .from('games')
          .select('id, scheduled_at, status, home:teams!games_home_team_id_fkey(name), away:teams!games_away_team_id_fkey(name), competition:competitions!inner(league_id)')
          .eq('competition.league_id', leagueId ?? '')
          .order('scheduled_at'),
      ),
    [leagueId],
  );
  const upcoming = games?.filter((g) => g.status === 'scheduled' || g.status === 'live') ?? [];

  if (!leagueId || !role) {
    return (
      <Screen title={t('manage.myLeague')}>
        <EmptyState icon="trophy-outline" text={t('manage.noLeague')} />
      </Screen>
    );
  }

  const members = data?.league_clubs.filter((c) => c.status === 'active' && c.club) ?? [];
  const pending = data?.league_invitations.filter((i) => i.status === 'pending') ?? [];
  const excluded = new Set([...members.map((m) => m.club!.id), ...pending.map((p) => p.club?.id)]);

  return (
    <Screen title={data?.name ?? ''} subtitle={t('manage.myLeague')}>
      <ErrorText message={error} />
      <RolePill role={role} />

      {role === 'scorer' ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t('access.scorerNote')}
          </ThemedText>
          <Section title={t('access.games')}>
            {games && upcoming.length === 0 ? <EmptyState icon="baseball-outline" text={t('access.noGames')} /> : null}
            {upcoming.map((g) => (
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

      {data && canEdit ? (
        <Card>
          <Row gap={12}>
            <IconTile name={data.is_public ? 'globe' : 'lock-closed'} tone={data.is_public ? 'success' : 'accent'} />
            <Grow>
              <ThemedText type="headline">{t('manageLeague.public')}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {data.is_public ? t('manageLeague.publicHint') : t('manageLeague.privateHint')}
              </ThemedText>
            </Grow>
            <Switch
              trackColor={{ true: theme.lamp, false: theme.border }}
              thumbColor="#FFFFFF"
              value={data.is_public}
              onValueChange={async (value) => {
                await supabase.from('leagues').update({ is_public: value }).eq('id', data.id);
                reload();
              }}
            />
          </Row>
        </Card>
      ) : null}

      {canEdit ? (
      <Section title={t('manageLeague.competitions')}>
        {data?.competitions.map((c) => (
          <ListItem
            key={c.id}
            href={`/manage/competition/${c.id}`}
            leading={<IconTile name="trophy" />}
            title={c.name}
            subtitle={[c.level, c.season].filter(Boolean).join(' · ')}
            trailing={<Pill label={t(`competitionStatus.${c.status}`)} tone={competitionTone(c.status)} />}
          />
        ))}
        <CreateCompetition leagueId={leagueId} onDone={reload} />
      </Section>
      ) : null}

      <Section title={`${t('manageLeague.clubs')} · ${members.length}`}>
        {members.map((m) => (
          <ListItem
            key={m.club!.id}
            leading={<TeamBadge name={m.club!.name} />}
            title={m.club!.name}
            trailingAction
            trailing={
              isOwner ? (
                <DeleteButton label={t('common.removeClub')} onDelete={() => supabase.from('league_clubs').delete().eq('league_id', leagueId).eq('club_id', m.club!.id)} onDone={reload} />
              ) : canEdit ? (
                <DeleteButton label={t('access.suspend')} onDelete={() => supabase.from('league_clubs').update({ status: 'removed' }).eq('league_id', leagueId).eq('club_id', m.club!.id)} onDone={reload} />
              ) : undefined
            }
          />
        ))}
        {pending.map((p) => (
          <ListItem
            key={p.id}
            leading={<TeamBadge name={p.club?.name ?? '?'} />}
            title={p.club?.name ?? ''}
            subtitle={t('manageLeague.invitePending')}
            trailingAction
            trailing={canEdit ? <DeleteButton label={t('common.cancelInvite')} onDelete={() => supabase.from('league_invitations').delete().eq('id', p.id)} onDone={reload} /> : undefined}
          />
        ))}
        {canEdit ? <InviteClub leagueId={leagueId} excluded={excluded} onDone={reload} /> : null}
      </Section>

      {isOwner ? <OrgMembers kind="league" orgId={leagueId} /> : null}

      {data && isOwner ? (
        <Section title={t('common.dangerZone')}>
          <DeleteButton
            compact={false}
            label={`${t('common.delete')} · ${data.name}`}
            warning={[t('common.deleteLeagueWarn'), games?.length ? t('access.gamesDeleted', { n: games.length }) : ''].filter(Boolean).join(' ')}
            onDelete={() => supabase.from('leagues').delete().eq('id', data.id)}
            onDone={async () => {
              await refreshRoles();
              router.replace('/profile');
            }}
          />
        </Section>
      ) : null}
    </Screen>
  );
}

function CreateCompetition({ leagueId, onDone }: { leagueId: string; onDone: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [level, setLevel] = useState('');
  const [season, setSeason] = useState(String(new Date().getFullYear() + 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(close: () => void) {
    setBusy(true);
    const { error } = await supabase
      .from('competitions')
      .insert({ league_id: leagueId, name: name.trim(), level: level.trim() || null, season: season.trim(), status: 'registration' });
    setBusy(false);
    setError(error ? error.message : null);
    if (!error) {
      setName('');
      setLevel('');
      close();
      onDone();
    }
  }

  return (
    <AddPanel label={t('manageLeague.newCompetition')}>
      {(close) => (
        <>
          <Field label={t('manage.name')} value={name} onChangeText={setName} placeholder={t('manageLeague.namePlaceholder')} />
          <Row>
            <Grow>
              <Field label={t('manageLeague.level')} value={level} onChangeText={setLevel} placeholder={t('manageLeague.levelPlaceholder')} />
            </Grow>
            <Grow>
              <Field label={t('manageLeague.season')} value={season} onChangeText={setSeason} keyboardType="number-pad" />
            </Grow>
          </Row>
          <ThemedText type="small" themeColor="textSecondary">
            {t('manageLeague.openHint')}
          </ThemedText>
          <ErrorText message={error} />
          <Button
            icon="add"
            label={t('manageLeague.newCompetition')}
            onPress={() => submit(close)}
            busy={busy}
            disabled={name.trim().length < 2 || !season.trim()}
          />
        </>
      )}
    </AddPanel>
  );
}

function InviteClub({ leagueId, excluded, onDone }: { leagueId: string; excluded: Set<string | undefined>; onDone: () => void }) {
  const { session } = useAuth();
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ id: string; name: string; city: string | null }[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    const { data, error } = await supabase.from('clubs').select('id, name, city').is('archived_at', null).ilike('name', `%${query.trim()}%`).limit(20);
    setError(error ? error.message : null);
    setResults((data ?? []).filter((c) => !excluded.has(c.id)));
  }

  async function invite(clubId: string) {
    const { error } = await supabase
      .from('league_invitations')
      .insert({ league_id: leagueId, club_id: clubId, invited_by: session!.user.id });
    setError(error ? error.message : null);
    if (!error) {
      setResults((r) => r.filter((c) => c.id !== clubId));
      onDone();
    }
  }

  return (
    <AddPanel label={t('manageLeague.inviteClub')}>
      {() => (
        <>
          <Field label={t('manageLeague.clubName')} value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" />
          <Button icon="search" label={t('common.search')} variant="secondary" onPress={search} disabled={query.trim().length < 2} />
          <ErrorText message={error} />
          {results.map((c) => (
            <ListItem
              key={c.id}
              leading={<TeamBadge name={c.name} size={34} />}
              title={c.name}
              subtitle={c.city ?? undefined}
              trailingAction
              trailing={<Button compact icon="send" label={t('manageLeague.invite')} onPress={() => invite(c.id)} />}
            />
          ))}
        </>
      )}
    </AddPanel>
  );
}
