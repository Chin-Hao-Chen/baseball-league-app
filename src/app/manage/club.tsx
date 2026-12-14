import { useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips, LinkRow, SectionTitle } from '@/components/rows';
import { Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { friendlyError, must, useLoad } from '@/lib/use-load';

type Player = {
  id: string;
  first_name: string;
  last_name: string;
  user_id: string | null;
  player_private: { claim_code: string | null } | null;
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

const entryLabel: Record<string, string> = { pending: '待審核', approved: '已核准', rejected: '已拒絕' };

// 俱樂部管理：聯盟邀請、球隊、球員、報名聯賽、轉會
export default function ManageClubScreen() {
  const { roles } = useAuth();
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
    const teamIds = club.teams.map((t) => t.id);
    const [players, openCompetitions, entries, transfers] = await Promise.all([
      must<Player[]>(
        supabase
          .from('players')
          .select('id, first_name, last_name, user_id, player_private(claim_code), team_rosters(team_id)')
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
    setActionError(error ? friendlyError(error.message) : null);
    reload();
  }

  if (!clubId) {
    return (
      <Screen title="俱樂部管理">
        <ThemedText>你還沒有建立俱樂部。</ThemedText>
      </Screen>
    );
  }

  const club = data?.club;
  const invitations = club?.league_invitations.filter((i) => i.status === 'pending') ?? [];
  const leagues = club?.league_clubs.filter((l) => l.status === 'active' && l.league) ?? [];
  const unassigned = data?.players.filter((p) => p.team_rosters.length === 0) ?? [];

  return (
    <Screen title={club?.name ?? '俱樂部管理'}>
      <ErrorText message={error ?? actionError} />

      {invitations.length > 0 && <SectionTitle>聯盟邀請</SectionTitle>}
      {invitations.map((i) => (
        <Card key={i.id}>
          <ThemedText type="smallBold">{i.league?.name} 邀請你的俱樂部加入</ThemedText>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label="接受" onPress={() => run(supabase.rpc('respond_invitation', { p_invitation_id: i.id, p_accept: true }))} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="拒絕"
                variant="secondary"
                onPress={() => run(supabase.rpc('respond_invitation', { p_invitation_id: i.id, p_accept: false }))}
              />
            </View>
          </View>
        </Card>
      ))}

      {data && data.transfers.length > 0 && <SectionTitle>轉會申請</SectionTitle>}
      {data?.transfers.map((t) => (
        <Card key={t.id}>
          <ThemedText type="smallBold">
            {t.player?.first_name} {t.player?.last_name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">申請從 {t.from_club?.name} 轉入</ThemedText>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label="核准" onPress={() => run(supabase.rpc('decide_transfer', { p_request_id: t.id, p_approve: true }))} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="拒絕"
                variant="secondary"
                onPress={() => run(supabase.rpc('decide_transfer', { p_request_id: t.id, p_approve: false }))}
              />
            </View>
          </View>
        </Card>
      ))}

      <SectionTitle>所屬聯盟</SectionTitle>
      {leagues.length === 0 && <ThemedText themeColor="textSecondary">還沒加入任何聯盟。聯盟管理員邀請後，邀請會出現在這頁上方。</ThemedText>}
      {leagues.map((l) => (
        <ThemedText key={l.league!.id}>{l.league!.name}</ThemedText>
      ))}

      <SectionTitle>球隊</SectionTitle>
      {club?.teams.map((t) => (
        <LinkRow
          key={t.id}
          href={`/manage/team/${t.id}`}
          title={t.name}
          subtitle={`${data?.players.filter((p) => p.team_rosters.some((r) => r.team_id === t.id)).length ?? 0} 位球員`}
        />
      ))}
      <CreateTeam clubId={clubId} onDone={reload} />

      {data && data.openCompetitions.length > 0 && (
        <>
          <SectionTitle>報名聯賽</SectionTitle>
          {data.openCompetitions.map((c) => (
            <EnterCompetition
              key={c.id}
              competition={c}
              teams={club?.teams ?? []}
              entries={data.entries.filter((e) => e.competition_id === c.id)}
              onEnter={(teamId) => run(supabase.from('competition_entries').insert({ competition_id: c.id, team_id: teamId }))}
            />
          ))}
        </>
      )}

      <SectionTitle>球員（{data?.players.length ?? 0}，未分隊 {unassigned.length}）</SectionTitle>
      {data?.players.map((p) => (
        <Card key={p.id}>
          <ThemedText type="smallBold">
            {p.first_name} {p.last_name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[
              p.team_rosters.length === 0 ? '未分隊' : `${p.team_rosters.length} 支球隊`,
              p.user_id ? '已認領' : p.player_private?.claim_code ? `認領碼 ${p.player_private.claim_code}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </ThemedText>
        </Card>
      ))}
      <CreatePlayer clubId={clubId} onDone={reload} />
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
  const [team, setTeam] = useState<string | null>(null);
  const available = teams.filter((t) => !entries.some((e) => e.team_id === t.id));
  return (
    <Card>
      <ThemedText type="smallBold">{competition.name}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {[competition.level, competition.season].filter(Boolean).join(' · ')}
      </ThemedText>
      {entries.map((e) => (
        <ThemedText key={e.team_id} type="small">
          {teams.find((t) => t.id === e.team_id)?.name}：{entryLabel[e.status]}
        </ThemedText>
      ))}
      {available.length > 0 ? (
        <>
          <Chips options={available.map((t) => ({ value: t.id, label: t.name }))} value={team} onChange={setTeam} />
          <Button label="報名" onPress={() => team && onEnter(team)} disabled={!team} />
        </>
      ) : null}
    </Card>
  );
}

function CreateTeam({ clubId, onDone }: { clubId: string; onDone: () => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function submit() {
    const { error } = await supabase.from('teams').insert({ club_id: clubId, name: name.trim() });
    setError(error ? friendlyError(error.message) : null);
    if (!error) {
      setName('');
      onDone();
    }
  }
  return (
    <Card>
      <ThemedText type="smallBold">新增球隊</ThemedText>
      <Field label="球隊名稱" value={name} onChangeText={setName} placeholder="例：一軍" />
      <ErrorText message={error} />
      <Button label="新增球隊" variant="secondary" onPress={submit} disabled={name.trim().length < 1} />
    </Card>
  );
}

function CreatePlayer({ clubId, onDone }: { clubId: string; onDone: () => void }) {
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const { data, error } = await supabase
      .from('players')
      .insert({ club_id: clubId, first_name: first.trim(), last_name: last.trim() })
      .select('id')
      .single();
    if (error) return setError(friendlyError(error.message));
    // 個資與認領碼另存一張表，只有俱樂部管理員和球員本人看得到
    const res = await supabase.from('player_private').insert({ player_id: data.id, birth_year: Number(birthYear) || null });
    setError(res.error ? friendlyError(res.error.message) : null);
    setFirst('');
    setLast('');
    setBirthYear('');
    onDone();
  }

  return (
    <Card>
      <ThemedText type="smallBold">新增球員</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">新增後會產生認領碼，交給球員在「個人」頁輸入，就能連結他的帳號。</ThemedText>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field label="名" value={first} onChangeText={setFirst} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="姓" value={last} onChangeText={setLast} />
        </View>
      </View>
      <Field label="出生年（選填）" value={birthYear} onChangeText={setBirthYear} keyboardType="number-pad" />
      <ErrorText message={error} />
      <Button label="新增球員" variant="secondary" onPress={submit} disabled={!first.trim() || !last.trim()} />
    </Card>
  );
}
