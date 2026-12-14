import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from '@/hooks/use-color-scheme';

import { Colors } from '@/constants/theme';
import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { I18nProvider, useI18n } from '@/i18n';
import { AuthProvider, useAuth } from '@/lib/auth';
import { usePushNotifications } from '@/lib/push';
import { FollowsProvider } from '@/lib/follows';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <I18nProvider>
      <AuthProvider>
        <FollowsProvider>
          <AppStack />
        </FollowsProvider>
      </AuthProvider>
    </I18nProvider>
  );
}

function AppStack() {
  const colorScheme = useColorScheme();
  const { t } = useI18n();
  const colors = Colors[colorScheme === 'dark' ? 'dark' : 'light'];
  const { session, onboarded } = useAuth();
  usePushNotifications(session?.user.id);
  const pathname = usePathname();

  // 第一次登入後顯示引導頁（選身分、連結球員檔案）
  useEffect(() => {
    if (!session || onboarded !== false) return;
    if (['/welcome', '/sign-in', '/auth-callback'].includes(pathname)) return;
    router.push('/welcome');
  }, [session, onboarded, pathname]);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', title: '', headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.brand }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ presentation: 'modal', title: t('signIn.title') }} />
        <Stack.Screen name="profile" />
        <Stack.Screen name="score/[id]" options={{ gestureEnabled: false }} />
        <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ presentation: 'modal', gestureEnabled: false, headerShown: false }} />
      </Stack>
    </ThemeProvider>
  );
}
