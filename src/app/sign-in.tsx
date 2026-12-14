import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { authRedirectUrl } from '@/lib/auth-link';
import { supabase } from '@/lib/supabase';

// 目前用 Supabase 內建寄信，寄出的是「登入連結」。
// 之後接上自己的寄信服務（SMTP）並在信件範本加入 {{ .Token }}，就能改回輸入 6 位數驗證碼。
export default function SignInScreen() {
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
    <Screen title="登入或註冊">
      {sent ? (
        <Card>
          <ThemedText type="smallBold">登入信已寄出</ThemedText>
          <ThemedText themeColor="textSecondary">
            請在這支手機上打開寄到 {email.trim()} 的信，點信裡的連結就會回到 App 並完成登入。
          </ThemedText>
          <Button label="重新寄送" variant="secondary" onPress={() => setSent(false)} />
        </Card>
      ) : (
        <>
          <ThemedText themeColor="textSecondary">輸入 Email，我們會寄一封登入信給你，不需要密碼。</ThemedText>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          <ErrorText message={error} />
          <Button label="寄送登入信" onPress={sendLink} busy={busy} disabled={!email.includes('@')} />
        </>
      )}
    </Screen>
  );
}
