import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips, SectionTitle } from '@/components/rows';
import { Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { friendlyError, must, useLoad } from '@/lib/use-load';

type Data = {
  team: {
    id: string;
    name: string;
    club_id: string;
    team_rosters: { jersey_number: string | null; role: string; player: { id: string; first_name: string; last_name: string } | null }[];
  };
  clubPlayers: { id: string; first_name: string; last_name: string }[];
};

const roleLabel: Record<string, string> = { player: '球員', coach: '教練', manager: '領隊' };

// 球隊名單：從俱樂部的球員中加入，設定背號與身分
export default function ManageTeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [actionError, setActionError] = useState<string | null>(null);
  const { data, error, reload } = useLoad(async (): Promise<Data> => {
    const team = await must<Data['team']>(
      supabase
        .from('teams')
        .select('id, name, club_id, team_rosters(jersey_number, role, player:players(id, first_name, last_name))')
        .eq('id', id)
        .single(),
    );
    const clubPlayers = await must<Data['clubPlayers']>(
      supabase.from('players').select('id, first_name, last_name').eq('club_id', team.club_id).order('last_name'),
    );
    return { team, clubPlayers };
  }, [id]);

  const roster = data?.team.team_rosters.filter((r) => r.player) ?? [];
  const available = data?.clubPlayers.filter((p) => !roster.some((r) => r.player!.id === p.id)) ?? [];

  async function remove(playerId: string) {
    const { error } = await supabase.from('team_rosters').delete().eq('team_id', id).eq('player_id', playerId);
    setActionError(error ? friendlyError(error.message) : null);
    reload();
  }

  return (
    <Screen title={data?.team.name ?? ''}>
      <ErrorText message={error ?? actionError} />
      <SectionTitle>名單（{roster.length}）</SectionTitle>
      {roster.map((r) => (
        <Card key={r.player!.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ThemedText type="smallBold" style={{ flex: 1 }}>
              {r.jersey_number ? `#${r.jersey_number} ` : ''}
              {r.player!.first_name} {r.player!.last_name}
              {r.role !== 'player' ? `（${roleLabel[r.role]}）` : ''}
            </ThemedText>
            <Button label="移出" variant="secondary" onPress={() => remove(r.player!.id)} />
          </View>
        </Card>
      ))}
      {available.length > 0 ? (
        <AddToRoster teamId={id} players={available} onDone={reload} />
      ) : (
        <ThemedText themeColor="textSecondary">俱樂部的球員都已在名單上。要加新人，請先在俱樂部頁新增球員。</ThemedText>
      )}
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
  const [player, setPlayer] = useState<string | null>(null);
  const [jersey, setJersey] = useState('');
  const [role, setRole] = useState('player');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!player) return;
    const { error } = await supabase
      .from('team_rosters')
      .insert({ team_id: teamId, player_id: player, jersey_number: jersey.trim() || null, role });
    setError(error ? friendlyError(error.message) : null);
    if (!error) {
      setPlayer(null);
      setJersey('');
      onDone();
    }
  }

  return (
    <Card>
      <ThemedText type="smallBold">加入名單</ThemedText>
      <Chips options={players.map((p) => ({ value: p.id, label: `${p.first_name} ${p.last_name}` }))} value={player} onChange={setPlayer} />
      <Chips options={Object.entries(roleLabel).map(([value, label]) => ({ value, label }))} value={role} onChange={setRole} />
      <Field label="背號" value={jersey} onChangeText={setJersey} keyboardType="number-pad" />
      <ErrorText message={error} />
      <Button label="加入" onPress={submit} disabled={!player} />
    </Card>
  );
}
