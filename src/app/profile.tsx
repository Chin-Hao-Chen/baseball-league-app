import { useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { GuardianLink } from '@/components/guardian-link';
import { ManageSection } from '@/components/manage-section';
import { PlayerLink } from '@/components/player-link';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { ThemedText } from '@/components/themed-text';
import { AddPanel, Button, Card, ErrorText, Field, IconTile, ListItem, Screen, Section, Segmented, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { languageNames, type Lang } from '@/i18n/strings';
import { useAuth } from '@/lib/auth';
import { getThemePref, setThemePref, subscribeThemePref, type ThemePref } from '@/lib/theme-pref';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

const languages = (Object.keys(languageNames) as Lang[]).map((value) => ({ value, label: languageNames[value] }));

export default function ProfileScreen() {
  const { session, roles, signOut, guardianInvites, invites } = useAuth();
  const { t, lang, setLang } = useI18n();

  const languagePicker = (
    <>
      <Section title={t('profile.language')}>
        <Segmented options={languages} value={lang} onChange={setLang} />
      </Section>
      <ThemePicker />
    </>
  );

  if (!session) {
    return (
      <Screen title={t('profile.title')}>
        <SignInPrompt icon="person-circle-outline" text={t('profile.signedOut')} />
        {languagePicker}
      </Screen>
    );
  }

  const email = session.user.email ?? '';
  return (
    <Screen title={t('profile.title')}>
      <Card tone="brand">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <TeamBadge name={roles.player ? `${roles.player.first_name} ${roles.player.last_name}` : email} size={52} />
          <View style={{ flex: 1 }}>
            <ThemedText type="headline" style={{ color: '#fff' }}>
              {roles.player ? `${roles.player.first_name} ${roles.player.last_name}` : email}
            </ThemedText>
            <ThemedText type="small" style={{ color: 'rgba(255,255,255,0.75)' }}>
              {roles.player ? email : t('profile.account')}
            </ThemedText>
          </View>
        </View>
      </Card>
      <ManageSection />
      {roles.players.map((p) => (
        <TransferRequest key={p.id} playerId={p.id} fromClubId={p.club_id} clubName={roles.players.length > 1 ? p.club?.name : undefined} />
      ))}
      {invites.length > 0 ? (
        <Section title={t('profile.claim')}>
          <PlayerLink showLinked={false} />
        </Section>
      ) : null}
      {roles.children.length > 0 || guardianInvites.length > 0 ? (
        <Section title={t('guardian.title')}>
          <GuardianLink />
        </Section>
      ) : null}
      <Section title={t('profile.settings')}>
      {invites.length === 0 ? (
        <AddPanel label={roles.players.length ? t('sandlot.linkAnotherTitle') : t('profile.claim')}>{() => <PlayerLink showLinked={false} />}</AddPanel>
      ) : null}
      <ListItem
        href="/welcome"
        leading={<IconTile name="compass" />}
        title={t('profile.setup')}
        subtitle={t('profile.setupHint')}
      />
      </Section>
      <SetPassword />
      {languagePicker}
      <View style={{ marginTop: 12 }}>
        <Button icon="log-out-outline" label={t('profile.signOut')} variant="danger" onPress={signOut} />
      </View>
    </Screen>
  );
}

type Transfer = { id: string; status: string; to_club: { name: string } | null };

// 球員申請轉到另一個俱樂部，由新俱樂部核准
function TransferRequest({ playerId, fromClubId, clubName }: { playerId: string; fromClubId: string; clubName?: string }) {
  const { t } = useI18n();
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
    const { data } = await supabase.from('clubs').select('id, name').is('archived_at', null).ilike('name', `%${query.trim()}%`).neq('id', fromClubId).limit(10);
    setResults(data ?? []);
  }

  async function request(toClubId: string) {
    const { error } = await supabase
      .from('club_transfer_requests')
      .insert({ player_id: playerId, from_club_id: fromClubId, to_club_id: toClubId });
    setError(error ? error.message : null);
    setResults([]);
    reload();
  }

  const current = pending?.[0];
  return (
    <Section title={clubName ? `${t('profile.transfer')} · ${clubName}` : t('profile.transfer')}>
      <Card>
        {current ? (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {t('profile.transferPending', { club: current.to_club?.name ?? '' })}
            </ThemedText>
            <Button
              label={t('profile.transferCancel')}
              variant="secondary"
              onPress={async () => {
                await supabase.from('club_transfer_requests').update({ status: 'cancelled' }).eq('id', current.id);
                reload();
              }}
            />
          </>
        ) : (
          <>
            <Field
              label={t('profile.transferTo')}
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={search}
              returnKeyType="search"
            />
            <Button icon="search" label={t('common.search')} variant="secondary" onPress={search} disabled={query.trim().length < 2} />
          </>
        )}
        <ErrorText message={error} />
      </Card>
      {results.map((c) => (
        <ListItem
          key={c.id}
          leading={<TeamBadge name={c.name} />}
          title={c.name}
          subtitle={t('profile.transferRequest', { club: c.name })}
          onPress={() => request(c.id)}
        />
      ))}
    </Section>
  );
}

// 設定密碼後就能用 Email＋密碼登入，不用等登入信
function SetPassword() {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(error.message.toLowerCase().includes('password') ? 'errors.weakPassword' : error.message);
    else {
      setPassword('');
      setSaved(true);
    }
  }

  return (
    <Section title={t('profile.password')}>
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          {t('profile.passwordHint')}
        </ThemedText>
        <Field
          label={`${t('profile.newPassword')} (${t('signIn.passwordHint')})`}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <ErrorText message={error} />
        {saved ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('profile.passwordSaved')}
          </ThemedText>
        ) : null}
        <Button icon="key" label={t('profile.savePassword')} onPress={save} busy={busy} disabled={password.length < 6} variant="secondary" />
      </Card>
    </Section>
  );
}

// 外觀：跟隨系統／淺色／深色
function ThemePicker() {
  const { t } = useI18n();
  const pref = useSyncExternalStore(subscribeThemePref, getThemePref, getThemePref);
  return (
    <Section title={t('tools.theme')}>
      <Segmented
        options={[
          { value: 'auto', label: t('tools.themeAuto') },
          { value: 'light', label: t('tools.themeLight') },
          { value: 'dark', label: t('tools.themeDark') },
        ]}
        value={pref}
        onChange={(v) => setThemePref(v as ThemePref)}
      />
    </Section>
  );
}
