import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, EmptyState, ErrorText, Section, Segmented } from '@/components/ui';
import { Line, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { playerLabel, type GameContext, type RosterPlayer } from '@/lib/scoring/data';
import { FIELD_POSITIONS, POSITIONS, type Pos } from '@/lib/scoring/engine';
import { supabase } from '@/lib/supabase';

type Draft = { order: string[]; def: Record<string, Pos>; pitcher: string | null };

// 依名單預填：背號順序前 9 人，守位用球員登記的第一個還沒被用掉的位置
function prefill(roster: RosterPlayer[]): Draft {
  const order = roster.slice(0, 9).map((p) => p.id);
  const used = new Set<Pos>();
  const def: Record<string, Pos> = {};
  for (const p of roster.slice(0, 9)) {
    const pos = (p.positions as Pos[]).find((x) => FIELD_POSITIONS.includes(x) && !used.has(x));
    if (pos) {
      def[p.id] = pos;
      used.add(pos);
    }
  }
  return { order, def, pitcher: null };
}

// 哪些守位還沒有人：有指定打擊時投手不在打序裡，改由「先發投手」指定
export function lineupProblems(d: Draft): { needNine: boolean; missing: Pos[]; needPitcher: boolean } {
  const used = new Set(d.order.map((id) => d.def[id]).filter(Boolean));
  const dh = used.has('DH');
  const need: Pos[] = dh ? [...FIELD_POSITIONS.filter((p) => p !== 'P'), 'DH'] : FIELD_POSITIONS;
  return { needNine: d.order.length < 9, missing: need.filter((p) => !used.has(p)), needPitcher: dh && !d.pitcher };
}

// 賽前確認：兩隊各排 1–9 棒與守位，確認後開始記分
export function LineupSetup({ ctx, onStarted }: { ctx: GameContext; onStarted: () => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const [side, setSide] = useState<'0' | '1'>('0');
  const [drafts, setDrafts] = useState<[Draft, Draft]>(() => [prefill(ctx.rosters[0]), prefill(ctx.rosters[1])]);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const i = Number(side) as 0 | 1;
  const d = drafts[i];
  const roster = ctx.rosters[i];
  const names = [ctx.game.away?.name ?? '?', ctx.game.home?.name ?? '?'];
  const set = (next: Draft) => setDrafts((all) => (i === 0 ? [next, all[1]] : [all[0], next]));
  const label = (id: string) => playerLabel(ctx.players, id);
  const bench = roster.filter((p) => !d.order.includes(p.id) && p.id !== d.pitcher);
  const dh = Object.values(d.def).includes('DH');

  const add = (id: string) => d.order.length < 9 && set({ ...d, order: [...d.order, id] });
  const remove = (id: string) => {
    const def = { ...d.def };
    delete def[id];
    set({ ...d, order: d.order.filter((x) => x !== id), def });
  };
  const move = (id: string, by: number) => {
    const order = [...d.order];
    const a = order.indexOf(id);
    const b = a + by;
    if (b < 0 || b >= order.length) return;
    [order[a], order[b]] = [order[b], order[a]];
    set({ ...d, order });
  };
  const setPos = (id: string, pos: Pos) => {
    const def = { ...d.def };
    const holder = d.order.find((x) => x !== id && def[x] === pos);
    if (holder) delete def[holder];
    def[id] = pos;
    // 有指定打擊時投手不打擊；沒有指定打擊時清掉另外指定的投手
    const hasDH = Object.values(def).includes('DH');
    if (hasDH) for (const x of d.order) if (def[x] === 'P') delete def[x];
    set({ ...d, def, pitcher: hasDH ? d.pitcher : null });
    setEditing(null);
  };

  const problems = ([0, 1] as const).flatMap((k) => {
    const p = lineupProblems(drafts[k]);
    const out: string[] = [];
    if (p.needNine) out.push(t('score.needNine', { team: names[k] }));
    else if (p.missing.length) out.push(t('score.missing', { team: names[k], list: p.missing.map((x) => t(`score.pos.${x}`)).join(', ') }));
    if (p.needPitcher) out.push(t('score.needPitcher', { team: names[k] }));
    return out;
  });

  const start = async () => {
    setBusy(true);
    setError(null);
    const { error: e1 } = await supabase.rpc('start_game', { p_game_id: ctx.game.id });
    if (e1) {
      setBusy(false);
      setError(e1.message.includes('scorer locked') ? t('score.locked') : e1.message);
      return;
    }
    const rows = ([0, 1] as const).flatMap((k) => {
      const dr = drafts[k];
      const s = k === 0 ? 'away' : 'home';
      const starters = dr.order.map((id, n) => ({ game_id: ctx.game.id, side: s, player_id: id, batting_order: n + 1, position: dr.def[id], is_starter: true }));
      const pitcher = dr.pitcher ? [{ game_id: ctx.game.id, side: s, player_id: dr.pitcher, batting_order: null, position: 'P', is_starter: true }] : [];
      const rest = ctx.rosters[k]
        .filter((p) => !dr.order.includes(p.id) && p.id !== dr.pitcher)
        .map((p) => ({ game_id: ctx.game.id, side: s, player_id: p.id, batting_order: null, position: null, is_starter: false }));
      return [...starters, ...pitcher, ...rest];
    });
    const { error: e2 } = await supabase.from('game_lineups').insert(rows);
    setBusy(false);
    if (e2) setError(e2.message);
    else onStarted();
  };

  return (
    <>
      <ThemedText type="small" themeColor="textSecondary">
        {t('score.lineupHint')}
      </ThemedText>
      <Segmented
        options={[
          { value: '0', label: `${t('score.away')} · ${names[0]}` },
          { value: '1', label: `${t('score.home')} · ${names[1]}` },
        ]}
        value={side}
        onChange={(v) => {
          setSide(v);
          setEditing(null);
        }}
      />
      {roster.length === 0 ? <EmptyState icon="people-outline" text={t('score.noRoster')} /> : null}
      <Section title={`${t('score.battingOrder')} (${d.order.length}/9)`}>
        <Card style={{ padding: 0, gap: 0 }}>
          {d.order.map((id, n) => (
            <View key={id} style={[styles.row, n < d.order.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border }]}>
              <View style={styles.line}>
                <ThemedText type="smallBold" style={styles.order}>
                  {n + 1}
                </ThemedText>
                <ThemedText type="smallBold" numberOfLines={1} style={{ flex: 1 }}>
                  {label(id)}
                </ThemedText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setEditing(editing === id ? null : id)}
                  style={[styles.pos, { borderColor: d.def[id] ? theme.border : theme.accent, backgroundColor: editing === id ? theme.brand : theme.backgroundElement }]}>
                  <ThemedText type="smallBold" style={{ color: editing === id ? theme.textOnBrand : d.def[id] ? theme.text : theme.accent }}>
                    {d.def[id] ? t(`score.pos.${d.def[id]}`) : t('score.position')}
                  </ThemedText>
                </Pressable>
                <Pressable accessibilityRole="button" hitSlop={6} onPress={() => move(id, -1)}>
                  <Ionicons name="chevron-up" size={20} color={theme.textSecondary} />
                </Pressable>
                <Pressable accessibilityRole="button" hitSlop={6} onPress={() => move(id, 1)}>
                  <Ionicons name="chevron-down" size={20} color={theme.textSecondary} />
                </Pressable>
                <Pressable accessibilityRole="button" hitSlop={6} onPress={() => remove(id)}>
                  <Ionicons name="close" size={20} color={theme.accent} />
                </Pressable>
              </View>
              {editing === id ? (
                <Segmented wrap options={POSITIONS.map((p) => ({ value: p, label: t(`score.posLong.${p}`) }))} value={d.def[id] ?? null} onChange={(p) => setPos(id, p)} />
              ) : null}
            </View>
          ))}
        </Card>
      </Section>
      {dh ? (
        <Section title={t('score.startingPitcher')}>
          <Segmented
            wrap
            options={roster.filter((p) => !d.order.includes(p.id)).map((p) => ({ value: p.id, label: label(p.id) }))}
            value={d.pitcher}
            onChange={(id) => set({ ...d, pitcher: id })}
          />
        </Section>
      ) : null}
      {bench.length ? (
        <Section title={t('score.bench')}>
          <Segmented wrap options={bench.map((p) => ({ value: p.id, label: label(p.id) }))} value={null} onChange={add} />
        </Section>
      ) : null}
      {problems.length ? (
        <ThemedText type="smallBold" style={{ color: theme.accent }}>
          {problems.join('\n')}
        </ThemedText>
      ) : null}
      <ErrorText message={error} />
      <Button label={t('score.confirmStart')} icon="play" onPress={start} busy={busy} disabled={problems.length > 0} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 10, paddingHorizontal: 12, gap: 10 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  order: { width: 20, textAlign: 'center' },
  pos: { minWidth: 54, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.sm, borderWidth: Line },
});
