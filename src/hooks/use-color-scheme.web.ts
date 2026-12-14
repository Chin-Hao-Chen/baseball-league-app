import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import { getThemePref, subscribeThemePref } from '@/lib/theme-pref';

function subscribe(onStoreChange: () => void) {
  const subscription = Appearance.addChangeListener(onStoreChange);
  return () => subscription.remove();
}

export function useColorScheme() {
  // Match the server's fallback during hydration before reading the browser's color scheme.
  const system = useSyncExternalStore(subscribe, Appearance.getColorScheme, () => 'light');
  const pref = useSyncExternalStore(subscribeThemePref, getThemePref, () => 'auto' as const);
  return pref === 'auto' ? system : pref;
}
