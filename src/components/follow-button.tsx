import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useFollows } from '@/lib/follows';

// 星號：追蹤／取消追蹤聯盟、球隊或球員
export function FollowButton({ kind, id, size = 22, light }: { kind: 'league' | 'team' | 'player'; id: string; size?: number; light?: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const { isFollowing, toggle } = useFollows();
  const on = isFollowing(kind, id);
  const color = light ? '#fff' : on ? theme.warning : theme.textSecondary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? t('follow.following') : t('follow.follow')}
      accessibilityState={{ selected: on }}
      hitSlop={10}
      onPress={() => toggle(kind, id)}>
      <Ionicons name={on ? 'star' : 'star-outline'} size={size} color={color} />
    </Pressable>
  );
}
