import { TransferRequest } from '@/components/profile-sections';
import { EmptyState, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

// 個人頁 › 轉隊：每個連結的球員檔案各自可以申請轉到別的俱樂部
export default function ProfileTransferScreen() {
  const { t } = useI18n();
  const { roles } = useAuth();
  return (
    <Screen title={t('profile.transfer')}>
      {roles.players.length === 0 ? <EmptyState icon="swap-horizontal" text={t('profile.playerHint')} /> : null}
      {roles.players.map((p) => (
        <TransferRequest key={p.id} playerId={p.id} fromClubId={p.club_id} clubName={roles.players.length > 1 ? p.club?.name : undefined} />
      ))}
    </Screen>
  );
}
