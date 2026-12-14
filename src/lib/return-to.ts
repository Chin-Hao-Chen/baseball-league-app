import AsyncStorage from '@react-native-async-storage/async-storage';

// 登入前記住使用者在看哪一頁，登入完成後帶回去
const KEY = 'auth.returnTo';

export async function rememberReturnTo(path: string | undefined) {
  await AsyncStorage.setItem(KEY, path && path.startsWith('/') && !path.startsWith('/sign-in') ? path : '/');
}

export async function takeReturnTo(): Promise<string> {
  const path = (await AsyncStorage.getItem(KEY)) ?? '/';
  await AsyncStorage.removeItem(KEY);
  return path;
}
