import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, Grow, IconTile, Row } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

// 連結球員檔案：優先顯示俱樂部用 Email 建立的檔案（本人確認），否則輸入認領碼。
// 每個俱樂部可以各連結一個（同時在幾支草野球隊打球）
export function PlayerLink({ showLinked = true }: { showLinked?: boolean }) {
  const { t } = useI18n();
  const { session, roles, invites, refreshRoles } = useAuth();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const linked = showLinked
    ? roles.players.map((p) => (
        <Card key={p.id}>
          <Row gap={12}>
            <IconTile name="checkmark-circle" tone="success" />
            <Grow>
              <ThemedText>{t('welcome.linked', { name: `${p.first_name} ${p.last_name}`, club: p.club?.name ?? '' })}</ThemedText>
            </Grow>
          </Row>
        </Card>
      ))
    : null;

  async function run(call: PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setError(null);
    const { error } = await call;
    setBusy(false);
    if (error) setError(error.message === 'already linked' ? 'errors.alreadyLinked' : error.message);
    else await refreshRoles();
  }

  const invite = invites.find((i) => !dismissed.includes(i.player_id));
  if (invite) {
    return (
      <>
        {linked}
        <Card>
          <Row gap={12}>
            <IconTile name="person-circle" tone="accent" />
            <Grow>
              <ThemedText type="headline">{t('welcome.inviteTitle')}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t('welcome.invite', { club: invite.club_name, name: `${invite.first_name} ${invite.last_name}` })}
              </ThemedText>
            </Grow>
          </Row>
          <ErrorText message={error} />
          <Row>
            <Grow>
              <Button
                icon="checkmark"
                label={t('welcome.inviteYes')}
                busy={busy}
                onPress={() => run(supabase.rpc('accept_player_invite', { p_player_id: invite.player_id }))}
              />
            </Grow>
            <Grow>
              <Button label={t('welcome.inviteNo')} variant="secondary" onPress={() => setDismissed((d) => [...d, invite.player_id])} />
            </Grow>
          </Row>
        </Card>
      </>
    );
  }

  return (
    <>
      {linked}
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          {roles.players.length ? t('sandlot.linkAnother') : t('welcome.noInvite', { email: session?.user.email ?? '' })}
        </ThemedText>
        <Field label={t('profile.claimCode')} value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} />
        <ErrorText message={error} />
        <Button
          icon="link"
          label={t('profile.claimButton')}
          busy={busy}
          disabled={code.trim().length < 6}
          onPress={() => run(supabase.rpc('claim_player', { p_code: code.trim() }))}
        />
      </Card>
    </>
  );
}
