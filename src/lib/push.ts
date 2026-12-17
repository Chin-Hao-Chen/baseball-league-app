import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

// 這台裝置目前註冊到伺服器的推播代碼；登出時要刪掉，避免登出後還收到上一個帳號的通知
let registeredToken: string | null = null;

export async function unregisterPushToken() {
  if (!registeredToken) return;
  const token = registeredToken;
  registeredToken = null;
  await supabase.from('push_tokens').delete().eq('token', token);
}

// 推播通知：登入後向手機要通知權限，把裝置的推播代碼存到伺服器。
// 比賽開始、得分、結束時，伺服器會通知追蹤者、球員與家長。點通知會打開該場比賽。
// 需要 EAS 專案（app.json 的 extra.eas.projectId）；Expo Go 的 Android 版不支援推播，這時直接略過。
export function usePushNotifications(userId: string | undefined) {
  useEffect(() => {
    if (!userId || Platform.OS === 'web' || !Device.isDevice) return;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Notifications = require('expo-notifications') as typeof import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    (async () => {
      try {
        const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
        if (!projectId) return;
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('default', { name: 'Games', importance: Notifications.AndroidImportance.DEFAULT });
        }
        let { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
        if (status !== 'granted') return;
        const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
        const { error } = await supabase.rpc('register_push_token', { p_token: token });
        if (!error) registeredToken = token;
      } catch {
        // 不支援推播的環境（例如 Expo Go）就不註冊
      }
    })();
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const url = r.notification.request.content.data?.url;
      if (typeof url === 'string') router.push(url as never);
    });
    return () => sub.remove();
  }, [userId]);
}
