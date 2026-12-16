// 逐球記分引擎（移植自草野球）：輸入先發名單與事件，重播出比賽狀態。
// 純 TypeScript、不依賴 React Native，記分頁、觀看頁、數據頁都用同一套邏輯。

export type Side = 0 | 1; // 0 = 客隊（上半局進攻），1 = 主隊
export const POSITIONS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'] as const;
export type Pos = (typeof POSITIONS)[number];
export const FIELD_POSITIONS: Pos[] = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];

export type PlayKey =
  | 'h1' | 'h2' | 'h3' | 'hr'
  | 'k' | 'go' | 'fo' | 'sf' | 'dp' | 'tp' | 'kd'
  | 'bb' | 'ibb' | 'hbp' | 'err' | 'fc'
  | 'sb' | 'cs' | 'wp' | 'pk';

export type RunnerMove = { base: 1 | 2 | 3; dest: number }; // dest：0 出局、1-3 壘包、4 得分
export type GameEvent =
  | { t: 'pitch'; k: 'ball' | 'strike' | 'foul' }
  | { t: 'play'; k: PlayKey; batter: number | null; runners: RunnerMove[] }
  | { t: 'sub'; kind: 'pit'; side: Side; pid: string }
  | { t: 'sub'; kind: 'ph' | 'pr'; side: Side; slot: number; pid: string }
  | { t: 'sub'; kind: 'pos'; side: Side; pid: string; pos: Pos }
  | { t: 'sub'; kind: 'in'; side: Side; out: string; in: string }
  | { t: 'end'; reason: EndReason };

// 提前結束比賽的原因（草野球常見：時間到、下雨、提前結束）
export const END_REASONS = ['time', 'rain', 'called', 'other'] as const;
export type EndReason = (typeof END_REASONS)[number];

export type StoredEvent = { seq: number; ev: GameEvent };

// 賽前確認的結果：打序（通常 9 人，草野球可以更多或更少）、替補、守位；有指定打擊時另外指定不打擊的先發投手
export type LineupInput = { order: string[]; bench: string[]; def: Record<string, Pos>; pitcher: string | null };

// lu 前 n 位是打序，其餘是替補
export type TeamState = { lu: string[]; n: number; def: Record<string, Pos | ''>; pit: string | null; gone: string[]; dh: boolean };

// 一個打席或跑壘事件的結果，數據計算都從這裡來
export type PlayRec = {
  seq: number;
  k: PlayKey;
  inning: number;
  top: boolean;
  bat: Side;
  batter: string | null;
  pitcher: string | null;
  pits: [string | null, string | null];
  rbi: number;
  scored: string[];
  sb: string[];
  cs: string[];
  outs: number;
  runs: number;
  er: number;
  rb: number; // 事件發生前壘上的跑者數
  pa: boolean;
};

export type LogEntry =
  | { seq: number; kind: 'play'; k: PlayKey; inning: number; top: boolean; batter: string | null; runs: number }
  | { seq: number; kind: 'side'; inning: number; top: boolean }
  | { seq: number; kind: 'sub'; sub: 'pit' | 'ph' | 'pr' | 'pos' | 'in'; side: Side; a: string | null; b: string | null; pos?: Pos }
  | { seq: number; kind: 'end'; away: number; home: number; reason?: EndReason };

export type GameState = {
  innings: number;
  inning: number;
  top: boolean;
  outs: number;
  balls: number;
  strikes: number;
  bases: (number | null)[]; // 各壘上跑者在打序中的位置
  idx: [number, number]; // 兩隊下一位打者在打序中的位置
  runs: [number[], number[]]; // 每局得分
  hits: [number, number];
  errors: [number, number];
  score: [number, number];
  over: boolean;
  endReason: EndReason | null; // 手動結束時的原因
  teams: [TeamState, TeamState];
  pc: Record<string, number>; // 每位投手的投球數
  plays: PlayRec[];
  log: LogEntry[]; // 新的在前
};

// 各打擊結果的預設跑者推進（跟草野球相同）
type Rule = { bd?: number; pa?: boolean; rd?: (b: number) => number; fix?: (rs: RunnerMove[]) => void; direct?: boolean };
const force = (rs: RunnerMove[]) => {
  let e = 1;
  for (const r of rs) {
    if (r.base === e) {
      r.dest = r.base + 1;
      e++;
    } else {
      r.dest = r.base;
      e = 99;
    }
  }
};
export const RULES: Record<PlayKey, Rule> = {
  h1: { bd: 1, pa: true, rd: (b) => (b === 1 ? 2 : 4) },
  h2: { bd: 2, pa: true, rd: (b) => (b === 1 ? 3 : 4) },
  h3: { bd: 3, pa: true, rd: () => 4 },
  hr: { bd: 4, pa: true, rd: () => 4, direct: true },
  k: { bd: 0, pa: true, rd: (b) => b, direct: true },
  go: { bd: 0, pa: true, rd: (b) => b },
  fo: { bd: 0, pa: true, rd: (b) => b },
  sf: { bd: 0, pa: true, rd: (b) => Math.min(b + 1, 4) },
  dp: { bd: 0, pa: true, rd: (b) => b, fix: (rs) => void (rs[0].dest = 0) },
  tp: { bd: 0, pa: true, rd: (b) => b, fix: (rs) => { rs[0].dest = 0; rs[1].dest = 0; } },
  kd: { bd: 1, pa: true, direct: true, fix: force },
  bb: { bd: 1, pa: true, direct: true, fix: force },
  ibb: { bd: 1, pa: true, direct: true, fix: force },
  hbp: { bd: 1, pa: true, direct: true, fix: force },
  err: { bd: 1, pa: true, rd: (b) => Math.min(b + 1, 4) },
  fc: { bd: 1, pa: true, rd: (b) => b, fix: (rs) => void (rs[0].dest = 0) },
  sb: { rd: (b) => b, fix: (rs) => void (rs[0].dest = rs[0].base + 1) },
  cs: { rd: (b) => b, fix: (rs) => void (rs[0].dest = 0) },
  wp: { rd: (b) => Math.min(b + 1, 4) },
  pk: { rd: (b) => b, fix: (rs) => void (rs[0].dest = 0) },
};

export const PLAY_GROUPS: Record<'hit' | 'out' | 'onbase' | 'run', PlayKey[]> = {
  hit: ['h1', 'h2', 'h3', 'hr'],
  out: ['go', 'fo', 'sf', 'dp', 'tp', 'kd'],
  onbase: ['ibb', 'hbp', 'err', 'fc'],
  run: ['sb', 'cs', 'wp', 'pk'],
};
export const HITS: PlayKey[] = ['h1', 'h2', 'h3', 'hr'];

export function initialState(lineups: [LineupInput, LineupInput], innings: number): GameState {
  const team = (l: LineupInput): TeamState => {
    const dh = Object.values(l.def).includes('DH');
    const lu = [...l.order, ...l.bench.filter((p) => !l.order.includes(p))];
    const def: Record<string, Pos | ''> = { ...l.def };
    const pit = dh ? l.pitcher : (l.order.find((p) => l.def[p] === 'P') ?? null);
    if (dh && pit && !lu.includes(pit)) lu.push(pit);
    return { lu, n: Math.max(l.order.length, 1), def, pit, gone: [], dh };
  };
  return {
    innings,
    inning: 1,
    top: true,
    outs: 0,
    balls: 0,
    strikes: 0,
    bases: [null, null, null],
    idx: [0, 0],
    runs: [[0], []],
    hits: [0, 0],
    errors: [0, 0],
    score: [0, 0],
    over: false,
    endReason: null,
    teams: [team(lineups[0]), team(lineups[1])],
    pc: {},
    plays: [],
    log: [],
  };
}

export const battingSide = (s: GameState): Side => (s.top ? 0 : 1);
export const fieldingSide = (s: GameState): Side => (s.top ? 1 : 0);
export const batterAt = (s: GameState, side: Side, i: number) => s.teams[side].lu[i] ?? null;
export const currentBatter = (s: GameState) => batterAt(s, battingSide(s), s.idx[battingSide(s)]);

export function pitcherOf(s: GameState, side: Side): string | null {
  const t = s.teams[side];
  if (!t.dh) {
    const p = t.lu.slice(0, t.n).find((id) => t.def[id] === 'P');
    if (p) return p;
  }
  return t.pit;
}

export const runnersOn = (s: GameState) => s.bases.filter((b) => b !== null).length;

// 按下打擊結果時的預設推進，讓記分員只需要修改不一樣的地方
export function defaultPlay(s: GameState, k: PlayKey): { batter: number | null; runners: RunnerMove[]; direct: boolean } {
  const r = RULES[k];
  const runners: RunnerMove[] = [];
  s.bases.forEach((w, i) => {
    if (w !== null) runners.push({ base: (i + 1) as 1 | 2 | 3, dest: i + 1 });
  });
  for (const m of runners) if (r.rd) m.dest = r.rd(m.base);
  if (runners.length && r.fix) r.fix(runners);
  return { batter: r.bd ?? null, runners, direct: !runners.length || !!r.direct };
}

// 這個按鈕目前能不能按（例如沒有跑者時不能盜壘）
export function playAllowed(s: GameState, k: PlayKey): boolean {
  const rs = runnersOn(s);
  if (PLAY_GROUPS.run.includes(k)) return rs > 0;
  if (k === 'dp') return rs > 0 && s.outs < 2;
  if (k === 'tp') return rs >= 2 && s.outs < 1;
  if (k === 'fc') return rs > 0;
  if (k === 'sf') return rs > 0 && s.outs < 2;
  if (k === 'kd') return s.strikes >= 2;
  return true;
}

// 兩名跑者停在同一個壘包就是不合法的推進
export function movesValid(batter: number | null, runners: RunnerMove[]): boolean {
  const seen = new Set<number>();
  for (const d of [batter, ...runners.map((r) => r.dest)]) {
    if (d === null || d < 1 || d > 3) continue;
    if (seen.has(d)) return false;
    seen.add(d);
  }
  return true;
}

function addPitch(s: GameState) {
  const id = pitcherOf(s, fieldingSide(s)) ?? '_';
  s.pc[id] = (s.pc[id] ?? 0) + 1;
}

function commitPlay(s: GameState, seq: number, k: PlayKey, batterDest: number | null, moves: RunnerMove[]) {
  const t = battingSide(s);
  const rule = RULES[k];
  if ((rule.pa && k !== 'ibb') || k === 'wp') addPitch(s);
  const before = runnersOn(s);
  const pid = (i: number | null) => (i === null ? null : batterAt(s, t, i));
  const batterIdx = rule.pa ? s.idx[t] : null;
  const all: { who: number; dest: number }[] = [];
  if (batterIdx !== null && batterDest !== null) all.push({ who: batterIdx, dest: batterDest });
  for (const m of moves) {
    const w = s.bases[m.base - 1];
    if (w !== null) all.push({ who: w, dest: m.dest });
  }
  // 沒被提到的跑者留在原壘
  const moved = new Set(moves.map((m) => m.base));
  s.bases.forEach((w, i) => {
    if (w !== null && !moved.has((i + 1) as 1 | 2 | 3)) all.push({ who: w, dest: i + 1 });
  });
  let outs = 0;
  let runs = 0;
  const nb: (number | null)[] = [null, null, null];
  const scored: string[] = [];
  for (const r of all) {
    if (r.dest === 0) outs++;
    else if (r.dest >= 4) {
      runs++;
      const p = pid(r.who);
      if (p) scored.push(p);
    } else nb[r.dest - 1] = r.who;
  }
  const sb: string[] = [];
  const cs: string[] = [];
  if (k === 'sb') for (const m of moves) if (m.dest > m.base) { const p = pid(s.bases[m.base - 1]); if (p) sb.push(p); }
  if (k === 'cs') for (const m of moves) if (m.dest === 0) { const p = pid(s.bases[m.base - 1]); if (p) cs.push(p); }

  const pits: [string | null, string | null] = [pitcherOf(s, 0), pitcherOf(s, 1)];
  const batter = batterIdx !== null ? pid(batterIdx) : null;
  s.plays.push({
    seq,
    k,
    inning: s.inning,
    top: s.top,
    bat: t,
    batter,
    pitcher: pitcherOf(s, fieldingSide(s)),
    pits,
    rbi: batter && k !== 'dp' && k !== 'tp' && k !== 'err' ? runs : 0,
    scored,
    sb,
    cs,
    outs,
    runs,
    er: k === 'err' ? 0 : runs,
    rb: before,
    pa: !!rule.pa,
  });
  s.log.unshift({ seq, kind: 'play', k, inning: s.inning, top: s.top, batter, runs });

  s.outs += outs;
  s.runs[t][s.inning - 1] = (s.runs[t][s.inning - 1] ?? 0) + runs;
  s.score[t] += runs;
  s.bases = nb;
  if (HITS.includes(k)) s.hits[t]++;
  if (k === 'err') s.errors[fieldingSide(s)]++;
  if (rule.pa) {
    s.idx[t] = (s.idx[t] + 1) % s.teams[t].n;
    s.balls = 0;
    s.strikes = 0;
  }

  const [away, home] = s.score;
  if (s.outs >= 3) {
    s.log.unshift({ seq, kind: 'side', inning: s.inning, top: s.top });
    s.outs = 0;
    s.bases = [null, null, null];
    s.balls = 0;
    s.strikes = 0;
    if (s.top) {
      if (s.inning >= s.innings && home > away) s.over = true;
      else s.top = false;
    } else if (s.inning >= s.innings && away !== home) s.over = true;
    else {
      s.top = true;
      s.inning++;
    }
    if (!s.over) {
      const b = battingSide(s);
      if (s.runs[b][s.inning - 1] === undefined) s.runs[b][s.inning - 1] = 0;
    }
  } else if (!s.top && s.inning >= s.innings && home > away) s.over = true; // 再見安打
  if (s.over) s.log.unshift({ seq, kind: 'end', away: s.score[0], home: s.score[1] });
}

function transferPos(t: TeamState, oldId: string, newId: string) {
  const pos = t.def[oldId] ?? '';
  t.def[newId] = pos;
  t.def[oldId] = '';
  if (!t.gone.includes(oldId)) t.gone.push(oldId);
  if (pos === 'P' && !t.dh) t.pit = newId;
}

function swapIn(t: TeamState, slot: number, pid: string) {
  const old = t.lu[slot];
  const j = t.lu.indexOf(pid);
  if (!old || j < 0) return null;
  t.lu[slot] = pid;
  t.lu[j] = old;
  transferPos(t, old, pid);
  return old;
}

function applySub(s: GameState, seq: number, e: Extract<GameEvent, { t: 'sub' }>) {
  const t = s.teams[e.side];
  if (e.kind === 'pit') {
    const old = pitcherOf(s, e.side);
    if (!t.dh && old && t.lu.indexOf(old) >= 0 && t.lu.indexOf(old) < t.n) {
      const io = t.lu.indexOf(old);
      const inw = t.lu.indexOf(e.pid);
      if (inw >= 0 && inw < t.n) {
        t.def[old] = t.def[e.pid] ?? '';
        t.def[e.pid] = 'P';
      } else {
        t.lu[io] = e.pid;
        if (inw >= 0) t.lu[inw] = old;
        else t.lu.push(old);
        t.def[e.pid] = 'P';
        t.def[old] = '';
        if (!t.gone.includes(old)) t.gone.push(old);
      }
    } else if (!t.dh) t.def[e.pid] = 'P';
    else {
      if (old && !t.gone.includes(old) && s.plays.some((p) => p.pitcher === old)) t.gone.push(old);
      if (!t.lu.includes(e.pid)) t.lu.push(e.pid);
    }
    t.pit = e.pid;
    s.log.unshift({ seq, kind: 'sub', sub: 'pit', side: e.side, a: old, b: e.pid });
  } else if (e.kind === 'ph' || e.kind === 'pr') {
    const slot = e.kind === 'ph' ? e.slot : (s.bases[e.slot - 1] ?? -1);
    if (slot < 0) return;
    const old = swapIn(t, slot, e.pid);
    s.log.unshift({ seq, kind: 'sub', sub: e.kind, side: e.side, a: old, b: e.pid });
  } else if (e.kind === 'pos') {
    const starters = t.lu.slice(0, t.n);
    const other = starters.find((i) => i !== e.pid && t.def[i] === e.pos);
    if (other) t.def[other] = t.def[e.pid] ?? '';
    t.def[e.pid] = e.pos;
    if (!t.dh) {
      const p = starters.find((i) => t.def[i] === 'P');
      if (p) t.pit = p;
    }
    s.log.unshift({ seq, kind: 'sub', sub: 'pos', side: e.side, a: e.pid, b: other ?? null, pos: e.pos });
  } else if (e.kind === 'in') {
    const slot = t.lu.indexOf(e.out);
    if (slot < 0 || slot >= t.n) return;
    swapIn(t, slot, e.in);
    s.log.unshift({ seq, kind: 'sub', sub: 'in', side: e.side, a: e.out, b: e.in });
  }
}

export function applyEvent(s: GameState, { seq, ev }: StoredEvent): void {
  if (ev.t === 'end') {
    // 手動結束：比分照目前為止，可以是和局
    if (s.over) return;
    s.over = true;
    s.endReason = ev.reason;
    s.log.unshift({ seq, kind: 'end', away: s.score[0], home: s.score[1], reason: ev.reason });
    return;
  }
  if (s.over) return; // 比賽結束後的事件不再計入
  if (ev.t === 'pitch') {
    if (ev.k === 'ball') {
      if (s.balls + 1 >= 4) {
        const d = defaultPlay(s, 'bb');
        commitPlay(s, seq, 'bb', d.batter, d.runners);
      } else {
        s.balls++;
        addPitch(s);
      }
    } else if (ev.k === 'strike') {
      if (s.strikes + 1 >= 3) commitPlay(s, seq, 'k', 0, []);
      else {
        s.strikes++;
        addPitch(s);
      }
    } else {
      if (s.strikes < 2) s.strikes++;
      addPitch(s);
    }
  } else if (ev.t === 'play') commitPlay(s, seq, ev.k, RULES[ev.k].pa ? ev.batter : null, ev.runners);
  else applySub(s, seq, ev);
}

export function replay(lineups: [LineupInput, LineupInput], innings: number, events: StoredEvent[]): GameState {
  const s = initialState(lineups, innings);
  for (const e of [...events].sort((a, b) => a.seq - b.seq)) applyEvent(s, e);
  return s;
}

// 寫進 games.live_state 的精簡快照，比賽列表與觀看頁不用重播就能顯示
export type LiveSnapshot = {
  inning: number;
  top: boolean;
  outs: number;
  balls: number;
  strikes: number;
  bases: boolean[];
  runs: [number[], number[]];
  hits: [number, number];
  errors: [number, number];
  over: boolean;
};
export const snapshot = (s: GameState): LiveSnapshot => ({
  inning: s.inning,
  top: s.top,
  outs: s.outs,
  balls: s.balls,
  strikes: s.strikes,
  bases: s.bases.map((b) => b !== null),
  runs: s.runs,
  hits: s.hits,
  errors: s.errors,
  over: s.over,
});
