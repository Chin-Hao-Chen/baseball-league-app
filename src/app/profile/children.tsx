import { GuardianLink } from '@/components/guardian-link';
import { Screen } from '@/components/ui';
import { useI18n } from '@/i18n';

// 個人頁 › 我的小孩：家長連結的小孩與俱樂部的邀請
export default function ProfileChildrenScreen() {
  const { t } = useI18n();
  return (
    <Screen title={t('guardian.title')}>
      <GuardianLink />
    </Screen>
  );
}
