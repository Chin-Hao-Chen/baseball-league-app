/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

// 配色：深藍為主色、棒球縫線紅為重點色。所有畫面只用這裡的顏色，深色模式自動切換。
export const Colors = {
  light: {
    text: '#0B1220',
    textSecondary: '#5B6475',
    textOnBrand: '#FFFFFF',
    background: '#F4F6FB',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E9EDF5',
    border: '#E3E7EF',
    brand: '#0F3D91',
    brandSoft: '#E6EDFB',
    accent: '#E23D4B',
    accentSoft: '#FDECEE',
    success: '#16A34A',
    successSoft: '#E7F6EC',
    warning: '#D97706',
    warningSoft: '#FDF3E2',
    shadow: '#0B1220',
  },
  dark: {
    text: '#F2F4F9',
    textSecondary: '#9AA4B8',
    textOnBrand: '#FFFFFF',
    background: '#080C16',
    backgroundElement: '#121929',
    backgroundSelected: '#1C2538',
    border: '#212B40',
    brand: '#3D7BF5',
    brandSoft: '#16264A',
    accent: '#FF5A67',
    accentSoft: '#3A1A20',
    success: '#34D399',
    successSoft: '#0F2E22',
    warning: '#FBBF24',
    warningSoft: '#33270C',
    shadow: '#000000',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Radius = { sm: 10, md: 14, lg: 20, pill: 999 } as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
