import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, ErrorText, Field, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';

// 第一版：Email 驗證碼登入（不用密碼）。Apple／Google 登入之後加。
export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  async function verify() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setError(error.message);
    else router.back();
  }

  return (
    <Screen title="登入或註冊">
      <ThemedText themeColor="textSecondary">輸入 Email，我們會寄一組驗證碼給你，不需要密碼。</ThemedText>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        editable={!sent}
      />
      {sent && (
        <Field label="驗證碼" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" />
      )}
      <ErrorText message={error} />
      {sent ? (
        <>
          <Button label="登入" onPress={verify} busy={busy} disabled={code.trim().length < 6} />
          <Button label="重新輸入 Email" variant="secondary" onPress={() => setSent(false)} />
        </>
      ) : (
        <Button label="寄送驗證碼" onPress={sendCode} busy={busy} disabled={!email.includes('@')} />
      )}
    </Screen>
  );
}
