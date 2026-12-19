import { SetPassword } from '@/components/profile-sections';
import { Screen } from '@/components/ui';
import { useI18n } from '@/i18n';

// 個人頁 › 密碼
export default function ProfilePasswordScreen() {
  const { t } = useI18n();
  return (
    <Screen title={t('profile.password')}>
      <SetPassword />
    </Screen>
  );
}
