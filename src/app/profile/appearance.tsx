import { LanguagePicker, ThemePicker } from '@/components/profile-sections';
import { Screen } from '@/components/ui';
import { useI18n } from '@/i18n';

// 個人頁 › 語言與外觀（沒登入也能調整）
export default function ProfileAppearanceScreen() {
  const { t } = useI18n();
  return (
    <Screen title={t('profile.appearance')}>
      <LanguagePicker />
      <ThemePicker />
    </Screen>
  );
}
