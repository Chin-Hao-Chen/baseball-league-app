import AsyncStorage from '@react-native-async-storage/async-storage';

// 深淺色模式的手動選擇：auto（跟隨系統）、light、dark。存在手機上。
export type ThemePref = 'auto' | 'light' | 'dark';
const KEY = 'app.theme';
let pref: ThemePref = 'auto';
const listeners = new Set<() => void>();

// 網頁伺服器端預先產生頁面時沒有 window，跳過讀取
if (typeof window !== 'undefined') {
  AsyncStorage.getItem(KEY)
    .then((v) => {
      if (v === 'light' || v === 'dark') {
        pref = v;
        listeners.forEach((l) => l());
      }
    })
    .catch(() => {});
}

export const getThemePref = () => pref;
export function setThemePref(next: ThemePref) {
  pref = next;
  AsyncStorage.setItem(KEY, next);
  listeners.forEach((l) => l());
}
export function subscribeThemePref(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
