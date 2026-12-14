import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, Card, ErrorText, Field, Grow, IconTile, ListItem, Row, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

// 家長：列出已連結的孩子、確認俱樂部用家長 Email 登記的孩子、或輸入孩子的認領碼
export function GuardianLink({ showChildren = true }: { showChildren?: boolean }) {
  const { t } = useI18n();
  const { session, roles, guardianInvites, refreshRoles } = useAuth();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(call: PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setError(null);
    const { error } = await call;
    setBusy(false);
    if (error) setError(error.message);
    else {
      setCode('');
      await refreshRoles();
    }
  }

  const invite = guardianInvites.find((i) => !dismissed.includes(i.player_id));
  const codeForm = (
    <>
      <ThemedText type="small" themeColor="textSecondary">
        {t('guardian.noInvite', { email: session?.user.email ?? '' })}
      </ThemedText>
      <Field label={t('profile.claimCode')} value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} />
      <ErrorText message={error} />
      <Button
        icon="person-add"
        label={t('guardian.claimButton')}
        busy={busy}
        disabled={code.trim().length < 6}
        onPress={() => run(supabase.rpc('claim_as_guardian', { p_code: code.trim() }))}
      />
    </>
  );

  return (
    <>
      {showChildren &&
        roles.children.map((c) => (
          <ListItem
            key={c.id}
            leading={<TeamBadge name={`${c.first_name} ${c.last_name}`} />}
            title={`${c.first_name} ${c.last_name}`}
            subtitle={c.club?.name}
            trailingAction
            trailing={
              <Button
                compact
                variant="danger"
                label={t('guardian.remove')}
                onPress={() => run(supabase.from('player_guardians').delete().eq('player_id', c.id).eq('user_id', session!.user.id))}
              />
            }
          />
        ))}
      {invite ? (
        <Card>
          <Row gap={12}>
            <IconTile name="people" tone="accent" />
            <Grow>
              <ThemedText type="headline">{t('guardian.inviteTitle')}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t('guardian.invite', { club: invite.club_name, name: `${invite.first_name} ${invite.last_name}` })}
              </ThemedText>
            </Grow>
          </Row>
          <Row>
            <Grow>
              <Button
                icon="checkmark"
                label={t('guardian.yes')}
                busy={busy}
                onPress={() => run(supabase.rpc('accept_guardian_invite', { p_player_id: invite.player_id }))}
              />
            </Grow>
            <Grow>
              <Button label={t('guardian.no')} variant="secondary" onPress={() => setDismissed((d) => [...d, invite.player_id])} />
            </Grow>
          </Row>
        </Card>
      ) : roles.children.length === 0 ? (
        <Card>{codeForm}</Card>
      ) : (
        <AddPanel label={t('guardian.addAnother')}>{() => codeForm}</AddPanel>
      )}
    </>
  );
}
