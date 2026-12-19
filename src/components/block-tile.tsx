import { router, type Href } from 'expo-router';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { IconTile, Pill, type IconName } from '@/components/ui';
import { Line, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// 兩欄方塊格：個人頁用來當各功能的入口，數量是單數時最後一塊自己佔半欄
export function BlockGrid({ children }: { children: ReactNode }) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.grid}>
      {items.map((child, i) => (
        <View key={i} style={styles.cell}>
          {child}
        </View>
      ))}
    </View>
  );
}

// 一個入口方塊：圖示、標題、一行說明，右上可放數字標記；點下去進到該功能的頁面
export function BlockTile({
  icon,
  tone,
  title,
  hint,
  badge,
  href,
}: {
  icon: IconName;
  tone?: 'brand' | 'accent' | 'success';
  title: string;
  hint?: string;
  badge?: string;
  href: Href;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.tile, { backgroundColor: theme.backgroundElement, borderColor: theme.border, opacity: pressed ? 0.6 : 1 }]}>
      <View style={styles.top}>
        <IconTile name={icon} tone={tone} />
        {badge ? <Pill label={badge} tone="brand" /> : null}
      </View>
      <View style={{ gap: 2 }}>
        <ThemedText type="headline" numberOfLines={2} style={{ fontSize: 16, lineHeight: 22, fontWeight: 800 }}>
          {title}
        </ThemedText>
        {hint ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {hint}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  cell: { width: '50%', padding: 6 },
  tile: { flex: 1, minHeight: 128, padding: Spacing.three, borderRadius: Radius.lg, borderWidth: Line, gap: 12, justifyContent: 'space-between' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
});
