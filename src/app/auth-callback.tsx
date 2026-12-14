import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, ErrorText, Screen } from '@/components/ui';
import { createSessionFromUrl } from '@/lib/auth-link';

// 使用者點了登入信裡的連結後會打開這一頁
export default function AuthCallbackScreen() {
  const url = Linking.useLinkingURL();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;
    createSessionFromUrl(url)
      .then((ok) => {
        if (ok) router.replace('/');
        else setError('登入連結無效，請重新寄送。');
      })
      .catch((e: Error) => setError(e.message));
  }, [url]);

  return (
    <Screen title="登入中">
      {error ? (
        <>
          <ErrorText message={error} />
          <Button label="重新登入" onPress={() => router.replace('/sign-in')} />
        </>
      ) : (
        <ThemedText themeColor="textSecondary">正在完成登入…</ThemedText>
      )}
    </Screen>
  );
}
