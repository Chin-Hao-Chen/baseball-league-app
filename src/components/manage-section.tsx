import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, ErrorText, Field, IconTile, ListItem, Section, type IconName } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

// 管理：依身分顯示「我的聯盟」「我的俱樂部」，還沒有的可以直接建立（一人各限一個）
export function ManageSection() {
  const { session, roles, refreshRoles } = useAuth();
  const { t } = useI18n();
  if (!session) return null;

  return (
    <Section title={t('profile.manage')}>
      {roles.league ? (
        <ListItem href="/manage/league" leading={<IconTile name="trophy" />} title={roles.league.name} subtitle={t('manage.myLeagueHint')} />
      ) : (
        <CreateForm
          icon="trophy"
          title={t('manage.createLeague')}
          hint={t('manage.createLeagueHint')}
          onCreate={(name) => supabase.from('leagues').insert({ name, owner_id: session.user.id })}
          onDone={refreshRoles}
        />
      )}
      {roles.club ? (
        <ListItem href="/manage/club" leading={<IconTile name="shield" tone="accent" />} title={roles.club.name} subtitle={t('manage.myClubHint')} />
      ) : (
        <CreateForm
          icon="shield"
          title={t('manage.createClub')}
          hint={t('manage.createClubHint')}
          onCreate={(name) => supabase.from('clubs').insert({ name, owner_id: session.user.id })}
          onDone={refreshRoles}
        />
      )}
    </Section>
  );
}

function CreateForm({
  icon,
  title,
  hint,
  onCreate,
  onDone,
}: {
  icon: IconName;
  title: string;
  hint: string;
  onCreate: (name: string) => PromiseLike<{ error: { message: string } | null }>;
  onDone: () => Promise<void>;
}) {
  const { t } = useI18n();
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
    <AddPanel label={title}>
      {() => (
        <>
          <IconTile name={icon} />
          <ThemedText type="small" themeColor="textSecondary">
            {hint}
          </ThemedText>
          <Field label={t('manage.name')} value={name} onChangeText={setName} />
          <ErrorText message={error} />
          <Button icon="add" label={title} onPress={submit} busy={busy} disabled={name.trim().length < 2} />
        </>
      )}
    </AddPanel>
  );
}
