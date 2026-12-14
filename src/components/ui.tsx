import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const theme = useTheme();
  return <Ionicons name={name} size={size} color={color ?? theme.textSecondary} />;
}

// 頁面外框：大標題、副標題、可選的頂部主視覺
export function Screen({
  title,
  subtitle,
  hero,
  children,
  tab,
  headerRight,
}: {
  headerRight?: ReactNode;
  title?: string;
  subtitle?: string;
  hero?: ReactNode;
  children: ReactNode;
  tab?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.fill} edges={tab ? ['top'] : []}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop: tab ? (Platform.OS === 'web' ? 72 : Spacing.three) : Spacing.three }]}>
          {title ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: Spacing.one }}>
              <View style={{ flex: 1, gap: 4 }}>
                <ThemedText type="title">{title}</ThemedText>
                {subtitle ? <ThemedText themeColor="textSecondary">{subtitle}</ThemedText> : null}
              </View>
              {headerRight}
            </View>
          ) : null}
          {hero}
          {children}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

export function Card({ children, style, tone }: { children: ReactNode; style?: ViewStyle; tone?: 'brand' | 'accent' }) {
  const theme = useTheme();
  const bg = tone === 'brand' ? theme.brand : tone === 'accent' ? theme.accent : theme.backgroundElement;
  return <View style={[styles.card, shadow(theme.shadow), { backgroundColor: bg, borderColor: tone ? bg : theme.border }, style]}>{children}</View>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: Spacing.two, marginTop: Spacing.three }}>
      <View style={styles.sectionHeader}>
        <ThemedText type="label" themeColor="textSecondary">
          {title}
        </ThemedText>
        {action}
      </View>
      {children}
    </View>
  );
}

export function Button({
  label,
  onPress,
  busy,
  variant = 'primary',
  disabled,
  icon,
  compact,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  icon?: IconName;
  compact?: boolean;
}) {
  const theme = useTheme();
  const bg = { primary: theme.brand, secondary: theme.backgroundSelected, danger: theme.accentSoft, ghost: 'transparent' }[variant];
  const fg = { primary: theme.textOnBrand, secondary: theme.text, danger: theme.accent, ghost: theme.brand }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={busy || disabled}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}>
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
          <ThemedText type="smallBold" style={{ color: fg }}>
            {label}
          </ThemedText>
        </>
      )}
    </Pressable>
  );
}

export function Row({ children, gap = Spacing.two }: { children: ReactNode; gap?: number }) {
  return <View style={{ flexDirection: 'row', gap, alignItems: 'center' }}>{children}</View>;
}

export function Grow({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1 }}>{children}</View>;
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        placeholderTextColor={theme.textSecondary}
        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
        {...props}
      />
    </View>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  const theme = useTheme();
  const { t } = useI18n();
  if (!message) return null;
  return (
    <View style={[styles.banner, { backgroundColor: theme.accentSoft }]}>
      <Icon name="alert-circle" color={theme.accent} />
      <ThemedText type="small" style={{ color: theme.accent, flex: 1 }}>
        {translateError(message, t)}
      </ThemedText>
    </View>
  );
}

export function translateError(message: string, t: (k: string) => string): string {
  if (message.startsWith('errors.')) return t(message);
  if (message.includes('leagues_owner_id_key')) return t('errors.oneLeague');
  if (message.includes('clubs_owner_id_key')) return t('errors.oneClub');
  if (message.includes('row-level security') || message.includes('not allowed')) return t('errors.permission');
  if (message.includes('duplicate key')) return t('errors.duplicate');
  if (message.includes('invalid code')) return t('errors.invalidCode');
  return message;
}

export function EmptyState({ icon, text }: { icon: IconName; text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.empty, { borderColor: theme.border }]}>
      <Icon name={icon} size={28} />
      <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
        {text}
      </ThemedText>
    </View>
  );
}

// 列表項目：左側圖示或徽章、標題、副標題、右側箭頭
export function ListItem({
  title,
  subtitle,
  href,
  onPress,
  leading,
  trailing,
}: {
  title: string;
  subtitle?: string;
  href?: Href;
  onPress?: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  const theme = useTheme();
  const press = onPress ?? (href ? () => router.push(href) : undefined);
  return (
    <Pressable
      accessibilityRole={press ? 'button' : undefined}
      disabled={!press}
      onPress={press}
      style={({ pressed }) => [
        styles.listItem,
        shadow(theme.shadow),
        { backgroundColor: theme.backgroundElement, borderColor: theme.border, opacity: pressed ? 0.85 : 1 },
      ]}>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <ThemedText type="headline" numberOfLines={2}>
          {title}
        </ThemedText>
        {subtitle ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {trailing ?? (press ? <Icon name="chevron-forward" size={18} /> : null)}
    </Pressable>
  );
}

export function IconTile({ name, tone = 'brand' }: { name: IconName; tone?: 'brand' | 'accent' | 'success' }) {
  const theme = useTheme();
  const bg = { brand: theme.brandSoft, accent: theme.accentSoft, success: theme.successSoft }[tone];
  const fg = { brand: theme.brand, accent: theme.accent, success: theme.success }[tone];
  return (
    <View style={[styles.tile, { backgroundColor: bg }]}>
      <Ionicons name={name} size={20} color={fg} />
    </View>
  );
}

const badgePalette = ['#0F3D91', '#E23D4B', '#0E9F6E', '#7C3AED', '#D97706', '#0891B2', '#BE185D', '#4D7C0F'];

// 球隊徽章：用名稱縮寫與固定配色，之後可換成上傳的隊徽
export function TeamBadge({ name, size = 40 }: { name: string; size?: number }) {
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const color = badgePalette[hash % badgePalette.length];
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => [...w][0])
    .join('')
    .toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <ThemedText style={{ color: '#fff', fontWeight: 800, fontSize: size * 0.36, lineHeight: size * 0.44 }}>{initials}</ThemedText>
    </View>
  );
}

export function Pill({ label, tone = 'neutral', dot }: { label: string; tone?: 'neutral' | 'brand' | 'accent' | 'success' | 'warning'; dot?: boolean }) {
  const theme = useTheme();
  const bg = { neutral: theme.backgroundSelected, brand: theme.brandSoft, accent: theme.accentSoft, success: theme.successSoft, warning: theme.warningSoft }[tone];
  const fg = { neutral: theme.textSecondary, brand: theme.brand, accent: theme.accent, success: theme.success, warning: theme.warning }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} /> : null}
      <ThemedText type="small" style={{ color: fg, fontWeight: 700, fontSize: 12, lineHeight: 16 }}>
        {label}
      </ThemedText>
    </View>
  );
}

// 分段選擇器（簽到、狀態、球隊選擇等）
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  wrap,
}: {
  options: { value: T; label: string; color?: string }[];
  value: T | null;
  onChange: (v: T) => void;
  wrap?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[wrap ? styles.chips : styles.segmented, !wrap && { backgroundColor: theme.backgroundSelected }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[
              wrap ? styles.chip : styles.segment,
              wrap && { backgroundColor: on ? theme.brand : theme.backgroundSelected },
              !wrap && on && [{ backgroundColor: theme.backgroundElement }, shadow(theme.shadow)],
            ]}>
            <ThemedText
              type="small"
              numberOfLines={1}
              style={{ fontWeight: on ? 700 : 500, color: wrap && on ? theme.textOnBrand : on ? (o.color ?? theme.text) : theme.textSecondary }}>
              {o.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function shadow(color: string): ViewStyle {
  return Platform.select<ViewStyle>({
    web: { boxShadow: '0 1px 2px rgba(11,18,32,0.06), 0 4px 12px rgba(11,18,32,0.05)' } as ViewStyle,
    default: { shadowColor: color, shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  })!;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    paddingHorizontal: Spacing.three + 4,
    gap: Spacing.two + 4,
    paddingBottom: BottomTabInset + Spacing.five,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  card: { padding: Spacing.three + 2, borderRadius: Radius.lg, gap: Spacing.two + 2, borderWidth: StyleSheet.hairlineWidth },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  button: { flexDirection: 'row', gap: 8, paddingVertical: 14, paddingHorizontal: Spacing.three, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  buttonCompact: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: Radius.sm },
  field: { gap: 6 },
  input: { borderRadius: Radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  banner: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: Radius.md },
  empty: { alignItems: 'center', gap: 8, padding: Spacing.four, borderRadius: Radius.lg, borderWidth: 1, borderStyle: 'dashed' },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.pill, alignSelf: 'flex-start' },
  segmented: { flexDirection: 'row', padding: 4, borderRadius: Radius.md, gap: 4 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: Radius.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill },
});

// 收合的新增表單：平常只顯示一個「＋ 新增…」按鈕，點開才顯示欄位
export function AddPanel({ label, children, open: initial = false }: { label: string; children: (close: () => void) => ReactNode; open?: boolean }) {
  const theme = useTheme();
  const [open, setOpen] = useState(initial);
  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [addStyles.collapsed, { borderColor: theme.border, opacity: pressed ? 0.7 : 1 }]}>
        <Ionicons name="add-circle" size={20} color={theme.brand} />
        <ThemedText type="smallBold" style={{ color: theme.brand }}>
          {label}
        </ThemedText>
      </Pressable>
    );
  }
  return (
    <Card>
      <View style={addStyles.header}>
        <ThemedText type="headline">{label}</ThemedText>
        <Pressable accessibilityRole="button" onPress={() => setOpen(false)} hitSlop={10}>
          <Ionicons name="close" size={22} color={theme.textSecondary} />
        </Pressable>
      </View>
      {children(() => setOpen(false))}
    </Card>
  );
}

const addStyles = StyleSheet.create({
  collapsed: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', padding: 14, borderRadius: Radius.lg, borderWidth: 1.5, borderStyle: 'dashed' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
