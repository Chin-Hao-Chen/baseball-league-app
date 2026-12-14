import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, ErrorText } from '@/components/ui';
import { Line, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { csvRows, norm, parseWhen } from '@/lib/csv';
import { POSITIONS } from '@/lib/scoring/engine';
import { supabase } from '@/lib/supabase';

type Checked<T> = { line: number; ok: T | null; error: string | null };

function Paste({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const theme = useTheme();
  return (
    <TextInput
      multiline
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={theme.textSecondary}
      autoCapitalize="none"
      autoCorrect={false}
      style={{ minHeight: 120, borderWidth: Line, borderColor: theme.border, borderRadius: Radius.sm, padding: 10, color: theme.text, backgroundColor: theme.backgroundElement, fontSize: 14, textAlignVertical: 'top' }}
    />
  );
}

function Preview<T>({ rows, describe }: { rows: Checked<T>[]; describe: (x: T) => string }) {
  const { t } = useI18n();
  const theme = useTheme();
  if (!rows.length) return null;
  const ok = rows.filter((r) => r.ok).length;
  return (
    <View style={{ gap: 4 }}>
      <ThemedText type="smallBold">{t('tools.rowsOk', { ok, total: rows.length })}</ThemedText>
      {rows.map((r) => (
        <ThemedText key={r.line} type="small" style={{ color: r.ok ? theme.text : theme.accent }}>
          {r.ok ? `✓ ${describe(r.ok)}` : `✗ ${t('tools.lineError', { n: r.line, msg: r.error ?? '' })}`}
        </ThemedText>
      ))}
    </View>
  );
}

// 聯盟管理員：貼上賽程，一行一場（日期時間、客隊、主隊、球場）
export function ScheduleImport({ competitionId, teams, venues, onDone }: { competitionId: string; teams: { id: string; name: string }[]; venues: { id: string; name: string }[]; onDone: () => void }) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Checked<{ when: Date; away: { id: string; name: string }; home: { id: string; name: string }; venue: string | null }>[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const find = (name: string) => teams.find((x) => norm(x.name) === norm(name));

  const check = () => {
    let data = csvRows(text);
    if (data.length && !parseWhen(data[0][0] ?? '')) data = data.slice(1); // 標題列
    setMsg(null);
    setRows(
      data.map((r, i) => {
        const line = i + 1;
        const when = parseWhen(r[0] ?? '');
        if (!when) return { line, ok: null, error: t('tools.badDate') };
        const away = find(r[1] ?? '');
        const home = find(r[2] ?? '');
        if (!away) return { line, ok: null, error: t('tools.unknownTeam', { name: r[1] ?? '' }) };
        if (!home) return { line, ok: null, error: t('tools.unknownTeam', { name: r[2] ?? '' }) };
        if (away.id === home.id) return { line, ok: null, error: t('tools.sameTeam') };
        const venue = r[3] ? (venues.find((v) => norm(v.name) === norm(r[3])) ?? null) : null;
        return { line, ok: { when, away, home, venue: venue?.id ?? null }, error: null };
      }),
    );
  };

  const run = async (close: () => void) => {
    const ok = rows.flatMap((r) => (r.ok ? [r.ok] : []));
    setBusy(true);
    const { error } = await supabase.from('games').insert(
      ok.map((g) => ({ competition_id: competitionId, away_team_id: g.away.id, home_team_id: g.home.id, venue_id: g.venue, scheduled_at: g.when.toISOString() })),
    );
    setBusy(false);
    if (error) return setMsg(error.message);
    setText('');
    setRows([]);
    close();
    onDone();
  };

  const ready = rows.filter((r) => r.ok).length;
  return (
    <AddPanel label={t('tools.importSchedule')}>
      {(close) => (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t('tools.importScheduleHint')}
          </ThemedText>
          <Paste value={text} onChange={setText} placeholder="2027-04-12 14:00, Away, Home, Venue" />
          <Button variant="secondary" label={t('tools.preview')} onPress={check} disabled={!text.trim()} />
          <Preview rows={rows} describe={(g) => `${g.when.toLocaleString()} · ${g.away.name} @ ${g.home.name}`} />
          <ErrorText message={msg} />
          {ready ? <Button icon="download-outline" label={t('tools.import', { n: ready })} onPress={() => run(close)} busy={busy} /> : null}
        </>
      )}
    </AddPanel>
  );
}

type RosterLine = { team: string; first: string; last: string; number: string | null; positions: string[]; bats: string | null; throws: string | null };
const hand = (v: string) => {
  const x = v.trim().toUpperCase();
  return x.startsWith('S') || x.startsWith('左右') || x.startsWith('B') ? 'S' : x.startsWith('L') || x.startsWith('左') ? 'L' : x.startsWith('R') || x.startsWith('右') ? 'R' : null;
};

// 俱樂部管理員：貼上球員名單，一行一位（球隊、名、姓、背號、守位、打、投）；同名球員會更新
export function RosterImport({ clubId, teams, players, onDone }: { clubId: string; teams: { id: string; name: string }[]; players: { id: string; first_name: string; last_name: string }[]; onDone: () => void }) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Checked<RosterLine>[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const check = () => {
    let data = csvRows(text);
    if (data.length && /team|équipe|mannschaft|チーム|球隊/i.test(data[0][0] ?? '')) data = data.slice(1);
    setMsg(null);
    setRows(
      data.map((r, i) => {
        const line = i + 1;
        const [team = '', first = '', last = '', number = '', pos = '', bats = '', throws = ''] = r;
        if (!team || !first || !last) return { line, ok: null, error: t('tools.missingName') };
        const positions: string[] = [];
        for (const p of pos.split(/[\/、,;\s]+/).filter(Boolean)) {
          const code = p.toUpperCase();
          if (!(POSITIONS as readonly string[]).includes(code)) return { line, ok: null, error: t('tools.badPosition', { p }) };
          if (!positions.includes(code)) positions.push(code);
        }
        return { line, ok: { team, first, last, number: number.replace(/^#/, '') || null, positions, bats: hand(bats), throws: hand(throws) }, error: null };
      }),
    );
  };

  const run = async (close: () => void) => {
    setBusy(true);
    setMsg(null);
    try {
      const teamIds = new Map(teams.map((x) => [norm(x.name), x.id]));
      const known = new Map(players.map((p) => [norm(`${p.first_name} ${p.last_name}`), p.id]));
      let n = 0;
      for (const r of rows) {
        if (!r.ok) continue;
        const x = r.ok;
        let teamId = teamIds.get(norm(x.team));
        if (!teamId) {
          const { data, error } = await supabase.from('teams').insert({ club_id: clubId, name: x.team }).select('id').single();
          if (error) throw error;
          teamId = data.id as string;
          teamIds.set(norm(x.team), teamId);
        }
        const fields = { first_name: x.first, last_name: x.last, positions: x.positions, bats: x.bats, throws: x.throws };
        let playerId = known.get(norm(`${x.first} ${x.last}`));
        if (playerId) {
          const { error } = await supabase.from('players').update(fields).eq('id', playerId);
          if (error) throw error;
        } else {
          const { data, error } = await supabase.from('players').insert({ club_id: clubId, ...fields }).select('id').single();
          if (error) throw error;
          playerId = data.id as string;
          known.set(norm(`${x.first} ${x.last}`), playerId);
          await supabase.from('player_private').insert({ player_id: playerId });
        }
        const { error } = await supabase.from('team_rosters').upsert({ team_id: teamId, player_id: playerId, jersey_number: x.number }, { onConflict: 'team_id,player_id' });
        if (error) throw error;
        n++;
      }
      setText('');
      setRows([]);
      close();
      onDone();
      setMsg(t('tools.imported', { n }));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const ready = rows.filter((r) => r.ok).length;
  return (
    <AddPanel label={t('tools.importRoster')}>
      {(close) => (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t('tools.importRosterHint')}
          </ThemedText>
          <Paste value={text} onChange={setText} placeholder="Basel Barracudas, Luca, Meier, 7, SS/2B, R, R" />
          <Button variant="secondary" label={t('tools.preview')} onPress={check} disabled={!text.trim()} />
          <Preview rows={rows} describe={(x) => `${x.team} · ${x.number ? `#${x.number} ` : ''}${x.first} ${x.last}${x.positions.length ? ` · ${x.positions.join('/')}` : ''}`} />
          <ErrorText message={msg} />
          {ready ? <Button icon="download-outline" label={t('tools.import', { n: ready })} onPress={() => run(close)} busy={busy} /> : null}
        </>
      )}
    </AddPanel>
  );
}
