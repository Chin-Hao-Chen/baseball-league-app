import { useState } from 'react';

import { DeleteButton } from '@/components/delete-button';
import { RolePill } from '@/components/manage-section';
import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, ErrorText, Field, ListItem, Row, Section, Segmented, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth, type OrgRole } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Member = { user_id: string; display_name: string; email: string | null; role: OrgRole };

// 角色名單（只有擁有者看得到）：用 Email 加入管理員或記錄員、改角色、移除、轉讓擁有者
export function OrgMembers({ kind, orgId }: { kind: 'league' | 'club'; orgId: string }) {
  const { t } = useI18n();
  const { refreshRoles } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [armedOwner, setArmedOwner] = useState<string | null>(null);
  const { data, reload } = useLoad(
    () => must<Member[]>(supabase.rpc('org_members', { p_kind: kind, p_org_id: orgId })),
    [kind, orgId],
  );
  const table = kind === 'league' ? 'league_admins' : 'club_admins';
  const column = kind === 'league' ? 'league_id' : 'club_id';

  async function run(query: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await query;
    setError(error ? error.message : null);
    reload();
    return { error };
  }

  async function makeOwner(userId: string) {
    if (armedOwner !== userId) return setArmedOwner(userId);
    setArmedOwner(null);
    const { error } = await run(supabase.rpc('transfer_ownership', { p_kind: kind, p_org_id: orgId, p_user_id: userId }));
    if (!error) await refreshRoles();
  }

  return (
    <Section title={t('access.people')}>
      <ErrorText message={error} />
      {data?.map((m) => (
        <ListItem
          key={m.user_id}
          leading={<TeamBadge name={m.display_name || m.email || '?'} size={36} />}
          title={m.display_name || m.email || ''}
          subtitle={m.display_name ? (m.email ?? undefined) : undefined}
          trailingAction
          trailing={
            m.role === 'owner' ? (
              <RolePill role="owner" />
            ) : (
              <Row gap={6}>
                <Segmented
                  options={(['admin', 'scorer'] as const).map((value) => ({ value, label: t(`access.${value}`) }))}
                  value={m.role}
                  onChange={(role) => {
                    if (m.email) run(supabase.rpc('set_org_member', { p_kind: kind, p_org_id: orgId, p_email: m.email, p_role: role }));
                  }}
                />
                <Button
                  compact
                  variant={armedOwner === m.user_id ? 'primary' : 'secondary'}
                  icon="key-outline"
                  label={t('access.makeOwner')}
                  onPress={() => makeOwner(m.user_id)}
                />
                <DeleteButton onDelete={() => supabase.from(table).delete().eq(column, orgId).eq('user_id', m.user_id)} onDone={reload} />
              </Row>
            )
          }
        />
      ))}
      {armedOwner ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('access.makeOwnerWarn')}
        </ThemedText>
      ) : null}
      <AddMember kind={kind} orgId={orgId} onDone={reload} />
    </Section>
  );
}

function AddMember({ kind, orgId, onDone }: { kind: 'league' | 'club'; orgId: string; onDone: () => void }) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'scorer'>('admin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(close: () => void) {
    setBusy(true);
    const { error } = await supabase.rpc('set_org_member', { p_kind: kind, p_org_id: orgId, p_email: email.trim(), p_role: role });
    setBusy(false);
    if (error) return setError(error.message);
    setError(null);
    setEmail('');
    close();
    onDone();
  }

  return (
    <AddPanel label={t('access.addPerson')}>
      {(close) => (
        <>
          <Field
            label={t('access.email')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="name@example.com"
          />
          <Segmented
            wrap
            options={(['admin', 'scorer'] as const).map((value) => ({ value, label: t(`access.${value}`) }))}
            value={role}
            onChange={setRole}
          />
          <ThemedText type="small" themeColor="textSecondary">
            {t(`access.${role}Hint`)}
          </ThemedText>
          <ErrorText message={error} />
          <Button icon="person-add" label={t('access.addPerson')} onPress={() => submit(close)} busy={busy} disabled={!email.includes('@')} />
        </>
      )}
    </AddPanel>
  );
}
