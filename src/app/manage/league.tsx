import { useState } from 'react';
import { Switch } from 'react-native';

import { competitionTone } from '@/components/game-card';
import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, Card, EmptyState, ErrorText, Field, Grow, IconTile, ListItem, Pill, Row, Screen, Section, TeamBadge } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type LeagueData = {
  id: string;
  name: string;
  is_public: boolean;
  competitions: { id: string; name: string; level: string | null; season: string; status: string }[];
  league_invitations: { id: string; status: string; created_at: string; club: { id: string; name: string } | null }[];
  league_clubs: { status: string; club: { id: string; name: string } | null }[];
  venues: { id: string; name: string; address: string | null }[];
};

// 聯盟管理：聯賽、邀請俱樂部、球場
export default function ManageLeagueScreen() {
  const { roles } = useAuth();
  const { t } = useI18n();
  const theme = useTheme();
  const leagueId = roles.league?.id;
  const { data, error, reload } = useLoad(
    () =>
      must<LeagueData>(
        supabase
          .from('leagues')
          .select(
            'id, name, is_public, competitions(id, name, level, season, status), league_invitations(id, status, created_at, club:clubs(id, name)), league_clubs(status, club:clubs(id, name)), venues(id, name, address)',
          )
          .eq('id', leagueId ?? '')
          .single(),
      ),
    [leagueId],
  );

  if (!leagueId) {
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

      {data ? (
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

      <Section title={`${t('manageLeague.clubs')} · ${members.length}`}>
        {members.map((m) => (
          <ListItem key={m.club!.id} leading={<TeamBadge name={m.club!.name} />} title={m.club!.name} />
        ))}
        {pending.map((p) => (
          <ListItem
            key={p.id}
            leading={<TeamBadge name={p.club?.name ?? '?'} />}
            title={p.club?.name ?? ''}
            subtitle={t('manageLeague.invitePending')}
            trailingAction
            trailing={
              <Button
                compact
                label={t('manageLeague.revoke')}
                variant="danger"
                onPress={async () => {
                  await supabase.from('league_invitations').update({ status: 'revoked' }).eq('id', p.id);
                  reload();
                }}
              />
            }
          />
        ))}
        <InviteClub leagueId={leagueId} excluded={excluded} onDone={reload} />
      </Section>

      <Section title={t('manageLeague.venues')}>
        {data?.venues.map((v) => (
          <ListItem key={v.id} leading={<IconTile name="location" tone="accent" />} title={v.name} subtitle={v.address ?? undefined} />
        ))}
        <CreateVenue leagueId={leagueId} onDone={reload} />
      </Section>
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
    const { data, error } = await supabase.from('clubs').select('id, name, city').ilike('name', `%${query.trim()}%`).limit(20);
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

function CreateVenue({ leagueId, onDone }: { leagueId: string; onDone: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(close: () => void) {
    const { error } = await supabase.from('venues').insert({ league_id: leagueId, name: name.trim(), address: address.trim() || null });
    setError(error ? error.message : null);
    if (!error) {
      setName('');
      setAddress('');
      close();
      onDone();
    }
  }

  return (
    <AddPanel label={t('manageLeague.newVenue')}>
      {(close) => (
        <>
          <Field label={t('manage.name')} value={name} onChangeText={setName} />
          <Field label={t('manageLeague.address')} value={address} onChangeText={setAddress} />
          <ErrorText message={error} />
          <Button icon="add" label={t('manageLeague.newVenue')} onPress={() => submit(close)} disabled={name.trim().length < 2} />
        </>
      )}
    </AddPanel>
  );
}
