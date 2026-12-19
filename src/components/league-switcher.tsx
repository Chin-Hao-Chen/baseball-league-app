import { Segmented } from '@/components/ui';
import { useLeagueScope } from '@/lib/league-scope';

// 頂部聯盟切換列（與 Home 同一組選擇）；只有一個聯盟可看時不顯示
export function LeagueSwitcher() {
  const { shownLeagues, switchable, league, pickLeague } = useLeagueScope();
  if (!switchable) return null;
  return <Segmented scroll options={shownLeagues.map((l) => ({ value: l.id, label: l.name }))} value={league?.id ?? null} onChange={pickLeague} />;
}
