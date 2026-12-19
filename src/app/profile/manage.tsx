import { CreateOrg, ManageSection } from '@/components/manage-section';
import { Screen } from '@/components/ui';
import { useI18n } from '@/i18n';

// 個人頁 › 管理：我有角色的聯盟與俱樂部，以及建立新的
export default function ProfileManageScreen() {
  const { t } = useI18n();
  return (
    <Screen title={t('profile.manage')}>
      <ManageSection />
      <CreateOrg />
    </Screen>
  );
}
