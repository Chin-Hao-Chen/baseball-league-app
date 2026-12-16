// 比賽規則：友誼賽可以自己設定，聯賽比賽沿用聯賽的規則。存在 games.rules / competitions.rules（jsonb）。
export type RulesJson = {
  innings?: number;
  designated_hitter?: boolean;
  reentry?: boolean; // 允許被換下的球員再上場
  flex_lineup?: boolean; // 打序人數不限 9 人（全員打擊、人數不足）
  time_limit?: number | null; // 時間限制（分鐘），到時由記分員手動結束比賽
};

export type GameRules = { innings: number; reentry: boolean; flexLineup: boolean; timeLimit: number | null };

// 沒有任何設定時就是正式規則：9 局、不能再上場、打序 9 人
export const STRICT_RULES: GameRules = { innings: 9, reentry: false, flexLineup: false, timeLimit: null };

// 新友誼賽的預設：草野球常見的 7 局、可再上場、打序人數不限
export const FRIENDLY_DEFAULTS: GameRules = { innings: 7, reentry: true, flexLineup: true, timeLimit: null };

// 彈性打序：最少 7 人、最多 20 人；正式規則固定 9 人
export const FLEX_MIN = 7;
export const FLEX_MAX = 20;

export const INNING_CHOICES = [5, 6, 7, 9];

export function resolveRules(own: RulesJson | null | undefined, competition: RulesJson | null | undefined): GameRules {
  const r = own ?? competition ?? {};
  return {
    innings: r.innings && r.innings > 0 ? r.innings : STRICT_RULES.innings,
    reentry: Boolean(r.reentry),
    flexLineup: Boolean(r.flex_lineup),
    timeLimit: r.time_limit && r.time_limit > 0 ? r.time_limit : null,
  };
}

export function rulesToJson(r: GameRules): RulesJson {
  return { innings: r.innings, reentry: r.reentry, flex_lineup: r.flexLineup, time_limit: r.timeLimit };
}

export const battersRange = (r: GameRules): [number, number] => (r.flexLineup ? [FLEX_MIN, FLEX_MAX] : [9, 9]);
