// 球員數據（移植自草野球）：從每場比賽重播出的打席紀錄累計打擊與投球成績，
// 並判定勝投、敗投、救援點、中繼點。
import { HITS, type GameState, type PlayRec, type Side } from '@/lib/scoring/engine';

export type Batting = { g: number; pa: number; ab: number; h: number; b1: number; b2: number; b3: number; hr: number; bb: number; hbp: number; k: number; sf: number; rbi: number; r: number; sb: number; cs: number };
export type Pitching = { g: number; o: number; h: number; hr: number; bb: number; hbp: number; k: number; r: number; er: number; bf: number; w: number; l: number; sv: number; hd: number; np: number };
export const emptyBatting = (): Batting => ({ g: 0, pa: 0, ab: 0, h: 0, b1: 0, b2: 0, b3: 0, hr: 0, bb: 0, hbp: 0, k: 0, sf: 0, rbi: 0, r: 0, sb: 0, cs: 0 });
export const emptyPitching = (): Pitching => ({ g: 0, o: 0, h: 0, hr: 0, bb: 0, hbp: 0, k: 0, r: 0, er: 0, bf: 0, w: 0, l: 0, sv: 0, hd: 0, np: 0 });

export type ScoredGame = { id: string; teams: [string, string]; state: GameState; final: boolean; friendly?: boolean };

// 勝投：勝隊最後一次取得領先時的己方投手；敗投是當時對方的投手
export function decisions(s: GameState): { w: string | null; l: string | null } | null {
  const [a, h] = s.score;
  if (a === h || !s.plays.length) return null;
  const sc = [0, 0];
  let last: { side: Side; pid: string | null; lp: string | null } | null = null;
  for (const p of s.plays) {
    const o = 1 - p.bat;
    const leadBefore = sc[p.bat] - sc[o] > 0;
    sc[p.bat] += p.runs;
    if (!leadBefore && sc[p.bat] - sc[o] > 0) last = { side: p.bat, pid: p.pits[p.bat], lp: p.pits[o] };
  }
  const win: Side = a > h ? 0 : 1;
  return last && last.side === win ? { w: last.pid, l: last.lp } : null;
}

// 救援點／中繼點（MLB 9.19 的簡化版，與草野球相同）
export function reliefs(s: GameState): { pid: string; t: 'sv' | 'hd' }[] {
  const out: { pid: string; t: 'sv' | 'hd' }[] = [];
  if (!s.plays.length) return out;
  type Stint = { pid: string; entry: number; rb: number; min: number; outs: number; end: number };
  const sc = [0, 0];
  const cur: (Stint | null)[] = [null, null];
  const all: Stint[][] = [[], []];
  const lead = (t: number) => sc[t] - sc[1 - t];
  for (const p of s.plays) {
    const pt = 1 - p.bat;
    if (!p.pitcher) continue;
    let c = cur[pt];
    if (!c || c.pid !== p.pitcher) {
      if (c) c.end = lead(pt);
      c = { pid: p.pitcher, entry: lead(pt), rb: p.rb, min: lead(pt), outs: 0, end: 0 };
      cur[pt] = c;
      all[pt].push(c);
    }
    c.outs += p.outs;
    sc[p.bat] += p.runs;
    for (const t of [0, 1]) if (cur[t]) cur[t]!.min = Math.min(cur[t]!.min, lead(t));
  }
  for (const t of [0, 1]) if (cur[t]) cur[t]!.end = lead(t);
  const d = decisions(s);
  const taken = new Set([d?.w, d?.l].filter(Boolean));
  const win = s.score[0] > s.score[1] ? 0 : s.score[1] > s.score[0] ? 1 : null;
  for (const t of [0, 1]) {
    all[t].forEach((c, i) => {
      if (i === 0 || taken.has(c.pid)) return;
      const last = i === all[t].length - 1;
      const tie = c.entry >= 1 && c.entry <= c.rb + 2;
      const sit = c.entry >= 1 && (c.entry <= 3 || tie);
      if (last && t === win && c.min > 0 && ((c.entry >= 1 && c.entry <= 3 && c.outs >= 3) || tie || (c.entry >= 1 && c.outs >= 9))) out.push({ pid: c.pid, t: 'sv' });
      else if (!last && sit && c.outs >= 1 && c.min > 0 && c.end > 0) out.push({ pid: c.pid, t: 'hd' });
    });
  }
  return out;
}

function addPlay(b: Batting, p: PlayRec) {
  b.pa++;
  b.rbi += p.rbi;
  switch (p.k) {
    case 'h1': b.h++; b.b1++; b.ab++; break;
    case 'h2': b.h++; b.b2++; b.ab++; break;
    case 'h3': b.h++; b.b3++; b.ab++; break;
    case 'hr': b.h++; b.hr++; b.ab++; break;
    case 'bb': case 'ibb': b.bb++; break;
    case 'hbp': b.hbp++; break;
    case 'sf': b.sf++; break;
    case 'k': case 'kd': b.k++; b.ab++; break;
    default: b.ab++;
  }
}

export type PlayerTotals = { pid: string; team: string; bat: Batting; pit: Pitching };

// 把多場比賽累計成每位球員的成績（team = 最後一次出賽的球隊）
export function aggregate(games: ScoredGame[]): Map<string, PlayerTotals> {
  const m = new Map<string, PlayerTotals>();
  const get = (pid: string, team: string) => {
    let x = m.get(pid);
    if (!x) m.set(pid, (x = { pid, team, bat: emptyBatting(), pit: emptyPitching() }));
    x.team = team;
    return x;
  };
  for (const g of games) {
    const s = g.state;
    const playedBat = new Set<string>();
    const playedPit = new Set<string>();
    for (const p of s.plays) {
      const team = g.teams[p.bat];
      if (p.batter && p.pa) {
        addPlay(get(p.batter, team).bat, p);
        playedBat.add(p.batter);
      }
      for (const id of p.scored) { get(id, team).bat.r++; playedBat.add(id); }
      for (const id of p.sb) { get(id, team).bat.sb++; playedBat.add(id); }
      for (const id of p.cs) { get(id, team).bat.cs++; playedBat.add(id); }
      if (p.pitcher) {
        const q = get(p.pitcher, g.teams[1 - p.bat]).pit;
        playedPit.add(p.pitcher);
        q.o += p.outs;
        q.r += p.runs;
        q.er += p.er;
        if (p.pa) {
          q.bf++;
          if (HITS.includes(p.k)) q.h++;
          if (p.k === 'hr') q.hr++;
          if (p.k === 'bb' || p.k === 'ibb') q.bb++;
          if (p.k === 'hbp') q.hbp++;
          if (p.k === 'k' || p.k === 'kd') q.k++;
        }
      }
    }
    for (const id of playedBat) m.get(id)!.bat.g++;
    for (const id of playedPit) {
      const q = m.get(id)!.pit;
      q.g++;
      q.np += s.pc[id] ?? 0;
    }
    if (g.final) {
      const d = decisions(s);
      if (d?.w && m.has(d.w)) m.get(d.w)!.pit.w++;
      if (d?.l && m.has(d.l)) m.get(d.l)!.pit.l++;
      for (const r of reliefs(s)) if (m.has(r.pid)) m.get(r.pid)!.pit[r.t]++;
    }
  }
  return m;
}

export const avg = (b: Batting) => (b.ab ? b.h / b.ab : null);
export const obp = (b: Batting) => {
  const d = b.ab + b.bb + b.hbp + b.sf;
  return d ? (b.h + b.bb + b.hbp) / d : null;
};
export const slg = (b: Batting) => (b.ab ? (b.b1 + 2 * b.b2 + 3 * b.b3 + 4 * b.hr) / b.ab : null);
export const ops = (b: Batting) => {
  const o = obp(b);
  const s = slg(b);
  return o === null || s === null ? null : o + s;
};
export const era = (p: Pitching) => (p.o ? (p.er * 27) / p.o : null);
export const whip = (p: Pitching) => (p.o ? ((p.bb + p.hbp + p.h) * 3) / p.o : null);
export const fmt3 = (v: number | null) => (v === null ? '—' : v.toFixed(3).replace(/^0\./, '.'));
export const fmt2 = (v: number | null) => (v === null ? '—' : v.toFixed(2));
export const ip = (o: number) => `${Math.floor(o / 3)}.${o % 3}`;

export type Category = { key: string; kind: 'bat' | 'pit'; value: (t: PlayerTotals) => number | null; fmt: (v: number) => string; asc?: boolean; qualified?: boolean };
const n = (v: number) => String(v);
export const CATEGORIES: Category[] = [
  { key: 'avg', kind: 'bat', value: (t) => avg(t.bat), fmt: (v) => fmt3(v), qualified: true },
  { key: 'hr', kind: 'bat', value: (t) => t.bat.hr || null, fmt: n },
  { key: 'rbi', kind: 'bat', value: (t) => t.bat.rbi || null, fmt: n },
  { key: 'h', kind: 'bat', value: (t) => t.bat.h || null, fmt: n },
  { key: 'r', kind: 'bat', value: (t) => t.bat.r || null, fmt: n },
  { key: 'sb', kind: 'bat', value: (t) => t.bat.sb || null, fmt: n },
  { key: 'ops', kind: 'bat', value: (t) => ops(t.bat), fmt: (v) => fmt3(v), qualified: true },
  { key: 'era', kind: 'pit', value: (t) => era(t.pit), fmt: (v) => fmt2(v), asc: true, qualified: true },
  { key: 'w', kind: 'pit', value: (t) => t.pit.w || null, fmt: n },
  { key: 'so', kind: 'pit', value: (t) => t.pit.k || null, fmt: n },
  { key: 'sv', kind: 'pit', value: (t) => t.pit.sv || null, fmt: n },
  { key: 'whip', kind: 'pit', value: (t) => whip(t.pit), fmt: (v) => fmt2(v), asc: true, qualified: true },
];

export type Ranked = { t: PlayerTotals; v: number; rank: number };

// 排行：比率類需要達到規定打席（球隊出賽數 × 2）或規定局數（球隊出賽數 × 1 局）
export function rank(totals: PlayerTotals[], cat: Category, teamGames: Record<string, number>): Ranked[] {
  const ok = (t: PlayerTotals) => {
    if (!cat.qualified) return true;
    const g = teamGames[t.team] ?? 0;
    return cat.kind === 'bat' ? t.bat.pa >= Math.max(1, g * 2) : t.pit.o >= Math.max(3, g * 3);
  };
  const list = totals
    .filter(ok)
    .map((t) => ({ t, v: cat.value(t) }))
    .filter((x): x is { t: PlayerTotals; v: number } => x.v !== null && Number.isFinite(x.v))
    .sort((a, b) => (cat.asc ? a.v - b.v : b.v - a.v));
  let r = 0;
  let last: number | null = null;
  return list.map((x, i) => {
    if (x.v !== last) {
      r = i + 1;
      last = x.v;
    }
    return { ...x, rank: r };
  });
}
