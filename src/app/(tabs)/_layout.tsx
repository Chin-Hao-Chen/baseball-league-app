import AppTabs from '@/components/app-tabs';
import { LeagueScopeProvider } from '@/lib/league-scope';

// 各分頁共用同一個聯盟選擇（Home、Games、Stats 連動）
export default function TabsLayout() {
  return (
    <LeagueScopeProvider>
      <AppTabs />
    </LeagueScopeProvider>
  );
}
