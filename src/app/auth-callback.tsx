import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { createSessionFromUrl } from '@/lib/auth-link';
import { takeReturnTo } from '@/lib/return-to';

// 使用者點了登入信裡的連結後會打開這一頁；成功就回到登入前所在的頁面
export default function AuthCallbackScreen() {
  const { t } = useI18n();
  const url = Linking.useLinkingURL();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;
    createSessionFromUrl(url)
      .then(async (ok) => {
        if (!ok) return setError('errors.badLink');
        const path = await takeReturnTo();
        router.replace(path as never);
      })
      .catch((e: Error) => setError(e.message));
  }, [url]);

  return (
    <Screen>
      <Card style={{ alignItems: 'center' }}>
        {error ? (
          <>
            <ErrorText message={error} />
            <Button label={t('signIn.retry')} onPress={() => router.replace('/sign-in')} />
          </>
        ) : (
          <>
            <ActivityIndicator />
            <ThemedText themeColor="textSecondary">{t('signIn.finishing')}</ThemedText>
          </>
        )}
      </Card>
    </Screen>
  );
}
