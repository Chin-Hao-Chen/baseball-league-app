import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  battingSide,
  replay,
  snapshot,
  type GameEvent,
  type GameState,
  type LineupInput,
  type Pos,
  type Side,
  type StoredEvent,
} from '@/lib/scoring/engine';
import { resolveRules, type GameRules, type RulesJson } from '@/lib/scoring/rules';
import { supabase } from '@/lib/supabase';
import { must } from '@/lib/use-load';

export type RosterPlayer = { id: string; name: string; number: string | null; positions: string[]; guest?: boolean };
export type ScoreGame = {
  id: string;
  status: string;
  scorer_user_id: string | null;
  home_team_id: string;
  away_team_id: string;
  home_score: number;
  away_score: number;
  live_state: unknown;
  competition_id: string | null;
  rules: RulesJson | null;
  home: { name: string } | null;
  away: { name: string } | null;
  competition: { rules: RulesJson | null } | null;
};
export type LineupRow = { side: 'home' | 'away'; player_id: string; batting_order: number | null; position: string | null; is_starter: boolean };
export type GameContext = {
  game: ScoreGame;
  rules: GameRules;
  innings: number;
  rosters: [RosterPlayer[], RosterPlayer[]];
  players: Record<string, RosterPlayer>;
  lineups: [LineupInput, LineupInput] | null;
  events: StoredEvent[];
  going: string[]; // 回覆「會到」的球員，排打序時優先
};

type RosterRow = { player_id: string; jersey_number: string | null; player: { id: string; first_name: string; last_name: string; positions: string[] | null; archived_at: string | null } | null };

const byNumber = (a: RosterPlayer, b: RosterPlayer) => Number(a.number ?? 999) - Number(b.number ?? 999) || a.name.localeCompare(b.name);

async function roster(teamId: string): Promise<RosterPlayer[]> {
  const rows = await must<RosterRow[]>(
    supabase.from('team_rosters').select('player_id, jersey_number, player:players(id, first_name, last_name, positions, archived_at)').eq('team_id', teamId),
  );
  return rows
    .filter((r) => !r.player?.archived_at) // 封存的球員不能再上場
    .map((r) =>
      r.player
        ? { id: r.player.id, name: `${r.player.first_name} ${r.player.last_name}`, number: r.jersey_number, positions: r.player.positions ?? [] }
        : // 看不到的未成年球員：只顯示背號
          { id: r.player_id, name: '', number: r.jersey_number, positions: [] },
    )
    .sort(byNumber);
}

type GuestRow = { id: string; first_name: string; guest_team_id: string; guest_number: string | null };

// 這場比賽的客串球員（只屬於這一場，不在球隊名單裡）
async function guests(gameId: string): Promise<GuestRow[]> {
  return must<GuestRow[]>(supabase.from('players').select('id, first_name, guest_team_id, guest_number').eq('guest_game_id', gameId).order('created_at'));
}

export const guestPlayer = (g: { id: string; first_name: string; guest_number: string | null }): RosterPlayer => ({
  id: g.id,
  name: g.first_name,
  number: g.guest_number,
  positions: [],
  guest: true,
});

// game_lineups 的資料列 → 引擎用的先發名單；沒有資料就是還沒做賽前確認
export function lineupsFromRows(rows: LineupRow[]): [LineupInput, LineupInput] | null {
  if (!rows.length) return null;
  const build = (side: 'away' | 'home'): LineupInput => {
    const mine = rows.filter((r) => r.side === side);
    const order = mine
      .filter((r) => r.is_starter && r.batting_order)
      .sort((a, b) => a.batting_order! - b.batting_order!)
      .map((r) => r.player_id);
    const def: Record<string, Pos> = {};
    for (const r of mine) if (r.is_starter && r.batting_order && r.position) def[r.player_id] = r.position as Pos;
    const pitcher = mine.find((r) => r.is_starter && !r.batting_order && r.position === 'P')?.player_id ?? null;
    const bench = mine.filter((r) => !r.is_starter).map((r) => r.player_id);
    return { order, bench, def, pitcher };
  };
  return [build('away'), build('home')];
}

type EventRow = { seq: number; payload: GameEvent };

export async function loadGameContext(gameId: string): Promise<GameContext> {
  const game = await must<ScoreGame>(
    supabase
      .from('games')
      .select(
        'id, status, scorer_user_id, home_team_id, away_team_id, home_score, away_score, live_state, competition_id, rules, home:teams!games_home_team_id_fkey(name), away:teams!games_away_team_id_fkey(name), competition:competitions(rules)',
      )
      .eq('id', gameId)
      .single(),
  );
  const [awayRoster, homeRoster, guestRows, going, lineupRows, eventRows] = await Promise.all([
    roster(game.away_team_id),
    roster(game.home_team_id),
    guests(gameId),
    // 看不到出勤（沒有權限）時就是空的，照背號排
    supabase.from('game_attendance').select('player_id').eq('game_id', gameId).eq('status', 'yes').then((r) => ((r.data ?? []) as { player_id: string }[]).map((x) => x.player_id)),
    must<LineupRow[]>(supabase.from('game_lineups').select('side, player_id, batting_order, position, is_starter').eq('game_id', gameId)),
    must<EventRow[]>(supabase.from('game_events').select('seq, payload').eq('game_id', gameId).order('seq')),
  ]);
  const away = [...awayRoster, ...guestRows.filter((g) => g.guest_team_id === game.away_team_id).map(guestPlayer)];
  const home = [...homeRoster, ...guestRows.filter((g) => g.guest_team_id === game.home_team_id).map(guestPlayer)];
  const players: Record<string, RosterPlayer> = {};
  for (const p of [...away, ...home]) players[p.id] = p;
  const rules = resolveRules(game.rules, game.competition?.rules);
  return {
    game,
    rules,
    innings: rules.innings,
    rosters: [away, home],
    players,
    lineups: lineupsFromRows(lineupRows),
    events: eventRows.map((r) => ({ seq: r.seq, ev: r.payload })),
    going,
  };
}

export const playerLabel = (players: Record<string, RosterPlayer>, id: string | null | undefined) => {
  if (!id) return '—';
  const p = players[id];
  if (!p || (!p.name && !p.number)) return '?';
  if (!p.name) return `#${p.number}`;
  return p.number ? `#${p.number} ${p.name}` : p.name;
};

// ───────────── 記分員：本機佇列＋自動同步（球場沒網路也能繼續記） ─────────────

type Op = { op: 'ins'; seq: number; ev: GameEvent; inning: number; half: 'top' | 'bottom' } | { op: 'del'; seq: number };
const queueKey = (id: string) => `score.queue.${id}`;
const cacheKey = (id: string) => `score.events.${id}`;

class SyncConflict extends Error {}

function applyOps(events: StoredEvent[], ops: Op[]): StoredEvent[] {
  let list = [...events];
  for (const o of ops) {
    if (o.op === 'ins') {
      if (!list.some((e) => e.seq === o.seq)) list.push({ seq: o.seq, ev: o.ev });
    } else list = list.filter((e) => e.seq !== o.seq);
  }
  return list.sort((a, b) => a.seq - b.seq);
}

export function useScorer(ctx: GameContext, userId: string) {
  const gameId = ctx.game.id;
  const [server, setServer] = useState<StoredEvent[]>(ctx.events);
  const [ops, setOps] = useState<Op[]>([]);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  // 不是網路問題的錯誤：'conflict' 表示另一台裝置也在記這場；其他是伺服器的錯誤訊息（例如沒有記分權限）
  const [syncError, setSyncError] = useState<string | null>(null);
  const opsRef = useRef<Op[]>([]);
  const flushing = useRef(false);

  // 啟動時讀回上次沒送出的動作；如果伺服器讀不到（離線），用快取
  useEffect(() => {
    (async () => {
      const raw = await AsyncStorage.getItem(queueKey(gameId));
      const saved: Op[] = raw ? JSON.parse(raw) : [];
      opsRef.current = saved;
      setOps(saved);
      if (!ctx.events.length) {
        const cached = await AsyncStorage.getItem(cacheKey(gameId));
        if (cached) setServer(JSON.parse(cached));
      }
      setReady(true);
    })();
  }, [gameId, ctx.events.length]);

  const events = useMemo(() => applyOps(server, ops), [server, ops]);
  const state = useMemo(() => (ctx.lineups ? replay(ctx.lineups, ctx.innings, events) : null), [ctx.lineups, ctx.innings, events]);

  const persist = useCallback(
    async (next: Op[]) => {
      opsRef.current = next;
      setOps(next);
      await AsyncStorage.setItem(queueKey(gameId), JSON.stringify(next));
    },
    [gameId],
  );

  const flush = useCallback(async () => {
    if (flushing.current || !ctx.lineups) return;
    flushing.current = true;
    try {
      let synced = server;
      while (opsRef.current.length) {
        const o = opsRef.current[0];
        if (o.op === 'ins') {
          const { error } = await supabase.from('game_events').insert({
            game_id: gameId,
            seq: o.seq,
            inning: o.inning,
            half: o.half,
            type: o.ev.t,
            payload: o.ev,
            created_by: userId,
          });
          if (error && error.code !== '23505') throw error;
          if (error) {
            // 這個序號伺服器上已經有了：內容一樣就是重送，不一樣就是別台裝置寫的
            const { data: existing, error: e2 } = await supabase.from('game_events').select('payload').eq('game_id', gameId).eq('seq', o.seq).maybeSingle();
            if (e2) throw e2;
            if (JSON.stringify(existing?.payload) !== JSON.stringify(o.ev)) throw new SyncConflict();
          }
        } else {
          const { error } = await supabase.from('game_events').delete().eq('game_id', gameId).eq('seq', o.seq);
          if (error) throw error;
        }
        synced = applyOps(synced, [o]);
        setServer(synced);
        // 上傳途中可能按了復原而改動佇列，所以用物件本身移除，不用位置
        await persist(opsRef.current.filter((x) => x !== o));
      }
      await AsyncStorage.setItem(cacheKey(gameId), JSON.stringify(synced));
      const s = replay(ctx.lineups, ctx.innings, synced);
      await supabase.rpc('update_live', { p_game_id: gameId, p_away: s.score[0], p_home: s.score[1], p_state: snapshot(s) });
      setOffline(false);
      setSyncError(null);
    } catch (e) {
      if (e instanceof SyncConflict) {
        // 以伺服器為準：重新讀取紀錄，丟掉這台還沒送出的動作
        const rows = await supabase.from('game_events').select('seq, payload').eq('game_id', gameId).order('seq');
        if (!rows.error) {
          const fresh = (rows.data as EventRow[]).map((r) => ({ seq: r.seq, ev: r.payload }));
          setServer(fresh);
          await AsyncStorage.setItem(cacheKey(gameId), JSON.stringify(fresh));
          await persist([]);
        }
        setSyncError('conflict');
        setOffline(false);
      } else if (e && typeof e === 'object' && 'code' in e && (e as { code?: string }).code) {
        // 伺服器拒絕（權限等），重試也不會成功，要讓記分員知道
        setSyncError((e as { message?: string }).message ?? 'error');
        setOffline(false);
      } else {
        setOffline(true);
      }
    } finally {
      flushing.current = false;
    }
  }, [ctx.lineups, ctx.innings, gameId, persist, server, userId]);

  // 有待送出的動作時，每 5 秒重試一次
  useEffect(() => {
    if (!ready) return;
    flush();
    if (!ops.length) return;
    const timer = setInterval(flush, 5000);
    return () => clearInterval(timer);
  }, [ready, ops.length, flush]);

  const push = useCallback(
    async (ev: GameEvent) => {
      if (!state) return;
      const seq = (events.at(-1)?.seq ?? 0) + 1;
      await persist([...opsRef.current, { op: 'ins', seq, ev, inning: state.inning, half: state.top ? 'top' : 'bottom' }]);
    },
    [events, persist, state],
  );

  const undo = useCallback(async () => {
    const last = events.at(-1);
    if (!last) return;
    const pending = opsRef.current.findIndex((o) => o.op === 'ins' && o.seq === last.seq);
    // 第一筆可能正在上傳，伺服器可能已經收到：改成排一筆刪除，而不是直接拿掉
    const inFlight = pending === 0 && flushing.current;
    if (pending >= 0 && !inFlight) await persist(opsRef.current.filter((_, i) => i !== pending));
    else await persist([...opsRef.current, { op: 'del', seq: last.seq }]);
  }, [events, persist]);

  const finish = useCallback(async () => {
    if (!state) return null;
    await flush();
    if (opsRef.current.length) return 'offline';
    const { error } = await supabase.rpc('finish_game', { p_game_id: gameId, p_away: state.score[0], p_home: state.score[1], p_state: snapshot(state) });
    if (error) return error.message;
    await AsyncStorage.multiRemove([queueKey(gameId), cacheKey(gameId)]);
    return null;
  }, [flush, gameId, state]);

  return { state, events, ready, pending: ops.length, offline, syncError, push, undo, finish, canUndo: events.length > 0 };
}

// ───────────── 觀看：讀事件並即時更新 ─────────────

export function useGameFeed(gameId: string) {
  const [ctx, setCtx] = useState<GameContext | null>(null);
  const load = useCallback(async () => {
    try {
      setCtx(await loadGameContext(gameId));
    } catch {
      // 讀不到就維持上一次的畫面
    }
  }, [gameId]);

  useEffect(() => {
    loadGameContext(gameId)
      .then(setCtx)
      .catch(() => {});
    const channel = supabase
      .channel(`game-${gameId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_events', filter: `game_id=eq.${gameId}` }, () => load())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${gameId}` }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [gameId, load]);

  const state: GameState | null = useMemo(
    () => (ctx?.lineups ? replay(ctx.lineups, ctx.innings, ctx.events) : null),
    [ctx],
  );
  return { ctx, state, reload: load };
}

export const sideName = (ctx: GameContext, side: Side) => (side === 0 ? ctx.game.away?.name : ctx.game.home?.name) ?? '?';
export const battingName = (ctx: GameContext, s: GameState) => sideName(ctx, battingSide(s));

// ───────────── 數據：把多場比賽重播後累計 ─────────────

// 聯賽比賽一律計入個人數據；友誼賽看建立時的設定（counts_for_stats）
type StatGameRow = {
  id: string;
  status: string;
  home_team_id: string;
  away_team_id: string;
  competition_id: string | null;
  rules: RulesJson | null;
  competition: { rules: RulesJson | null } | null;
};
export type StatsBundle = {
  games: import('@/lib/scoring/stats').ScoredGame[];
  names: Record<string, string>;
  teamNames: Record<string, string>;
  teamGames: Record<string, number>;
};

export async function loadScoredGames(filter: { competitionId: string } | { playerId: string }): Promise<StatsBundle> {
  let ids: string[];
  if ('competitionId' in filter) {
    const rows = await must<{ id: string }[]>(supabase.from('games').select('id').eq('competition_id', filter.competitionId).in('status', ['live', 'final']));
    ids = rows.map((r) => r.id);
  } else {
    const rows = await must<{ game_id: string }[]>(supabase.from('game_lineups').select('game_id').eq('player_id', filter.playerId));
    ids = [...new Set(rows.map((r) => r.game_id))];
  }
  if (!ids.length) return { games: [], names: {}, teamNames: {}, teamGames: {} };
  const [games, lineupRows, eventRows] = await Promise.all([
    must<StatGameRow[]>(
      supabase
        .from('games')
        .select('id, status, home_team_id, away_team_id, competition_id, rules, competition:competitions(rules)')
        .in('id', ids)
        .in('status', ['live', 'final'])
        .eq('counts_for_stats', true),
    ),
    must<(LineupRow & { game_id: string })[]>(supabase.from('game_lineups').select('game_id, side, player_id, batting_order, position, is_starter').in('game_id', ids)),
    must<(EventRow & { game_id: string })[]>(supabase.from('game_events').select('game_id, seq, payload').in('game_id', ids).order('seq')),
  ]);
  const scored = games.flatMap((g) => {
    const lu = lineupsFromRows(lineupRows.filter((r) => r.game_id === g.id));
    if (!lu) return [];
    const ev = eventRows.filter((r) => r.game_id === g.id).map((r) => ({ seq: r.seq, ev: r.payload }));
    const innings = resolveRules(g.rules, g.competition?.rules).innings;
    return [{ id: g.id, teams: [g.away_team_id, g.home_team_id] as [string, string], state: replay(lu, innings, ev), final: g.status === 'final', friendly: g.competition_id === null }];
  });
  const playerIds = [...new Set(lineupRows.map((r) => r.player_id))];
  const teamIds = [...new Set(games.flatMap((g) => [g.home_team_id, g.away_team_id]))];
  const [players, teams] = await Promise.all([
    playerIds.length ? must<{ id: string; first_name: string; last_name: string }[]>(supabase.from('players').select('id, first_name, last_name').in('id', playerIds)) : [],
    must<{ id: string; name: string }[]>(supabase.from('teams').select('id, name').in('id', teamIds)),
  ]);
  const teamGames: Record<string, number> = {};
  for (const g of scored) if (g.final) for (const t of g.teams) teamGames[t] = (teamGames[t] ?? 0) + 1;
  return {
    games: scored,
    names: Object.fromEntries(players.map((p) => [p.id, `${p.first_name} ${p.last_name}`.trim()])),
    teamNames: Object.fromEntries(teams.map((t) => [t.id, t.name])),
    teamGames,
  };
}
