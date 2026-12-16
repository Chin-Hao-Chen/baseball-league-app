import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DeleteButton } from '@/components/delete-button';
import { MediaPicker } from '@/components/media-picker';
import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, EmptyState, ErrorText, Field, ListItem, Pill, Screen, Section, Segmented } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { clubRole, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Data = {
  team: {
    id: string;
    name: string;
    club_id: string;
    logo_url: string | null;
    archived_at: string | null;
    team_rosters: { jersey_number: string | null; role: string; player: { id: string; first_name: string; last_name: string } | null }[];
  };
  clubPlayers: { id: string; first_name: string; last_name: string; archived_at: string | null }[];
};

const roles = ['player', 'coach', 'manager'];

function Jersey({ number }: { number: string | null }) {
  const theme = useTheme();
  return (
    <View style={[styles.jersey, { backgroundColor: theme.brand }]}>
      <ThemedText style={{ color: '#fff', fontWeight: 800, fontSize: 15 }}>{number ?? '–'}</ThemedText>
    </View>
  );
}

// 球隊名單：從俱樂部的球員中加入，設定背號與身分
export default function ManageTeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const { roles } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);
  const { data, error, reload } = useLoad(async (): Promise<Data> => {
    const team = await must<Data['team']>(
      supabase
        .from('teams')
        .select('id, name, club_id, logo_url, archived_at, team_rosters(jersey_number, role, player:players(id, first_name, last_name))')
        .eq('id', id)
        .single(),
    );
    const clubPlayers = await must<Data['clubPlayers']>(
      supabase.from('players').select('id, first_name, last_name, archived_at').eq('club_id', team.club_id).is('guest_game_id', null).order('last_name'),
    );
    return { team, clubPlayers };
  }, [id]);

  const roster = [...(data?.team.team_rosters.filter((r) => r.player) ?? [])].sort(
    (a, b) => Number(a.jersey_number ?? 999) - Number(b.jersey_number ?? 999),
  );
  const role = clubRole(roles, data?.team.club_id);
  const isOwner = role === 'owner';
  const canEdit = role === 'owner' || role === 'admin';
  const setArchived = (on: boolean) => supabase.from('teams').update({ archived_at: on ? new Date().toISOString() : null }).eq('id', id);
  const available = data?.clubPlayers.filter((p) => !p.archived_at && !roster.some((r) => r.player!.id === p.id)) ?? [];

  async function remove(playerId: string) {
    const { error } = await supabase.from('team_rosters').delete().eq('team_id', id).eq('player_id', playerId);
    setActionError(error ? error.message : null);
    reload();
  }

  return (
    <Screen title={data?.team.name ?? ''}>
      <ErrorText message={error ?? actionError} />
      {data?.team.archived_at ? <Pill label={t('access.archived')} tone="warning" /> : null}
      {data && canEdit ? (
        <Section title={t('tools.logo')}>
          <MediaPicker kind="teams" id={data.team.id} name={data.team.name} url={data.team.logo_url} onChange={reload} />
        </Section>
      ) : null}
      <Section title={`${t('manageTeam.roster')} · ${roster.length}`}>
        {roster.map((r) => (
          <ListItem
            key={r.player!.id}
            leading={<Jersey number={r.jersey_number} />}
            href={`/player/${r.player!.id}`}
            title={`${r.player!.first_name} ${r.player!.last_name}`}
            subtitle={r.role !== 'player' ? t(`roles.${r.role}`) : undefined}
            trailingAction
            trailing={canEdit ? <Button compact label={t('common.remove')} variant="danger" onPress={() => remove(r.player!.id)} /> : undefined}
          />
        ))}
        {!canEdit ? null : data && available.length === 0 ? (
          <EmptyState icon="people-outline" text={t('manageTeam.allIn')} />
        ) : available.length > 0 ? (
          <AddToRoster teamId={id} players={available} onDone={reload} />
        ) : null}
      </Section>
      {data && isOwner ? (
        <Section title={t('common.dangerZone')}>
          {data.team.archived_at ? (
            <Button
              icon="refresh"
              variant="secondary"
              label={`${t('access.restore')} · ${data.team.name}`}
              onPress={async () => {
                const { error } = await setArchived(false);
                setActionError(error ? error.message : null);
                reload();
              }}
            />
          ) : (
          <DeleteButton
            compact={false}
            label={`${t('common.delete')} · ${data.team.name}`}
            warning={t('common.deleteTeamWarn')}
            onDelete={() => supabase.from('teams').delete().eq('id', data.team.id)}
            onArchive={() => setArchived(true)}
            onDone={() => router.back()}
          />
          )}
        </Section>
      ) : null}
    </Screen>
  );
}

function AddToRoster({
  teamId,
  players,
  onDone,
}: {
  teamId: string;
  players: { id: string; first_name: string; last_name: string }[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [player, setPlayer] = useState<string | null>(null);
  const [jersey, setJersey] = useState('');
  const [role, setRole] = useState('player');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!player) return;
    const { error } = await supabase
      .from('team_rosters')
      .insert({ team_id: teamId, player_id: player, jersey_number: jersey.trim() || null, role });
    setError(error ? error.message : null);
    if (!error) {
      setPlayer(null);
      setJersey('');
      onDone();
    }
  }

  return (
    <AddPanel label={t('manageTeam.addToRoster')}>
      {() => (
        <>
          <Segmented wrap options={players.map((p) => ({ value: p.id, label: `${p.first_name} ${p.last_name}` }))} value={player} onChange={setPlayer} />
          <Segmented options={roles.map((value) => ({ value, label: t(`roles.${value}`) }))} value={role} onChange={setRole} />
          <Field label={t('manageTeam.jersey')} value={jersey} onChangeText={setJersey} keyboardType="number-pad" />
          <ErrorText message={error} />
          <Button icon="person-add" label={t('common.add')} onPress={submit} disabled={!player} />
        </>
      )}
    </AddPanel>
  );
}

const styles = StyleSheet.create({
  jersey: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
