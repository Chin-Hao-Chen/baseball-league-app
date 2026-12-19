import { useState, useSyncExternalStore } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, ListItem, Section, Segmented, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { languageNames, type Lang } from '@/i18n/strings';
import { getThemePref, setThemePref, subscribeThemePref, type ThemePref } from '@/lib/theme-pref';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

// 個人頁各個方塊點進去後的內容

const languages = (Object.keys(languageNames) as Lang[]).map((value) => ({ value, label: languageNames[value] }));

export function LanguagePicker() {
  const { t, lang, setLang } = useI18n();
  return (
    <Section title={t('profile.language')}>
      <Segmented options={languages} value={lang} onChange={setLang} />
    </Section>
  );
}

type Transfer = { id: string; status: string; to_club: { name: string } | null };

// 球員申請轉到另一個俱樂部，由新俱樂部核准
export function TransferRequest({ playerId, fromClubId, clubName }: { playerId: string; fromClubId: string; clubName?: string }) {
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
  const body = (
    <>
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
    </>
  );
  // 只有一個球員檔案時頁面標題就夠了；有好幾個俱樂部時才標出是哪一個
  return clubName ? <Section title={clubName}>{body}</Section> : body;
}

// 設定密碼後就能用 Email＋密碼登入，不用等登入信
export function SetPassword() {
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
  );
}

// 外觀：跟隨系統／淺色／深色
export function ThemePicker() {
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
