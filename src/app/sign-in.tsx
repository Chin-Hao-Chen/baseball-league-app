import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, IconTile, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { authRedirectUrl } from '@/lib/auth-link';
import { supabase } from '@/lib/supabase';

// 目前用 Supabase 內建寄信，寄出的是「登入連結」。
// 之後接上自己的寄信服務（SMTP）並在信件範本加入 {{ .Token }}，就能改回輸入 6 位數驗證碼。
export default function SignInScreen() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendLink() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true, emailRedirectTo: authRedirectUrl },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <Screen>
      {sent ? (
        <Card>
          <IconTile name="mail-open" tone="success" />
          <ThemedText type="subtitle">{t('signIn.sentTitle')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('signIn.sent', { email: email.trim() })}</ThemedText>
          <Button label={t('signIn.resend')} variant="secondary" onPress={() => setSent(false)} />
        </Card>
      ) : (
        <Card>
          <IconTile name="baseball" />
          <ThemedText type="subtitle">{t('profile.signInOrUp')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('signIn.intro')}</ThemedText>
          <Field
            label={t('signIn.email')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            placeholder="name@example.com"
          />
          <ErrorText message={error} />
          <Button icon="paper-plane" label={t('signIn.send')} onPress={sendLink} busy={busy} disabled={!email.includes('@')} />
        </Card>
      )}
    </Screen>
  );
}
