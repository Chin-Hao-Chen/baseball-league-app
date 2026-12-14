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

// 目前用 Supabase 內建寄信，寄出的是「登入連結」。
// 之後接上自己的寄信服務（SMTP）並在信件範本加入 {{ .Token }}，就能改回輸入 6 位數驗證碼。
export default function SignInScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const { session } = useAuth();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const [mode, setMode] = useState<'link' | 'password'>('link');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 已登入（例如在別的分頁完成登入）就關掉這個視窗
  useEffect(() => {
    if (session && router.canGoBack()) router.back();
  }, [session]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function send() {
    const address = email.trim().toLowerCase();
    setBusy(true);
    setError(null);
    await rememberReturnTo(returnTo);
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: true, emailRedirectTo: authRedirectUrl },
    });
    setBusy(false);
    if (error) {
      setError(error.status === 429 || /rate limit/i.test(error.message) ? 'errors.rateLimit' : error.message);
      return;
    }
    setSentTo(address);
    setWait(RESEND_SECONDS);
  }

  // 測試用的 Email＋密碼登入。登入成功後上方的 useEffect 會自動關掉這個視窗
  async function withPassword(kind: 'signIn' | 'signUp') {
    const address = email.trim().toLowerCase();
    setBusy(true);
    setError(null);
    await rememberReturnTo(returnTo);
    const result =
      kind === 'signIn'
        ? await supabase.auth.signInWithPassword({ email: address, password })
        : await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: authRedirectUrl } });
    setBusy(false);
    const err = result.error;
    if (err) {
      const msg = err.message.toLowerCase();
      setError(
        msg.includes('invalid login')
          ? 'errors.wrongPassword'
          : msg.includes('not confirmed')
            ? 'errors.notConfirmed'
            : msg.includes('password')
              ? 'errors.weakPassword'
              : err.status === 429 || msg.includes('rate limit')
                ? 'errors.rateLimit'
                : msg.includes('already registered')
                  ? 'errors.duplicate'
                  : err.message,
      );
      return;
    }
    // 需要先確認 Email 時，Supabase 不會回傳登入狀態，而是寄出確認信
    if (kind === 'signUp' && !result.data.session) {
      setSentTo(address);
      setWait(RESEND_SECONDS);
    }
  }

  const validEmail = /\S+@\S+\.\S+/.test(email);

  if (sentTo) {
    const tip = (icon: 'phone-portrait-outline' | 'mail-unread-outline', text: string) => (
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Icon name={icon} size={18} />
        <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
          {text}
        </ThemedText>
      </View>
    );
    return (
      <Screen>
        <Card>
          <IconTile name="mail-open" tone="success" />
          <ThemedText type="subtitle">{t('signIn.sentTitle')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('signIn.sent')}</ThemedText>
          <View style={{ backgroundColor: theme.backgroundSelected, borderRadius: 12, padding: 12 }}>
            <ThemedText type="headline" style={{ textAlign: 'center' }}>
              {sentTo}
            </ThemedText>
          </View>
          {tip('phone-portrait-outline', t('signIn.tipSamePhone'))}
          {tip('mail-unread-outline', t('signIn.tipSpam'))}
          {Platform.OS !== 'web' ? <Button icon="mail" label={t('signIn.openMail')} onPress={openMailApp} /> : null}
          <ErrorText message={error} />
          <Button
            icon="refresh"
            label={wait > 0 ? t('signIn.resendIn', { s: wait }) : t('signIn.resend')}
            variant="secondary"
            disabled={wait > 0}
            busy={busy}
            onPress={send}
          />
          <Button
            label={t('signIn.differentEmail')}
            variant="ghost"
            onPress={() => {
              setSentTo(null);
              setError(null);
            }}
          />
        </Card>
      </Screen>
    );
  }

  const emailField = (
    <Field
      label={t('signIn.email')}
      value={email}
      onChangeText={setEmail}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType="email-address"
      autoComplete="email"
      textContentType="emailAddress"
      returnKeyType={mode === 'link' ? 'send' : 'next'}
      onSubmitEditing={() => mode === 'link' && validEmail && send()}
      placeholder="name@example.com"
      autoFocus
    />
  );

  return (
    <Screen>
      <Card>
        <IconTile name={mode === 'link' ? 'baseball' : 'key'} />
        <ThemedText type="subtitle">{t('profile.signInOrUp')}</ThemedText>
        <ThemedText themeColor="textSecondary">{mode === 'link' ? t('signIn.intro') : t('signIn.passwordIntro')}</ThemedText>
        {emailField}
        {mode === 'password' ? (
          <Field
            label={`${t('signIn.password')} (${t('signIn.passwordHint')})`}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => validEmail && password.length >= 6 && withPassword('signIn')}
          />
        ) : null}
        <ErrorText message={error} />
        {mode === 'link' ? (
          <Button icon="paper-plane" label={t('signIn.send')} onPress={send} busy={busy} disabled={!validEmail} />
        ) : (
          <>
            <Button
              icon="log-in-outline"
              label={t('signIn.signInButton')}
              onPress={() => withPassword('signIn')}
              busy={busy}
              disabled={!validEmail || password.length < 6}
            />
            <Button
              icon="person-add-outline"
              label={t('signIn.createAccount')}
              variant="secondary"
              onPress={() => withPassword('signUp')}
              disabled={busy || !validEmail || password.length < 6}
            />
          </>
        )}
        <Button
          label={mode === 'link' ? t('signIn.usePassword') : t('signIn.useLink')}
          variant="ghost"
          onPress={() => {
            setMode(mode === 'link' ? 'password' : 'link');
            setError(null);
          }}
        />
      </Card>
    </Screen>
  );
}
