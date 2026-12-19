import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, ErrorText, Field, IconTile, ListItem, Pill, Section, Segmented, type IconName } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth, type OrgRole } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export const roleTone = { owner: 'brand', admin: 'success', scorer: 'neutral' } as const;

export function RolePill({ role }: { role: OrgRole }) {
  const { t } = useI18n();
  return <Pill label={t(`access.${role}`)} tone={roleTone[role]} />;
}

// 管理：列出我有角色的所有聯盟與俱樂部，點進去就是切換到那一個；沒有任何聯盟或俱樂部時整區不顯示
export function ManageSection() {
  const { session, roles } = useAuth();
  const { t } = useI18n();
  if (!session || (roles.leagues.length === 0 && roles.clubs.length === 0)) return null;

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
    </Section>
  );
}

type Kind = 'league' | 'club';

// 建立聯盟或俱樂部：收成一個入口，展開後選種類、輸入名稱；建立後就會出現在「管理」區
export function CreateOrg() {
  const { session, refreshRoles } = useAuth();
  const { t } = useI18n();
  const [kind, setKind] = useState<Kind>('league');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!session) return null;

  const icon: IconName = kind === 'league' ? 'trophy' : 'shield';
  const title = kind === 'league' ? t('manage.createLeague') : t('manage.createClub');

  async function submit(close: () => void) {
    setBusy(true);
    setError(null);
    const row = { name: name.trim(), owner_id: session!.user.id };
    const { error } = await (kind === 'league' ? supabase.from('leagues').insert(row) : supabase.from('clubs').insert(row));
    setBusy(false);
    if (error) return setError(error.message);
    setName('');
    close();
    await refreshRoles();
  }

  return (
    <AddPanel label={t('manage.createOrg')}>
      {(close) => (
        <>
          <Segmented
            options={[
              { value: 'league', label: t('manage.kindLeague') },
              { value: 'club', label: t('manage.kindClub') },
            ]}
            value={kind}
            onChange={setKind}
          />
          <IconTile name={icon} />
          <ThemedText type="small" themeColor="textSecondary">
            {kind === 'league' ? t('manage.createLeagueHint') : t('manage.createClubHint')}
          </ThemedText>
          <Field label={t('manage.name')} value={name} onChangeText={setName} />
          <ErrorText message={error} />
          <Button icon="add" label={title} onPress={() => submit(close)} busy={busy} disabled={name.trim().length < 2} />
        </>
      )}
    </AddPanel>
  );
}
