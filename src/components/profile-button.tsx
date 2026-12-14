import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { TeamBadge } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

// 右上角的頭像：進入 Profile（帳號、設定與依身分開放的管理功能）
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
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {name ? <TeamBadge name={name} size={38} /> : <Ionicons name="person-circle" size={40} color={theme.brand} />}
    </Pressable>
  );
}
