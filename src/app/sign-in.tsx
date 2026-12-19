import * as IntentLauncher from 'expo-intent-launcher';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, Icon, IconTile, Screen } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { authRedirectUrl } from '@/lib/auth-link';
import { rememberReturnTo } from '@/lib/return-to';
import { supabase } from '@/lib/supabase';

const RESEND_SECONDS = 60;
// Supabase 預設寄 6 位數驗證碼（Authentication > Providers > Email > Email OTP Length）
const CODE_LENGTH = 6;

// 打開手機的郵件 App（iOS：內建 Mail；Android：系統選擇的郵件 App）
async function openMailApp() {
  try {
    if (Platform.OS === 'ios') await Linking.openURL('message://');
    else if (Platform.OS === 'android')
      await IntentLauncher.startActivityAsync('android.intent.action.MAIN', {
        category: 'android.intent.category.APP_EMAIL',
        flags: 268435456, // FLAG_ACTIVITY_NEW_TASK
      });
  } catch {
    // 沒有郵件 App 就什麼都不做，畫面上的說明仍然有效
  }
}

// 把 Supabase 的錯誤換成使用者看得懂的訊息
function friendlyError(err: { message: string; status?: number }): string {
  const msg = err.message.toLowerCase();
  if (err.status === 429 || msg.includes('rate limit') || msg.includes('security purposes')) return 'errors.rateLimit';
  if (msg.includes('expired') || (msg.includes('invalid') && msg.includes('token'))) return 'errors.badCode';
  if (msg.includes('invalid login')) return 'errors.wrongPassword';
  if (msg.includes('not confirmed')) return 'errors.notConfirmed';
  return err.message;
}

// 登入只有一條主路：輸入 Email → 收 6 位數驗證碼 → 輸入。第一次使用會自動建立帳號。
// 信裡同時有登入連結，點連結會經過 auth-callback 一樣完成登入。
// 已在個人頁設定密碼的人，可以改用密碼登入（這裡不提供建立帳號）。
export default function SignInScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const { session } = useAuth();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const [mode, setMode] = useState<'code' | 'password'>('code');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 已登入（例如點了信裡的連結）就關掉這個視窗
  useEffect(() => {
    if (session && router.canGoBack()) router.back();
  }, [session]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function sendCode() {
    const address = email.trim().toLowerCase();
    setBusy(true);
    setError(null);
    await rememberReturnTo(returnTo);
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: true, emailRedirectTo: authRedirectUrl },
    });
    setBusy(false);
    if (error) return setError(friendlyError(error));
    setSentTo(address);
    setCode('');
    setWait(RESEND_SECONDS);
  }

  async function verify(token: string) {
    if (!sentTo || busy) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: sentTo, token, type: 'email' });
    setBusy(false);
    // 成功後上方的 useEffect 會關掉這個視窗
    if (error) setError(friendlyError(error));
  }

  function onCodeChange(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length === CODE_LENGTH) verify(digits);
  }

  async function signInWithPassword() {
    setBusy(true);
    setError(null);
    await rememberReturnTo(returnTo);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setBusy(false);
    if (error) setError(friendlyError(error));
  }

  const validEmail = /\S+@\S+\.\S+/.test(email);

  if (sentTo) {
    return (
      <Screen>
        <Card>
          <IconTile name="mail-open" tone="success" />
          <ThemedText type="subtitle">{t('signIn.sentTitle')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('signIn.sent')}</ThemedText>
          <ThemedText type="headline">{sentTo}</ThemedText>
          <Field
            label={t('signIn.code')}
            value={code}
            onChangeText={onCodeChange}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={CODE_LENGTH}
            placeholder={'0'.repeat(CODE_LENGTH)}
            style={{ fontSize: 28, letterSpacing: 10, textAlign: 'center', fontVariant: ['tabular-nums'] }}
            autoFocus
          />
          <ErrorText message={error} />
          <Button
            icon="log-in-outline"
            label={t('signIn.verify')}
            onPress={() => verify(code)}
            busy={busy}
            disabled={code.length !== CODE_LENGTH}
          />
          {Platform.OS !== 'web' ? <Button icon="mail" label={t('signIn.openMail')} variant="secondary" onPress={openMailApp} /> : null}
          <View style={{ gap: 8 }}>
            <Tip icon="link-outline" text={t('signIn.codeHint')} color={theme.textSecondary} />
            <Tip icon="mail-unread-outline" text={t('signIn.tipSpam')} color={theme.textSecondary} />
          </View>
          <Button
            icon="refresh"
            label={wait > 0 ? t('signIn.resendIn', { s: wait }) : t('signIn.resend')}
            variant="ghost"
            disabled={wait > 0 || busy}
            onPress={sendCode}
          />
          <Button
            label={t('signIn.differentEmail')}
            variant="ghost"
            onPress={() => {
              setSentTo(null);
              setCode('');
              setError(null);
            }}
          />
        </Card>
      </Screen>
    );
  }

  const canSubmit = mode === 'code' ? validEmail : validEmail && password.length > 0;
  const submit = mode === 'code' ? sendCode : signInWithPassword;

  return (
    <Screen>
      <Card>
        <IconTile name={mode === 'code' ? 'baseball' : 'key'} />
        <ThemedText type="subtitle">{t('signIn.title')}</ThemedText>
        <ThemedText themeColor="textSecondary">{mode === 'code' ? t('signIn.intro') : t('signIn.passwordIntro')}</ThemedText>
        <Field
          label={t('signIn.email')}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType={mode === 'code' ? 'send' : 'next'}
          onSubmitEditing={() => mode === 'code' && canSubmit && submit()}
          placeholder="name@example.com"
          autoFocus
        />
        {mode === 'password' ? (
          <Field
            label={t('signIn.password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => canSubmit && submit()}
          />
        ) : null}
        <ErrorText message={error} />
        <Button
          icon={mode === 'code' ? 'paper-plane' : 'log-in-outline'}
          label={mode === 'code' ? t('signIn.send') : t('signIn.signInButton')}
          onPress={submit}
          busy={busy}
          disabled={!canSubmit}
        />
        <Button
          label={mode === 'code' ? t('signIn.usePassword') : t('signIn.useCode')}
          variant="ghost"
          onPress={() => {
            setMode(mode === 'code' ? 'password' : 'code');
            setError(null);
          }}
        />
      </Card>
    </Screen>
  );
}

function Tip({ icon, text, color }: { icon: 'link-outline' | 'mail-unread-outline'; text: string; color: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      <Icon name={icon} size={18} />
      <ThemedText type="small" style={{ flex: 1, color }}>
        {text}
      </ThemedText>
    </View>
  );
}
