import { router, usePathname } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, IconTile, type IconName } from '@/components/ui';
import { useI18n } from '@/i18n';

// 各分頁共用的「請先登入」卡片；登入後會回到這一頁
export function SignInPrompt({ icon, text }: { icon: IconName; text: string }) {
  const { t } = useI18n();
  const pathname = usePathname();
  return (
    <Card>
      <IconTile name={icon} />
      <ThemedText themeColor="textSecondary">{text}</ThemedText>
      <Button
        icon="log-in-outline"
        label={t('profile.signInOrUp')}
        onPress={() => router.push({ pathname: '/sign-in', params: { returnTo: pathname } })}
      />
    </Card>
  );
}
