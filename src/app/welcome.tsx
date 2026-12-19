import { router } from 'expo-router';
import { useState } from 'react';

import { GuardianLink } from '@/components/guardian-link';
import { PlayerLink } from '@/components/player-link';
import { Button, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

// 第一次登入：只有俱樂部已經用這個 Email 建了球員檔案（或把我列為家長）時才會出現，一鍵確認「這是你嗎？」
// 不再讓使用者選身分：權限依實際行為而來（被加進名單＝球員，建立聯盟／俱樂部＝管理員）
export default function WelcomeScreen() {
  const { t } = useI18n();
  const { finishOnboarding, invites, guardianInvites } = useAuth();
  const [busy, setBusy] = useState(false);

  async function finish() {
    setBusy(true);
    await finishOnboarding();
    setBusy(false);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <Screen title={t('welcome.title')} subtitle={t('welcome.subtitle')}>
      {invites.length > 0 ? <PlayerLink /> : null}
      {guardianInvites.length > 0 ? <GuardianLink /> : null}
      <Button icon="arrow-forward" label={t('welcome.continue')} busy={busy} onPress={finish} />
    </Screen>
  );
}
