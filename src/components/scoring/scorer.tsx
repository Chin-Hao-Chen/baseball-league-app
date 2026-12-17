import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CountDots, Diamond, LineScore } from '@/components/scoring/board';
import { useRulesSummary } from '@/components/rules-editor';
import { GuestAdd } from '@/components/scoring/guest-add';
import { PlayLog } from '@/components/scoring/play-log';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Section, Segmented } from '@/components/ui';
import { Line, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { playerLabel, useScorer, type GameContext } from '@/lib/scoring/data';
import {
  battingSide,
  currentBatter,
  defaultPlay,
  END_REASONS,
  fieldingSide,
  HITS,
  movesValid,
  PLAY_GROUPS,
  playAllowed,
  pitcherOf,
  POSITIONS,
  RULES,
  snapshot,
  type GameState,
  type PlayKey,
  type RunnerMove,
  type Side,
} from '@/lib/scoring/engine';

type Draft = { k: PlayKey; batter: number | null; runners: RunnerMove[] };
type SubMode = 'pit' | 'def' | 'ph' | 'pr' | 'end';

// 投手今天的成績
export function pitcherLine(s: GameState, pid: string | null) {
  const q = { pc: s.pc[pid ?? '_'] ?? 0, o: 0, h: 0, k: 0, bb: 0, r: 0 };
  for (const p of s.plays) {
    if (!pid || p.pitcher !== pid) continue;
    q.o += p.outs;
    q.r += p.runs;
    if (HITS.includes(p.k)) q.h++;
    else if (p.k === 'k' || p.k === 'kd') q.k++;
    else if (p.k === 'bb' || p.k === 'ibb') q.bb++;
  }
  return q;
}

// 打者今天的成績
export function batterLine(s: GameState, pid: string | null) {
  const q = { ab: 0, h: 0, rbi: 0, r: 0, bb: 0, k: 0 };
  for (const p of s.plays) {
    if (pid && p.scored.includes(pid)) q.r++;
    if (!pid || p.batter !== pid) continue;
    q.rbi += p.rbi;
    if (HITS.includes(p.k)) q.h++;
    if (p.k === 'bb' || p.k === 'ibb') q.bb++;
    if (p.k === 'k' || p.k === 'kd') q.k++;
    if (!['bb', 'ibb', 'hbp', 'sf'].includes(p.k)) q.ab++;
  }
  return q;
}

export const inningsPitched = (outs: number) => `${Math.floor(outs / 3)}.${outs % 3}`;

export function StatCells({ cells }: { cells: [string, string | number][] }) {
  return (
    <View style={styles.cells}>
      {cells.map(([l, v]) => (
        <View key={l} style={{ flex: 1, alignItems: 'center' }}>
          <ThemedText style={{ fontSize: 20, lineHeight: 24, fontWeight: 900 }}>{v}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11, lineHeight: 14 }} numberOfLines={1}>
            {l}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

// 記分畫面（草野球的操作流程）
export function Scorer({ ctx, userId, onReload }: { ctx: GameContext; userId: string; onReload: () => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const summary = useRulesSummary();
  const sc = useScorer(ctx, userId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [sub, setSub] = useState<SubMode | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = sc.state;
  if (!s || !sc.ready) return null;

  const names: [string, string] = [ctx.game.away?.name ?? '?', ctx.game.home?.name ?? '?'];
  const label = (id: string | null) => playerLabel(ctx.players, id);
  const bat = battingSide(s);
  const fld = fieldingSide(s);
  const batter = currentBatter(s);
  const pitcher = pitcherOf(s, fld);
  const pl = pitcherLine(s, pitcher);
  const bl = batterLine(s, batter);
  const runners = s.bases.filter((b) => b !== null).length;
  const team = (side: Side) => s.teams[side];
  // 替補：還沒上場的人；允許再上場時，被換下的人也可以再用
  const bench = (side: Side) => {
    const tm = team(side);
    return tm.lu.slice(tm.n).filter((id) => (ctx.rules.reentry || !tm.gone.includes(id)) && !(tm.dh && id === tm.pit));
  };

  const press = (k: PlayKey) => {
    const d = defaultPlay(s, k);
    if (d.direct) sc.push({ t: 'play', k, batter: d.batter, runners: d.runners });
    else setDraft({ k, batter: d.batter, runners: d.runners });
  };

  const finish = async () => {
    setBusy(true);
    const e = await sc.finish();
    setBusy(false);
    if (e === 'offline') setError(t('score.offline', { n: sc.pending }));
    else if (e) setError(e);
    else router.replace(`/game/${ctx.game.id}`);
  };

  const group = (title: string, keys: PlayKey[], color: string) => (
    <Section title={title}>
      <View style={styles.grid}>
        {keys.map((k) => {
          const ok = playAllowed(s, k);
          return (
            <Pressable
              key={k}
              accessibilityRole="button"
              disabled={!ok}
              onPress={() => press(k)}
              style={({ pressed }) => [
                styles.play,
                { borderColor: theme.border, borderLeftColor: color, backgroundColor: theme.backgroundElement, opacity: ok ? (pressed ? 0.7 : 1) : 0.35 },
              ]}>
              <ThemedText type="smallBold" style={{ textAlign: 'center' }}>
                {t(`score.plays.${k}`)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </Section>
  );

  const pitchButton = (k: 'ball' | 'strike' | 'foul', bg: string, fg: string) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => sc.push({ t: 'pitch', k })}
      style={({ pressed }) => [styles.pitch, { backgroundColor: bg, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <ThemedText type="headline" style={{ color: fg }}>
        {t(`score.${k}`)}
      </ThemedText>
    </Pressable>
  );

  return (
    <>
      <LineScore names={names} snap={snapshot(s)} score={s.score} innings={s.innings} />
      <View style={styles.status}>
        <ThemedText type="smallBold" themeColor="textSecondary">
          {s.over ? t('gameStatus.final') : t(s.top ? 'score.top' : 'score.bottom', { n: s.inning })}
        </ThemedText>
        {ctx.rules.timeLimit || ctx.rules.innings !== 9 ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={{ flexShrink: 1 }}>
            · {summary(ctx.rules)}
          </ThemedText>
        ) : null}
        {sc.syncError ? (
          <ThemedText type="small" style={{ color: theme.accent, flex: 1, textAlign: 'right' }}>
            {sc.syncError === 'conflict' ? t('score.syncConflict') : t('score.syncFailed', { msg: sc.syncError })}
          </ThemedText>
        ) : sc.pending ? (
          <ThemedText type="small" style={{ color: sc.offline ? theme.accent : theme.textSecondary, flex: 1, textAlign: 'right' }}>
            {sc.offline ? t('score.offline', { n: sc.pending }) : t('score.syncing')}
          </ThemedText>
        ) : null}
      </View>

      {s.over ? (
        <Card>
          <ThemedText type="smallBold">{t('score.gameOver')}</ThemedText>
          {s.endReason ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t(`sandlot.end.${s.endReason}`)}
              {s.score[0] === s.score[1] ? ` · ${t('sandlot.tie')}` : ''}
            </ThemedText>
          ) : null}
          <ErrorText message={error} />
          <Button label={t('score.finish')} icon="checkmark" onPress={finish} busy={busy} />
          <Button label={t('score.undo')} icon="arrow-undo" variant="secondary" onPress={sc.undo} />
        </Card>
      ) : (
        <>
          <Card style={{ gap: 8 }}>
            <ThemedText type="small" themeColor="textSecondary">
              {t('score.pitching')} · {names[fld]}
            </ThemedText>
            <ThemedText type="headline">{label(pitcher)}</ThemedText>
            <StatCells
              cells={[
                [t('score.pitches'), pl.pc],
                [t('score.stat.ip'), inningsPitched(pl.o)],
                [t('score.stat.h'), pl.h],
                [t('score.stat.k'), pl.k],
                [t('score.stat.bb'), pl.bb],
                [t('score.stat.r'), pl.r],
              ]}
            />
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Button compact variant="secondary" label={t('score.changePitcher')} onPress={() => setSub('pit')} />
              </View>
              <View style={{ flex: 1 }}>
                <Button compact variant="secondary" label={t('score.defense')} onPress={() => setSub('def')} />
              </View>
            </View>
          </Card>
          <Card style={{ gap: 8 }}>
            <ThemedText type="small" themeColor="textSecondary">
              {t('score.atBat')} · {names[bat]} · {t('score.order', { n: s.idx[bat] + 1 })}
            </ThemedText>
            <ThemedText type="headline">{label(batter)}</ThemedText>
            <StatCells
              cells={[
                [t('score.stat.ab'), bl.ab],
                [t('score.stat.h'), bl.h],
                [t('score.stat.rbi'), bl.rbi],
                [t('score.stat.r'), bl.r],
                [t('score.stat.bb'), bl.bb],
                [t('score.stat.k'), bl.k],
              ]}
            />
          </Card>
          <View style={[styles.row, { alignItems: 'center', justifyContent: 'space-around' }]}>
            <CountDots balls={s.balls} strikes={s.strikes} outs={s.outs} />
            <Diamond bases={s.bases.map((b) => b !== null)} labels={s.bases.map((b) => (b === null ? null : String(b + 1)))} />
          </View>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button compact variant="secondary" label={t('score.pinchHit')} disabled={!bench(bat).length} onPress={() => setSub('ph')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button compact variant="secondary" label={t('score.pinchRun')} disabled={!bench(bat).length || !runners} onPress={() => setSub('pr')} />
            </View>
          </View>
          <View style={styles.row}>
            {pitchButton('ball', theme.success, '#FFFFFF')}
            {pitchButton('strike', '#F2C230', '#1B1B1B')}
            {pitchButton('foul', '#F2C230', '#1B1B1B')}
          </View>
          {group(t('score.hits'), PLAY_GROUPS.hit, theme.lamp)}
          {group(t('score.outs'), PLAY_GROUPS.out, '#D64545')}
          {group(t('score.onBase'), PLAY_GROUPS.onbase, '#8A8F98')}
          {group(t('score.running'), PLAY_GROUPS.run, '#3B82C4')}
          <Button label={t('score.undo')} icon="arrow-undo" variant="secondary" onPress={sc.undo} disabled={!sc.canUndo} />
          <Button label={t('sandlot.endEarly')} icon="flag-outline" variant="ghost" onPress={() => setSub('end')} />
        </>
      )}

      <Section title={t('score.log')}>
        <PlayLog log={s.log} players={ctx.players} />
      </Section>

      <RunnerSheet draft={draft} state={s} ctx={ctx} onChange={setDraft} onConfirm={(d) => {
        sc.push({ t: 'play', k: d.k, batter: d.batter, runners: d.runners });
        setDraft(null);
      }} />
      <SubSheet mode={sub} state={s} ctx={ctx} bench={bench} onClose={() => setSub(null)} push={(ev) => sc.push(ev)} onReload={onReload} />
    </>
  );
}

function Sheet({ visible, title, hint, children, onClose }: { visible: boolean; title: string; hint?: string; children: React.ReactNode; onClose: () => void }) {
  const theme = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: theme.background }]}>
        <ScrollView contentContainerStyle={{ gap: 12, padding: 16 }}>
          <ThemedText type="subtitle">{title}</ThemedText>
          {hint ? (
            <ThemedText type="small" themeColor="textSecondary">
              {hint}
            </ThemedText>
          ) : null}
          {children}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

// 跑者推進確認：系統預設最常見的結果，記分員只改不一樣的
function RunnerSheet({ draft, state, ctx, onChange, onConfirm }: { draft: Draft | null; state: GameState; ctx: GameContext; onChange: (d: Draft | null) => void; onConfirm: (d: Draft) => void }) {
  const { t } = useI18n();
  if (!draft) return null;
  const bat = battingSide(state);
  const label = (slot: number | null) => playerLabel(ctx.players, slot === null ? null : state.teams[bat].lu[slot]);
  const baseName = (n: number) => [t('score.out'), t('score.first'), t('score.second'), t('score.third'), t('score.scores')][n];
  const opts = (from: number) => [0, ...[1, 2, 3, 4].filter((d) => d >= Math.max(from, 1))];
  const valid = movesValid(draft.batter, draft.runners);
  return (
    <Sheet visible title={t(`score.plays.${draft.k}`)} hint={t('score.sheetHint')} onClose={() => onChange(null)}>
      {RULES[draft.k].pa && draft.batter !== null ? (
        <View style={{ gap: 6 }}>
          <ThemedText type="smallBold">{t('score.batterLine', { name: label(state.idx[bat]) })}</ThemedText>
          <Segmented wrap options={opts(0).map((d) => ({ value: String(d), label: baseName(d) }))} value={String(draft.batter)} onChange={(v) => onChange({ ...draft, batter: Number(v) })} />
        </View>
      ) : null}
      {draft.runners.map((r, i) => (
        <View key={r.base} style={{ gap: 6 }}>
          <ThemedText type="smallBold">{t('score.runnerLine', { base: baseName(r.base), name: label(state.bases[r.base - 1]) })}</ThemedText>
          <Segmented
            wrap
            options={opts(r.base).map((d) => ({ value: String(d), label: d === r.base ? t('score.stays') : baseName(d) }))}
            value={String(r.dest)}
            onChange={(v) => onChange({ ...draft, runners: draft.runners.map((x, j) => (j === i ? { ...x, dest: Number(v) } : x)) })}
          />
        </View>
      ))}
      {!valid ? <ErrorText message={t('score.sameBase')} /> : null}
      <Button label={t('score.confirm')} onPress={() => onConfirm(draft)} disabled={!valid} />
      <Button label={t('score.cancel')} variant="ghost" onPress={() => onChange(null)} />
    </Sheet>
  );
}

type Push = Parameters<ReturnType<typeof useScorer>['push']>[0];

// 換投、守備調度、代打、代跑
function SubSheet({
  mode,
  state,
  ctx,
  bench,
  onClose,
  push,
  onReload,
}: {
  mode: SubMode | null;
  state: GameState;
  ctx: GameContext;
  bench: (s: Side) => string[];
  onClose: () => void;
  push: (ev: Push) => void;
  onReload: () => void;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const [editing, setEditing] = useState<string | null>(null);
  if (!mode) return null;
  const label = (id: string | null) => playerLabel(ctx.players, id);
  const side = mode === 'ph' || mode === 'pr' ? battingSide(state) : fieldingSide(state);
  const tm = state.teams[side];
  const bn = bench(side);
  const opts = (ids: string[]) => ids.map((id) => ({ value: id, label: label(id) }));
  const close = () => {
    setEditing(null);
    onClose();
  };
  const empty = (text: string) => (
    <ThemedText type="small" themeColor="textSecondary">
      {text}
    </ThemedText>
  );
  // 比賽中途來的人：加成客串球員，直接放進替補
  const guest = <GuestAdd gameId={ctx.game.id} side={side === 0 ? 'away' : 'home'} onAdded={onReload} />;

  if (mode === 'end') {
    return (
      <Sheet visible title={t('sandlot.endEarly')} hint={t('sandlot.endHint')} onClose={close}>
        <Segmented
          wrap
          options={END_REASONS.map((r) => ({ value: r, label: t(`sandlot.end.${r}`) }))}
          value={null}
          onChange={(reason) => {
            push({ t: 'end', reason });
            close();
          }}
        />
        <Button label={t('score.cancel')} variant="secondary" onPress={close} />
      </Sheet>
    );
  }

  if (mode === 'ph') {
    return (
      <Sheet visible title={t('score.pinchHit')} hint={`${label(tm.lu[state.idx[side]])} → ${t('score.pickSub')}`} onClose={close}>
        {bn.length ? <Segmented wrap options={opts(bn)} value={null} onChange={(id) => { push({ t: 'sub', kind: 'ph', side, slot: state.idx[side], pid: id }); close(); }} /> : empty(t('score.noBench'))}
        {guest}
        <Button label={t('score.done')} variant="secondary" onPress={close} />
      </Sheet>
    );
  }
  if (mode === 'pr') {
    return (
      <Sheet visible title={t('score.pinchRun')} hint={t('score.pickRunner')} onClose={close}>
        {state.bases.every((b) => b === null) ? empty(t('score.noRunners')) : null}
        {state.bases.map((slot, i) =>
          slot === null ? null : (
            <View key={i} style={{ gap: 6 }}>
              <ThemedText type="smallBold">{t('score.runnerLine', { base: [t('score.first'), t('score.second'), t('score.third')][i], name: label(tm.lu[slot]) })}</ThemedText>
              {bn.length ? <Segmented wrap options={opts(bn)} value={null} onChange={(id) => { push({ t: 'sub', kind: 'pr', side, slot: i + 1, pid: id }); close(); }} /> : empty(t('score.noBench'))}
            </View>
          ),
        )}
        <Button label={t('score.done')} variant="secondary" onPress={close} />
      </Sheet>
    );
  }
  if (mode === 'pit') {
    const current = pitcherOf(state, side);
    const candidates = tm.lu.filter((id) => id !== current && (ctx.rules.reentry || !tm.gone.includes(id)) && !(tm.dh && tm.lu.indexOf(id) < tm.n));
    return (
      <Sheet visible title={t('score.changePitcher')} hint={t('score.pickPitcher')} onClose={close}>
        {candidates.length ? <Segmented wrap options={opts(candidates)} value={null} onChange={(id) => { push({ t: 'sub', kind: 'pit', side, pid: id }); close(); }} /> : empty(t('score.noBench'))}
        {guest}
        <Button label={t('score.done')} variant="secondary" onPress={close} />
      </Sheet>
    );
  }
  const starters = tm.lu.slice(0, tm.n);
  return (
    <Sheet visible title={t('score.defense')} hint={t('score.pickPosition')} onClose={close}>
      {starters.map((id, n) => (
        <View key={id} style={[{ gap: 8, paddingVertical: 8 }, n < starters.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border }]}>
          <View style={styles.row}>
            <ThemedText type="smallBold" style={{ flex: 1 }} numberOfLines={1}>
              {n + 1}. {label(id)}
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={() => setEditing(editing === id ? null : id)} style={[styles.posChip, { borderColor: theme.border }]}>
              <ThemedText type="smallBold">{tm.def[id] ? t(`score.pos.${tm.def[id]}`) : t('score.position')}</ThemedText>
            </Pressable>
          </View>
          {editing === id ? (
            <>
              <Segmented wrap options={POSITIONS.filter((p) => p !== 'DH' || tm.dh).map((p) => ({ value: p, label: t(`score.posLong.${p}`) }))} value={tm.def[id] || null} onChange={(p) => { push({ t: 'sub', kind: 'pos', side, pid: id, pos: p }); setEditing(null); }} />
              {bn.length ? <Segmented wrap options={opts(bn)} value={null} onChange={(b) => { push({ t: 'sub', kind: 'in', side, out: id, in: b }); setEditing(null); }} /> : null}
            </>
          ) : null}
        </View>
      ))}
      {guest}
      <Button label={t('score.done')} variant="secondary" onPress={close} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cells: { flexDirection: 'row', gap: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  play: { width: '31.5%', minHeight: 56, borderRadius: Radius.md, borderWidth: Line, borderLeftWidth: 7, alignItems: 'center', justifyContent: 'center', padding: 6 },
  pitch: { flex: 1, height: 56, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  posChip: { minWidth: 54, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.sm, borderWidth: Line },
});
