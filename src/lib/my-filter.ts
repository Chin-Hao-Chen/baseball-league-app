import { supabase } from '@/lib/supabase';
import type { Roles } from '@/lib/auth';

// 「我的比賽」＝我（或孩子）所屬球隊、追蹤的球隊、追蹤的聯盟的比賽。
// 回傳給 supabase .or() 用的條件字串；沒有任何關聯時回傳 null。
export async function myGamesFilter(roles: Roles, follows: { leagues: Set<string>; teams: Set<string> }): Promise<string | null> {
  const playerIds = [roles.player?.id, ...roles.children.map((c) => c.id)].filter(Boolean) as string[];
  const teamIds = new Set(follows.teams);
  if (playerIds.length) {
    const { data } = await supabase.from('team_rosters').select('team_id').in('player_id', playerIds);
    for (const r of data ?? []) teamIds.add(r.team_id as string);
  }
  const competitionIds: string[] = [];
  if (follows.leagues.size) {
    const { data } = await supabase.from('competitions').select('id').in('league_id', [...follows.leagues]);
    for (const c of data ?? []) competitionIds.push(c.id as string);
  }
  const parts: string[] = [];
  if (teamIds.size) {
    const list = [...teamIds].join(',');
    parts.push(`home_team_id.in.(${list})`, `away_team_id.in.(${list})`);
  }
  if (competitionIds.length) parts.push(`competition_id.in.(${competitionIds.join(',')})`);
  return parts.length ? parts.join(',') : null;
}
