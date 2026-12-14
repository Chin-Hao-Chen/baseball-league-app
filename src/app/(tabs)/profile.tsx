import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function ProfileScreen() {
  const { session, roles, refreshRoles, signOut } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) {
    return (
      <Screen title="個人">
        <Card>
          <ThemedText>球迷不用登入也能看比賽。球員和管理員請先登入。</ThemedText>
          <Button label="登入或註冊" onPress={() => router.push('/sign-in')} />
        </Card>
      </Screen>
    );
  }

  async function claim() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('claim_player', { p_code: code.trim() });
    setBusy(false);
    if (error) setError(error.message === 'invalid code' ? '認領碼不正確或已被使用' : error.message);
    else await refreshRoles();
  }

  return (
    <Screen title="個人">
      <Card>
        <ThemedText type="small" themeColor="textSecondary">登入帳號</ThemedText>
        <ThemedText type="smallBold">{session.user.email}</ThemedText>
      </Card>
      {roles.player ? (
        <Card>
          <ThemedText type="small" themeColor="textSecondary">我的球員檔案</ThemedText>
          <ThemedText type="smallBold">
            {roles.player.first_name} {roles.player.last_name}
          </ThemedText>
        </Card>
      ) : (
        <Card>
          <ThemedText type="smallBold">認領球員檔案</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">輸入俱樂部給你的認領碼，就能自己簽到和查看成績。</ThemedText>
          <Field label="認領碼" value={code} onChangeText={setCode} autoCapitalize="none" />
          <ErrorText message={error} />
          <Button label="認領" onPress={claim} busy={busy} disabled={code.trim().length < 6} />
        </Card>
      )}
      <Button label="登出" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
