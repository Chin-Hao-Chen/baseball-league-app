import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code' | 'headline' | 'label' | 'score';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();

  return <Text style={[{ color: theme[themeColor ?? 'text'] }, webFont, styles[type], style]} {...rest} />;
}

// 網頁版用 Noto Sans TC；手機用系統字型（中文是蘋方／思源黑體），只套粗細
const webFont = Platform.OS === 'web' ? { fontFamily: Fonts.sans } : null;

const styles = StyleSheet.create({
  headline: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: 900,
  },
  label: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: 700,
  },
  score: {
    fontSize: 44,
    lineHeight: 50,
    fontWeight: 900,
    fontVariant: ['tabular-nums'],
  },
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 800,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontSize: 28,
    fontWeight: 900,
    lineHeight: 36,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: 900,
    letterSpacing: -0.3,
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
    color: '#111111', textDecorationLine: 'underline',
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
