import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, EmptyState, ErrorText, Field, IconTile, ListItem, Screen, Section, type IconName } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

// 管理：建立自己的聯盟／俱樂部（一人各限一個），並進入各自的管理頁
export default function ManageScreen() {
  const { session, roles, refreshRoles } = useAuth();
  const { t } = useI18n();

  if (!session) {
    return (
      <Screen tab title={t('manage.title')} subtitle={t('manage.subtitle')}>
        <Card>
          <EmptyState icon="shield-checkmark-outline" text={t('manage.signedOut')} />
          <Button icon="log-in-outline" label={t('common.signIn')} onPress={() => router.push('/sign-in')} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen tab title={t('manage.title')} subtitle={t('manage.subtitle')}>
      <Section title={t('manage.myLeague')}>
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
      </Section>
      <Section title={t('manage.myClub')}>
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
    </Screen>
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
    <Card>
      <IconTile name={icon} />
      <ThemedText type="headline">{title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {hint}
      </ThemedText>
      <Field label={t('manage.name')} value={name} onChangeText={setName} />
      <ErrorText message={error} />
      <Button icon="add" label={title} onPress={submit} busy={busy} disabled={name.trim().length < 2} />
    </Card>
  );
}
