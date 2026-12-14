import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, IconTile, ListItem, Screen, Section, Segmented, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { languageNames, type Lang } from '@/i18n/strings';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

const languages = (Object.keys(languageNames) as Lang[]).map((value) => ({ value, label: languageNames[value] }));

export default function ProfileScreen() {
  const { session, roles, refreshRoles, signOut } = useAuth();
  const { t, lang, setLang } = useI18n();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const languagePicker = (
    <Section title={t('profile.language')}>
      <Segmented options={languages} value={lang} onChange={setLang} />
    </Section>
  );

  if (!session) {
    return (
      <Screen tab title={t('profile.title')}>
        <Card>
          <IconTile name="person" />
          <ThemedText themeColor="textSecondary">{t('profile.signedOut')}</ThemedText>
          <Button icon="log-in-outline" label={t('profile.signInOrUp')} onPress={() => router.push('/sign-in')} />
        </Card>
        {languagePicker}
      </Screen>
    );
  }

  async function claim() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('claim_player', { p_code: code.trim() });
    setBusy(false);
    if (error) setError(error.message);
    else await refreshRoles();
  }

  const email = session.user.email ?? '';
  return (
    <Screen tab title={t('profile.title')}>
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
      {roles.player ? (
        <TransferRequest playerId={roles.player.id} fromClubId={roles.player.club_id} />
      ) : (
        <Section title={t('profile.claim')}>
          <Card>
            <ThemedText type="small" themeColor="textSecondary">
              {t('profile.claimHint')}
            </ThemedText>
            <Field label={t('profile.claimCode')} value={code} onChangeText={setCode} autoCapitalize="none" />
            <ErrorText message={error} />
            <Button icon="link" label={t('profile.claimButton')} onPress={claim} busy={busy} disabled={code.trim().length < 6} />
          </Card>
        </Section>
      )}
      {languagePicker}
      <View style={{ marginTop: 12 }}>
        <Button icon="log-out-outline" label={t('profile.signOut')} variant="danger" onPress={signOut} />
      </View>
    </Screen>
  );
}

type Transfer = { id: string; status: string; to_club: { name: string } | null };

// 球員申請轉到另一個俱樂部，由新俱樂部核准
function TransferRequest({ playerId, fromClubId }: { playerId: string; fromClubId: string }) {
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
    const { data } = await supabase.from('clubs').select('id, name').ilike('name', `%${query.trim()}%`).neq('id', fromClubId).limit(10);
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
    <Section title={t('profile.transfer')}>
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
