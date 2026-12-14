import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips, GameLine, gameSelect, SectionTitle, type GameRow } from '@/components/rows';
import { Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { competitionStatusLabel, formatDateTime, friendlyError, gameStatusLabel, must, parseDateTime, useLoad } from '@/lib/use-load';

type Entry = { status: string; team: { id: string; name: string; club: { name: string } | null } | null };
type Data = {
  competition: { id: string; name: string; status: string; league_id: string; competition_entries: Entry[] };
  games: (GameRow & { home_team_id: string; away_team_id: string })[];
  venues: { id: string; name: string }[];
};

// 聯盟管理員：聯賽狀態、審核報名、排賽程、輸入比分
export default function ManageCompetitionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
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
      must<Data['venues']>(supabase.from('venues').select('id, name').eq('league_id', competition.league_id)),
    ]);
    return { competition, games, venues };
  }, [id]);

  const [actionError, setActionError] = useState<string | null>(null);
  const c = data?.competition;
  const pending = c?.competition_entries.filter((e) => e.status === 'pending' && e.team) ?? [];
  const approved = c?.competition_entries.filter((e) => e.status === 'approved' && e.team).map((e) => e.team!) ?? [];

  async function run(query: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await query;
    setActionError(error ? friendlyError(error.message) : null);
    reload();
  }

  return (
    <Screen title={c?.name ?? ''}>
      <ErrorText message={error ?? actionError} />
      {c ? (
        <>
          <SectionTitle>聯賽狀態</SectionTitle>
          <Chips
            options={Object.entries(competitionStatusLabel).map(([value, label]) => ({ value, label }))}
            value={c.status}
            onChange={(status) => run(supabase.from('competitions').update({ status }).eq('id', c.id))}
          />

          <SectionTitle>待審核報名（{pending.length}）</SectionTitle>
          {pending.map((e) => (
            <Card key={e.team!.id}>
              <ThemedText type="smallBold">{e.team!.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">{e.team!.club?.name}</ThemedText>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="核准"
                    onPress={() =>
                      run(supabase.from('competition_entries').update({ status: 'approved' }).eq('competition_id', c.id).eq('team_id', e.team!.id))
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="拒絕"
                    variant="secondary"
                    onPress={() =>
                      run(supabase.from('competition_entries').update({ status: 'rejected' }).eq('competition_id', c.id).eq('team_id', e.team!.id))
                    }
                  />
                </View>
              </View>
            </Card>
          ))}

          <SectionTitle>參賽球隊（{approved.length}）</SectionTitle>
          {approved.map((t) => (
            <ThemedText key={t.id}>
              {t.name}
              {t.club ? ` · ${t.club.name}` : ''}
            </ThemedText>
          ))}

          <SectionTitle>賽程</SectionTitle>
          {data.games.map((g) => (
            <GameEditor key={g.id} game={g} onSaved={reload} />
          ))}
          {approved.length >= 2 ? (
            <CreateGame competitionId={c.id} teams={approved} venues={data.venues} onDone={reload} />
          ) : (
            <ThemedText themeColor="textSecondary">至少要有兩支核准的球隊才能排賽程。</ThemedText>
          )}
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
  const [away, setAway] = useState<string | null>(null);
  const [home, setHome] = useState<string | null>(null);
  const [venue, setVenue] = useState<string | null>(null);
  const [when, setWhen] = useState('');
  const [error, setError] = useState<string | null>(null);
  const teamOptions = teams.map((t) => ({ value: t.id, label: t.name }));

  async function submit() {
    const date = parseDateTime(when);
    if (!date) return setError('時間格式請用 2027-04-12 14:00');
    if (!home || !away || home === away) return setError('請選擇兩支不同的球隊');
    const { error } = await supabase.from('games').insert({
      competition_id: competitionId,
      home_team_id: home,
      away_team_id: away,
      venue_id: venue,
      scheduled_at: date.toISOString(),
    });
    setError(error ? friendlyError(error.message) : null);
    if (!error) {
      setWhen('');
      onDone();
    }
  }

  return (
    <Card>
      <ThemedText type="smallBold">新增比賽</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">客隊</ThemedText>
      <Chips options={teamOptions} value={away} onChange={setAway} />
      <ThemedText type="small" themeColor="textSecondary">主隊</ThemedText>
      <Chips options={teamOptions} value={home} onChange={setHome} />
      {venues.length > 0 ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">球場</ThemedText>
          <Chips options={venues.map((v) => ({ value: v.id, label: v.name }))} value={venue} onChange={setVenue} />
        </>
      ) : null}
      <Field label="開賽時間" value={when} onChangeText={setWhen} placeholder="2027-04-12 14:00" />
      <ErrorText message={error} />
      <Button label="新增比賽" onPress={submit} />
    </Card>
  );
}

// 第 4 步會改成逐球記錄；在那之前，聯盟管理員可以直接輸入比分
function GameEditor({ game, onSaved }: { game: GameRow; onSaved: () => void }) {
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
    setError(error ? friendlyError(error.message) : null);
    if (!error) {
      setOpen(false);
      onSaved();
    }
  }

  if (!open) {
    return (
      <View style={{ gap: 4 }}>
        <GameLine game={game} />
        <Button label="更新比分與狀態" variant="secondary" onPress={() => setOpen(true)} />
      </View>
    );
  }

  return (
    <Card>
      <ThemedText type="smallBold">
        {game.away?.name} @ {game.home?.name}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">{formatDateTime(game.scheduled_at)}</ThemedText>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field label={`${game.away?.name ?? '客隊'} 得分`} value={away} onChangeText={setAway} keyboardType="number-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label={`${game.home?.name ?? '主隊'} 得分`} value={home} onChangeText={setHome} keyboardType="number-pad" />
        </View>
      </View>
      <Chips options={Object.entries(gameStatusLabel).map(([value, label]) => ({ value, label }))} value={status} onChange={setStatus} />
      <ErrorText message={error} />
      <Button label="儲存" onPress={save} />
      <Button label="取消" variant="secondary" onPress={() => setOpen(false)} />
    </Card>
  );
}
