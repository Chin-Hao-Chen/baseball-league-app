import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, ErrorText, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { createSessionFromUrl } from '@/lib/auth-link';

// 使用者點了登入信裡的連結後會打開這一頁
export default function AuthCallbackScreen() {
  const { t } = useI18n();
  const url = Linking.useLinkingURL();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;
    createSessionFromUrl(url)
      .then((ok) => {
        if (ok) router.replace('/');
        else setError('errors.badLink');
      })
      .catch((e: Error) => setError(e.message));
  }, [url]);

  return (
    <Screen title={t('signIn.title')}>
      {error ? (
        <>
          <ErrorText message={error} />
          <Button label={t('signIn.retry')} onPress={() => router.replace('/sign-in')} />
        </>
      ) : (
        <ThemedText themeColor="textSecondary">{t('signIn.finishing')}</ThemedText>
      )}
    </Screen>
  );
}
