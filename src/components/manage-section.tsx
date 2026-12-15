import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, ErrorText, Field, IconTile, ListItem, Pill, Section, type IconName } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth, type OrgRole } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export const roleTone = { owner: 'brand', admin: 'success', scorer: 'neutral' } as const;

export function RolePill({ role }: { role: OrgRole }) {
  const { t } = useI18n();
  return <Pill label={t(`access.${role}`)} tone={roleTone[role]} />;
}

// 管理：列出我有角色的所有聯盟與俱樂部，點進去就是切換到那一個；也可以再建立新的
export function ManageSection() {
  const { session, roles, refreshRoles } = useAuth();
  const { t } = useI18n();
  if (!session) return null;

  return (
    <Section title={t('profile.manage')}>
      {roles.leagues.map((l) => (
        <ListItem
          key={`l-${l.id}`}
          href={`/manage/league?id=${l.id}`}
          leading={<IconTile name="trophy" />}
          title={l.name}
          subtitle={t('manage.myLeagueHint')}
          trailing={<RolePill role={l.role} />}
        />
      ))}
      {roles.clubs.map((c) => (
        <ListItem
          key={`c-${c.id}`}
          href={`/manage/club?id=${c.id}`}
          leading={<IconTile name="shield" tone="accent" />}
          title={c.name}
          subtitle={c.archived ? t('access.archived') : t('manage.myClubHint')}
          trailing={<RolePill role={c.role} />}
        />
      ))}
      <CreateForm
        icon="trophy"
        title={t('manage.createLeague')}
        hint={t('manage.createLeagueHint')}
        onCreate={(name) => supabase.from('leagues').insert({ name, owner_id: session.user.id })}
        onDone={refreshRoles}
      />
      <CreateForm
        icon="shield"
        title={t('manage.createClub')}
        hint={t('manage.createClubHint')}
        onCreate={(name) => supabase.from('clubs').insert({ name, owner_id: session.user.id })}
        onDone={refreshRoles}
      />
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

  async function submit(close: () => void) {
    setBusy(true);
    setError(null);
    const { error } = await onCreate(name.trim());
    setBusy(false);
    if (error) return setError(error.message);
    setName('');
    close();
    await onDone();
  }

  return (
    <AddPanel label={title}>
      {(close) => (
        <>
          <IconTile name={icon} />
          <ThemedText type="small" themeColor="textSecondary">
            {hint}
          </ThemedText>
          <Field label={t('manage.name')} value={name} onChangeText={setName} />
          <ErrorText message={error} />
          <Button icon="add" label={title} onPress={() => submit(close)} busy={busy} disabled={name.trim().length < 2} />
        </>
      )}
    </AddPanel>
  );
}
