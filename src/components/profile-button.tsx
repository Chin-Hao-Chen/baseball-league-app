import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Line } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

// 右上角的圓形頭像按鈕（草野球式：白底細框），進入 Profile（帳號、設定與依身分開放的管理功能）
export function ProfileButton() {
  const theme = useTheme();
  const { t } = useI18n();
  const { session, roles } = useAuth();
  const name = roles.player ? `${roles.player.first_name} ${roles.player.last_name}` : session?.user.email;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('tabs.profile')}
      hitSlop={8}
      onPress={() => router.push('/profile')}
      style={({ pressed }) => ({
        width: 42,
        height: 42,
        borderRadius: 21,
        borderWidth: Line,
        borderColor: session ? theme.lamp : theme.border,
        backgroundColor: theme.backgroundElement,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}>
      {name ? (
        <ThemedText style={{ fontSize: 15, lineHeight: 18, fontWeight: 900 }}>{initials(name)}</ThemedText>
      ) : (
        <Ionicons name="person" size={20} color={theme.text} />
      )}
    </Pressable>
  );
}

function initials(name: string) {
  const parts = (name.includes('@') ? name.split('@')[0] : name).split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((w) => [...w][0])
    .join('')
    .toUpperCase();
}
