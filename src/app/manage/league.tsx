import { useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { LinkRow, SectionTitle } from '@/components/rows';
import { Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { competitionStatusLabel, friendlyError, must, useLoad } from '@/lib/use-load';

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
      <Screen title="聯盟管理">
        <ThemedText>你還沒有建立聯盟。</ThemedText>
      </Screen>
    );
  }

  const members = data?.league_clubs.filter((c) => c.status === 'active' && c.club) ?? [];
  const pending = data?.league_invitations.filter((i) => i.status === 'pending') ?? [];
  const excluded = new Set([...members.map((m) => m.club!.id), ...pending.map((p) => p.club?.id)]);

  return (
    <Screen title={data?.name ?? '聯盟管理'}>
      <ErrorText message={error} />

      <SectionTitle>聯賽</SectionTitle>
      {data?.competitions.map((c) => (
        <LinkRow
          key={c.id}
          href={`/manage/competition/${c.id}`}
          title={c.name}
          subtitle={[c.level, c.season, competitionStatusLabel[c.status]].filter(Boolean).join(' · ')}
        />
      ))}
      <CreateCompetition leagueId={leagueId} onDone={reload} />

      <SectionTitle>俱樂部（{members.length}）</SectionTitle>
      {members.map((m) => (
        <Card key={m.club!.id}>
          <ThemedText type="smallBold">{m.club!.name}</ThemedText>
        </Card>
      ))}
      {pending.map((p) => (
        <Card key={p.id}>
          <ThemedText type="smallBold">{p.club?.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">邀請已送出，等待俱樂部回覆</ThemedText>
          <Button
            label="撤回邀請"
            variant="secondary"
            onPress={async () => {
              await supabase.from('league_invitations').update({ status: 'revoked' }).eq('id', p.id);
              reload();
            }}
          />
        </Card>
      ))}
      <InviteClub leagueId={leagueId} excluded={excluded} onDone={reload} />

      <SectionTitle>球場</SectionTitle>
      {data?.venues.map((v) => (
        <ThemedText key={v.id}>
          {v.name}
          {v.address ? `（${v.address}）` : ''}
        </ThemedText>
      ))}
      <CreateVenue leagueId={leagueId} onDone={reload} />
    </Screen>
  );
}

function CreateCompetition({ leagueId, onDone }: { leagueId: string; onDone: () => void }) {
  const [name, setName] = useState('');
  const [level, setLevel] = useState('');
  const [season, setSeason] = useState(String(new Date().getFullYear() + 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    const { error } = await supabase
      .from('competitions')
      .insert({ league_id: leagueId, name: name.trim(), level: level.trim() || null, season: season.trim(), status: 'registration' });
    setBusy(false);
    setError(error ? friendlyError(error.message) : null);
    if (!error) {
      setName('');
      setLevel('');
      onDone();
    }
  }

  return (
    <Card>
      <ThemedText type="smallBold">新增聯賽</ThemedText>
      <Field label="名稱" value={name} onChangeText={setName} placeholder="例：2027 甲級聯賽" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field label="層級" value={level} onChangeText={setLevel} placeholder="例：甲級" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="球季" value={season} onChangeText={setSeason} keyboardType="number-pad" />
        </View>
      </View>
      <ThemedText type="small" themeColor="textSecondary">建立後就開放俱樂部報名。</ThemedText>
      <ErrorText message={error} />
      <Button label="新增聯賽" onPress={submit} busy={busy} disabled={name.trim().length < 2 || !season.trim()} />
    </Card>
  );
}

function InviteClub({ leagueId, excluded, onDone }: { leagueId: string; excluded: Set<string | undefined>; onDone: () => void }) {
  const { session } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ id: string; name: string; city: string | null }[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    const { data, error } = await supabase.from('clubs').select('id, name, city').ilike('name', `%${query.trim()}%`).limit(20);
    setError(error ? friendlyError(error.message) : null);
    setResults((data ?? []).filter((c) => !excluded.has(c.id)));
  }

  async function invite(clubId: string) {
    const { error } = await supabase
      .from('league_invitations')
      .insert({ league_id: leagueId, club_id: clubId, invited_by: session!.user.id });
    setError(error ? friendlyError(error.message) : null);
    if (!error) {
      setResults((r) => r.filter((c) => c.id !== clubId));
      onDone();
    }
  }

  return (
    <Card>
      <ThemedText type="smallBold">邀請俱樂部</ThemedText>
      <Field label="俱樂部名稱" value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" />
      <Button label="搜尋" variant="secondary" onPress={search} disabled={query.trim().length < 2} />
      <ErrorText message={error} />
      {results.map((c) => (
        <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ThemedText style={{ flex: 1 }}>
            {c.name}
            {c.city ? ` · ${c.city}` : ''}
          </ThemedText>
          <Button label="邀請" onPress={() => invite(c.id)} />
        </View>
      ))}
    </Card>
  );
}

function CreateVenue({ leagueId, onDone }: { leagueId: string; onDone: () => void }) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const { error } = await supabase.from('venues').insert({ league_id: leagueId, name: name.trim(), address: address.trim() || null });
    setError(error ? friendlyError(error.message) : null);
    if (!error) {
      setName('');
      setAddress('');
      onDone();
    }
  }

  return (
    <Card>
      <ThemedText type="smallBold">新增球場</ThemedText>
      <Field label="名稱" value={name} onChangeText={setName} />
      <Field label="地址" value={address} onChangeText={setAddress} />
      <ErrorText message={error} />
      <Button label="新增球場" variant="secondary" onPress={submit} disabled={name.trim().length < 2} />
    </Card>
  );
}
