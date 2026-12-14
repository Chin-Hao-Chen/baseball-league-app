import { useSyncExternalStore } from 'react';
import { useColorScheme as useSystemScheme } from 'react-native';

import { getThemePref, subscribeThemePref } from '@/lib/theme-pref';

// 系統深淺色，但使用者在 Profile 手動選了就以手動為準
export function useColorScheme() {
  const system = useSystemScheme();
  const pref = useSyncExternalStore(subscribeThemePref, getThemePref, getThemePref);
  return pref === 'auto' ? system : pref;
}
