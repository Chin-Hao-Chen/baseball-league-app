import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';

// 我的賽程：第 3 步會加上賽程列表與簽到
export default function ScheduleScreen() {
  const { session, roles } = useAuth();

  return (
    <Screen title="我的賽程">
      {!session ? (
        <Card>
          <ThemedText>登入後就能看到你球隊的賽程並簽到。</ThemedText>
          <Button label="登入" onPress={() => router.push('/sign-in')} />
        </Card>
      ) : !roles.player ? (
        <Card>
          <ThemedText>你的帳號還沒有連結球員檔案。請向俱樂部索取認領碼，到「個人」頁輸入。</ThemedText>
        </Card>
      ) : (
        <Card>
          <ThemedText type="smallBold">
            {roles.player.first_name} {roles.player.last_name}
          </ThemedText>
          <ThemedText themeColor="textSecondary">賽程與簽到功能會在下一步加入。</ThemedText>
        </Card>
      )}
    </Screen>
  );
}
