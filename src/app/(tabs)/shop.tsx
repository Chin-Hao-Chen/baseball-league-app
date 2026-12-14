import { ProfileButton } from '@/components/profile-button';
import { ThemedText } from '@/components/themed-text';
import { Card, IconTile, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';

// Shop：俱樂部商店（第 5 步），目前先顯示即將推出
export default function ShopScreen() {
  const { t } = useI18n();
  return (
    <Screen tab title={t('shop.title')} headerRight={<ProfileButton />}>
      <Card>
        <IconTile name="bag-handle" tone="accent" />
        <ThemedText type="subtitle">{t('shop.soonTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('shop.soon')}</ThemedText>
      </Card>
    </Screen>
  );
}
