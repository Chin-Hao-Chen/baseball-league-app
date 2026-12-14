import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { friendlyError, must, useLoad } from '@/lib/use-load';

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
        <>
          <Card>
            <ThemedText type="small" themeColor="textSecondary">我的球員檔案</ThemedText>
            <ThemedText type="smallBold">
              {roles.player.first_name} {roles.player.last_name}
            </ThemedText>
          </Card>
          <TransferRequest playerId={roles.player.id} fromClubId={roles.player.club_id} />
        </>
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

type Transfer = { id: string; status: string; to_club: { name: string } | null };

// 球員申請轉到另一個俱樂部，由新俱樂部核准
function TransferRequest({ playerId, fromClubId }: { playerId: string; fromClubId: string }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { data: pending, reload } = useLoad(
    () =>
      must<Transfer[]>(
        supabase
          .from('club_transfer_requests')
          .select('id, status, to_club:clubs!club_transfer_requests_to_club_id_fkey(name)')
          .eq('player_id', playerId)
          .eq('status', 'pending'),
      ),
    [playerId],
  );

  async function search() {
    const { data } = await supabase.from('clubs').select('id, name').ilike('name', `%${query.trim()}%`).neq('id', fromClubId).limit(10);
    setResults(data ?? []);
  }

  async function request(toClubId: string) {
    const { error } = await supabase
      .from('club_transfer_requests')
      .insert({ player_id: playerId, from_club_id: fromClubId, to_club_id: toClubId });
    setError(error ? friendlyError(error.message) : null);
    setResults([]);
    reload();
  }

  const current = pending?.[0];
  return (
    <Card>
      <ThemedText type="smallBold">申請轉會</ThemedText>
      {current ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">已申請轉到 {current.to_club?.name}，等待對方核准。</ThemedText>
          <Button
            label="取消申請"
            variant="secondary"
            onPress={async () => {
              await supabase.from('club_transfer_requests').update({ status: 'cancelled' }).eq('id', current.id);
              reload();
            }}
          />
        </>
      ) : (
        <>
          <Field label="要轉入的俱樂部" value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" />
          <Button label="搜尋" variant="secondary" onPress={search} disabled={query.trim().length < 2} />
          {results.map((c) => (
            <Button key={c.id} label={`申請轉到 ${c.name}`} onPress={() => request(c.id)} />
          ))}
        </>
      )}
      <ErrorText message={error} />
    </Card>
  );
}
