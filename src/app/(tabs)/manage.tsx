import { router } from 'expo-router';
import { useState } from 'react';

import { LinkRow } from '@/components/rows';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

// 管理：建立自己的聯盟／俱樂部（一人各限一個），並進入各自的管理頁
export default function ManageScreen() {
  const { session, roles, refreshRoles } = useAuth();

  if (!session) {
    return (
      <Screen title="管理">
        <Card>
          <ThemedText>登入後可以建立自己的聯盟或俱樂部。</ThemedText>
          <Button label="登入" onPress={() => router.push('/sign-in')} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen title="管理">
      {roles.league ? (
        <LinkRow href="/manage/league" title={roles.league.name} subtitle="我的聯盟：聯賽、邀請俱樂部、賽程" />
      ) : (
        <CreateForm
          title="建立聯盟"
          hint="每個帳號只能建立一個聯盟。"
          onCreate={(name) => supabase.from('leagues').insert({ name, owner_id: session.user.id })}
          onDone={refreshRoles}
        />
      )}
      {roles.club ? (
        <LinkRow href="/manage/club" title={roles.club.name} subtitle="我的俱樂部：邀請、球隊、球員、報名" />
      ) : (
        <CreateForm
          title="建立俱樂部"
          hint="每個帳號只能建立一個俱樂部。俱樂部要收到聯盟邀請才能加入聯盟。"
          onCreate={(name) => supabase.from('clubs').insert({ name, owner_id: session.user.id })}
          onDone={refreshRoles}
        />
      )}
    </Screen>
  );
}

function CreateForm({
  title,
  hint,
  onCreate,
  onDone,
}: {
  title: string;
  hint: string;
  onCreate: (name: string) => PromiseLike<{ error: { message: string } | null }>;
  onDone: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const { error } = await onCreate(name.trim());
    setBusy(false);
    if (error) setError(error.message);
    else await onDone();
  }

  return (
    <Card>
      <ThemedText type="smallBold">{title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">{hint}</ThemedText>
      <Field label="名稱" value={name} onChangeText={setName} />
      <ErrorText message={error} />
      <Button label={title} onPress={submit} busy={busy} disabled={name.trim().length < 2} />
    </Card>
  );
}
