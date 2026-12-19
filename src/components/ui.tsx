import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, Line, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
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
        {title ? (
          // 草野球式頁首：粗體大標題固定在最上方，頭像在右上角與標題同一行（放在捲動區外，手機上不會跑位）
          <View style={[styles.pageHeader, { paddingTop: tab && Platform.OS === 'web' ? 72 : Spacing.two }]}>
            <ThemedText type="title" style={{ flex: 1 }} numberOfLines={1}>
              {title}
            </ThemedText>
            {headerRight}
          </View>
        ) : null}
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: title ? 0 : tab ? (Platform.OS === 'web' ? 80 : Spacing.two) : Spacing.two }]}>
          {title && subtitle ? (
            <ThemedText type="small" themeColor="textSecondary">
              {subtitle}
            </ThemedText>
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
  // 主視覺卡片固定用深色（深色模式也一樣），上面的白字才看得清楚
  const bg = tone === 'brand' ? '#111111' : tone === 'accent' ? theme.accent : theme.backgroundElement;
  return <View style={[styles.card, { backgroundColor: bg, borderColor: tone ? (tone === 'brand' ? theme.border : bg) : theme.border }, style]}>{children}</View>;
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
  accessibilityLabel,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  busy?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  icon?: IconName;
  compact?: boolean;
}) {
  const theme = useTheme();
  // 草野球式按鈕：主要＝黑底，次要／危險＝框線，ghost＝純文字
  const bg = { primary: theme.brand, secondary: theme.backgroundElement, danger: 'transparent', ghost: 'transparent' }[variant];
  const fg = { primary: theme.textOnBrand, secondary: theme.text, danger: theme.accent, ghost: theme.text }[variant];
  const bd = { primary: theme.brand, secondary: theme.border, danger: theme.border, ghost: 'transparent' }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={busy || disabled}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: bg, borderColor: bd, opacity: disabled ? 0.35 : pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
      ]}>
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
          {label ? (
            <ThemedText type="smallBold" style={{ color: fg }}>
              {label}
            </ThemedText>
          ) : null}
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

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        placeholderTextColor={theme.textSecondary}
        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }, style]}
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
  trailingAction,
}: {
  trailingAction?: boolean;
  title: string;
  subtitle?: string;
  href?: Href;
  onPress?: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  const theme = useTheme();
  const press = onPress ?? (href ? () => router.push(href) : undefined);
  // 右側如果本身可點（例如追蹤星號，trailingAction），放在可點區塊外面，避免網頁版出現 <button> 包 <button>；
  // 其他右側內容（狀態標籤、勾選圓圈）留在可點區塊內，點到也算點整列
  return (
    <View style={[styles.listItem, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <Pressable
        accessibilityRole={press ? 'button' : undefined}
        disabled={!press}
        onPress={press}
        style={({ pressed }) => [styles.listItemMain, { opacity: pressed ? 0.6 : 1 }]}>
        {leading}
        <View style={{ flex: 1, gap: 2 }}>
          <ThemedText type="headline" numberOfLines={2} style={{ fontSize: 16, lineHeight: 22, fontWeight: 800 }}>
            {title}
          </ThemedText>
          {subtitle ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
        {trailingAction ? (!trailing && press ? <Icon name="chevron-forward" size={18} /> : null) : (trailing ?? (press ? <Icon name="chevron-forward" size={18} /> : null))}
      </Pressable>
      {trailingAction ? trailing : null}
    </View>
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

// 草野球的隊色選項，加上幾個常見隊色
const badgePalette = ['#111111', '#C0392B', '#2B6CB0', '#B7791F', '#7C4DBD', '#1B2A41', '#2F6B4F', '#0E7490'];

// 依名稱固定配一個隊色（之後可改成球隊自己設定的代表色）
export function teamColor(name: string) {
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return badgePalette[hash % badgePalette.length];
}

// 球隊徽章／頭像：有上傳的隊徽或照片就顯示圖片，否則用名稱縮寫與固定配色
export function TeamBadge({ name, size = 40, uri }: { name: string; size?: number; uri?: string | null }) {
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" />;
  const color = teamColor(name);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => [...w][0])
    .join('')
    .toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <ThemedText style={{ color: '#fff', fontWeight: 900, fontSize: size * 0.36, lineHeight: size * 0.44 }}>{initials}</ThemedText>
    </View>
  );
}

export type PillTone = 'neutral' | 'brand' | 'accent' | 'success' | 'warning' | 'lamp';

export function Pill({ label, tone = 'neutral', dot }: { label: string; tone?: PillTone; dot?: boolean }) {
  const theme = useTheme();
  const bg = { neutral: theme.backgroundSelected, brand: theme.brandSoft, accent: theme.accentSoft, success: theme.successSoft, warning: theme.warningSoft, lamp: theme.lamp }[tone];
  const fg = { neutral: theme.textSecondary, brand: theme.brand, accent: theme.accent, success: theme.success, warning: theme.warning, lamp: '#1B1B1B' }[tone];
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
  scroll,
}: {
  options: { value: T; label: string; color?: string }[];
  value: T | null;
  onChange: (v: T) => void;
  wrap?: boolean;
  // 標籤排成一列，左右滑動（延伸到畫面邊緣）
  scroll?: boolean;
}) {
  const theme = useTheme();
  const chip = wrap || scroll;
  const chips = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable
        key={o.value}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        onPress={() => onChange(o.value)}
        style={[
          chip ? styles.chip : styles.segment,
          chip && { backgroundColor: on ? theme.brand : theme.backgroundElement, borderColor: on ? theme.brand : theme.border },
          !chip && on && { backgroundColor: o.color ?? theme.brand },
        ]}>
        <ThemedText
          type="small"
          numberOfLines={1}
          style={{ fontWeight: on ? 800 : 600, color: on ? theme.textOnBrand : chip ? theme.text : theme.textSecondary }}>
          {o.label}
        </ThemedText>
      </Pressable>
    );
  });
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipScrollContent}>
        {chips}
      </ScrollView>
    );
  }
  return (
    <View style={[wrap ? styles.chips : styles.segmented, !wrap && { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>{chips}</View>
  );
}

// 草野球風格不用陰影，只靠細框線分層；保留這個函式讓既有元件不必改
export function shadow(_color: string): ViewStyle {
  return {};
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
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: Spacing.two, paddingHorizontal: Spacing.three + 4, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  card: { padding: Spacing.three, borderRadius: Radius.lg, gap: Spacing.two + 2, borderWidth: Line },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  button: { flexDirection: 'row', gap: 8, minHeight: 50, paddingVertical: 12, paddingHorizontal: Spacing.three, borderRadius: Radius.md, borderWidth: Line, alignItems: 'center', justifyContent: 'center' },
  buttonCompact: { minHeight: 38, paddingVertical: 6, paddingHorizontal: 14, borderRadius: Radius.sm },
  field: { gap: 6 },
  input: { borderRadius: Radius.sm, borderWidth: Line, paddingHorizontal: 12, minHeight: 48, paddingVertical: 10, fontSize: 16 },
  banner: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: Radius.md },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 22, paddingHorizontal: 14, borderRadius: Radius.md, borderWidth: Line, borderStyle: 'dashed' },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: Radius.md, borderWidth: Line },
  listItemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.pill, alignSelf: 'flex-start' },
  segmented: { flexDirection: 'row', padding: 3, borderRadius: Radius.md, gap: 3, borderWidth: Line },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 38, borderRadius: 9 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipScroll: { marginHorizontal: -(Spacing.three + 4), flexGrow: 0 },
  chipScrollContent: { flexDirection: 'row', gap: 6, paddingHorizontal: Spacing.three + 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: Radius.sm, borderWidth: Line },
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
        <Ionicons name="add" size={20} color={theme.text} />
        <ThemedText type="smallBold">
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
  collapsed: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 50, padding: 12, borderRadius: Radius.md, borderWidth: Line, borderStyle: 'dashed' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
