import { PlayerLink } from '@/components/player-link';
import { AddPanel, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

// 個人頁 › 我的球員資料：已連結的球員檔案、俱樂部的邀請，或輸入認領碼
export default function ProfilePlayerScreen() {
  const { t } = useI18n();
  const { roles, invites } = useAuth();
  return (
    <Screen title={t('profile.player')}>
      {invites.length > 0 || roles.players.length === 0 ? (
        <PlayerLink />
      ) : (
        <>
          <PlayerLink />
          <AddPanel label={t('sandlot.linkAnotherTitle')}>{() => <PlayerLink showLinked={false} />}</AddPanel>
        </>
      )}
    </Screen>
  );
}
