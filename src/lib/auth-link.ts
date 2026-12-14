import * as Linking from 'expo-linking';

import { supabase } from '@/lib/supabase';

// 登入信裡的連結會導回這個網址；它必須列在 Supabase「URL Configuration > Redirect URLs」中
export const authRedirectUrl = Linking.createURL('auth-callback');

// 從登入連結取出 token 並建立登入狀態。支援 #access_token=… 與 ?code=… 兩種格式
export async function createSessionFromUrl(url: string): Promise<boolean> {
  const params = new URLSearchParams();
  for (const part of [url.split('#')[1], url.split('?')[1]?.split('#')[0]]) {
    if (part) new URLSearchParams(part).forEach((v, k) => params.set(k, v));
  }

  const errorDescription = params.get('error_description');
  if (errorDescription) throw new Error(errorDescription);

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    if (error) throw error;
    return true;
  }

  const code = params.get('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return true;
  }
  return false;
}
