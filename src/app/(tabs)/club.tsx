import { useState } from 'react';

import { RolePill } from '@/components/manage-section';
import { MyGames } from '@/components/my-games';
import { ProfileButton } from '@/components/profile-button';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, EmptyState, ErrorText, Field, IconTile, ListItem, Pill, Screen, Section, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth, type OrgRole } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type ClubRow = {
  id: string;
  name: string;
  teams: { id: string; archived_at: string | null; is_external: boolean }[];
  league_clubs: { status: string }[];
};

type Mine = { id: string; name: string; role?: OrgRole; note?: string; archived?: boolean };

// Club 分頁：球員與家長先看到「我的下一場」可直接回覆出勤，接著是「我的俱樂部」（管理的、當球員的、孩子在的），下面可瀏覽、搜尋所有俱樂部
export default function ClubTab() {
  const { t } = useI18n();
  const { session, roles } = useAuth();
  const [query, setQuery] = useState('');

  const { data: clubs, error } = useLoad(
    () =>
      must<ClubRow[]>(
        supabase.from('clubs').select('id, name, teams(id, archived_at, is_external), league_clubs(status)').is('archived_at', null).order('name'),
      ),
    [],
  );
  const names = new Map(clubs?.map((c) => [c.id, c.name]));

  // 同一個俱樂部只列一次：有管理角色的優先（點進管理頁），其次是球員、家長（點進公開俱樂部頁）
  const mine: Mine[] = [];
  const add = (m: Mine) => {
    if (!mine.some((x) => x.id === m.id)) mine.push(m);
  };
  roles.clubs.forEach((c) => add({ id: c.id, name: c.name, role: c.role, archived: c.archived }));
  roles.players.forEach((p) => add({ id: p.club_id, name: p.club?.name ?? names.get(p.club_id) ?? '', note: t('club.playerOf') }));
  roles.children.forEach((k) =>
    add({ id: k.club_id, name: k.club?.name ?? names.get(k.club_id) ?? '', note: t('club.parentOf', { name: k.first_name }) }),
  );

  const hasPeople = roles.players.length > 0 || roles.children.length > 0;
  const q = query.trim().toLowerCase();
  const shown = clubs?.filter((c) => !q || c.name.toLowerCase().includes(q)) ?? [];

  return (
    <Screen tab title={t('club.title')} subtitle={t('club.subtitle')} headerRight={<ProfileButton />}>
      {hasPeople ? (
        <Section title={t('home.myNext')}>
          <MyGames limit={3} />
        </Section>
      ) : null}
      <Section title={t('club.mine')}>
        {!session ? <SignInPrompt icon="shield-outline" text={t('club.signIn')} /> : null}
        {session && mine.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('club.noneMine')}
          </ThemedText>
        ) : null}
        {mine.map((c) => (
          <ListItem
            key={c.id}
            href={c.role ? `/manage/club?id=${c.id}` : `/club/${c.id}`}
            leading={<TeamBadge name={c.name} size={44} />}
            title={c.name}
            subtitle={c.archived ? t('access.archived') : c.role ? t('manage.myClubHint') : c.note}
            trailing={c.role ? <RolePill role={c.role} /> : undefined}
          />
        ))}
        {session ? <CreateClub /> : null}
      </Section>

      <Section title={t('club.browse')}>
        <Field label={t('club.search')} value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" />
        <ErrorText message={error} />
        {clubs && clubs.length === 0 ? <EmptyState icon="shield-outline" text={t('club.none')} /> : null}
        {clubs && clubs.length > 0 && shown.length === 0 ? <EmptyState icon="search-outline" text={t('club.noMatch')} /> : null}
        {shown.map((c) => {
          const teams = c.teams.filter((x) => !x.archived_at && !x.is_external).length;
          const leagues = c.league_clubs.filter((l) => l.status === 'active').length;
          return (
            <ListItem
              key={c.id}
              href={`/club/${c.id}`}
              leading={<TeamBadge name={c.name} size={44} />}
              title={c.name}
              subtitle={[t('club.teams', { n: teams }), leagues ? t('club.leagues', { n: leagues }) : null].filter(Boolean).join(' · ')}
              trailing={roles.clubs.some((r) => r.id === c.id) ? <Pill label={t('club.manage')} tone="brand" /> : undefined}
            />
          );
        })}
      </Section>
    </Screen>
  );
}

// 建立俱樂部（與個人頁相同的寫入）；建好後重新讀角色，新俱樂部就會出現在「我的俱樂部」
function CreateClub() {
  const { t } = useI18n();
  const { session, refreshRoles } = useAuth();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!session) return null;

  async function submit(close: () => void) {
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('clubs').insert({ name: name.trim(), owner_id: session!.user.id });
    setBusy(false);
    if (error) return setError(error.message);
    setName('');
    close();
    await refreshRoles();
  }

  return (
    <AddPanel label={t('club.create')}>
      {(close) => (
        <>
          <IconTile name="shield" tone="accent" />
          <ThemedText type="small" themeColor="textSecondary">
            {t('club.createHint')}
          </ThemedText>
          <Field label={t('manage.name')} value={name} onChangeText={setName} />
          <ErrorText message={error} />
          <Button icon="add" label={t('club.create')} onPress={() => submit(close)} busy={busy} disabled={name.trim().length < 2} />
        </>
      )}
    </AddPanel>
  );
}
