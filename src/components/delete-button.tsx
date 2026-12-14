import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import { useI18n } from '@/i18n';

type Result = PromiseLike<{ error: { message: string; code?: string } | null }>;

// 兩段式刪除：第一次點變成「再點一次刪除」，4 秒內再點才真的刪
export function DeleteButton({ onDelete, onDone, label, warning, compact = true }: { onDelete: () => Result; onDone?: () => void; label?: string; warning?: string; compact?: boolean }) {
  const { t } = useI18n();
  // 列表裡沒指定文字時只顯示垃圾桶圖示，點一下變成「刪除」再確認
  const iconOnly = compact && !label;
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);

  async function press() {
    if (!armed) return setArmed(true);
    setBusy(true);
    const { error } = await onDelete();
    setBusy(false);
    setArmed(false);
    if (error) return setError(error.code === '23503' ? t('common.deleteBlocked') : error.message);
    setError(null);
    onDone?.();
  }

  return (
    <View style={{ gap: 4, alignItems: compact ? 'flex-end' : 'stretch' }}>
      <Button compact={compact} variant={armed ? 'primary' : 'danger'} icon="trash-outline" label={armed ? (iconOnly ? t('common.delete') : t('common.confirmDelete')) : iconOnly ? '' : (label ?? t('common.delete'))}
        accessibilityLabel={label ?? t('common.delete')} onPress={press} busy={busy} />
      {armed && warning ? (
        <ThemedText type="small" themeColor="textSecondary">
          {warning}
        </ThemedText>
      ) : null}
      {error ? (
        <ThemedText type="small" style={{ color: '#C8102E' }}>
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}
