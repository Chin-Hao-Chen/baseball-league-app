import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { LineupSetup } from '@/components/scoring/lineup-setup';
import { Scorer } from '@/components/scoring/scorer';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { Button, Card, ErrorText, Screen } from '@/components/ui';
import { ThemedText } from '@/components/themed-text';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { loadGameContext } from '@/lib/scoring/data';
import { supabase } from '@/lib/supabase';
import { useLoad } from '@/lib/use-load';

// 記分頁：還沒有先發名單就先做賽前確認，之後進入逐球記錄
export default function ScoreScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const { session } = useAuth();
  const { data: ctx, error, reload } = useLoad(() => loadGameContext(id), [id]);
  const [busy, setBusy] = useState(false);
  const [takeError, setTakeError] = useState<string | null>(null);
  const me = session?.user.id;

  const title = ctx ? `${ctx.game.away?.name ?? '?'} @ ${ctx.game.home?.name ?? '?'}` : t('score.liveTitle');

  if (!session) {
    return (
      <Screen title={t('score.start')}>
        <SignInPrompt icon="baseball-outline" text={t('score.scorerOnly')} />
      </Screen>
    );
  }

  const takeOver = async () => {
    setBusy(true);
    const { error: e } = await supabase.rpc('start_game', { p_game_id: id });
    setBusy(false);
    if (e) setTakeError(e.message.includes('scorer locked') ? t('score.locked') : t('score.scorerOnly'));
    else reload();
  };

  const lockedByOther = ctx && ctx.game.status === 'live' && ctx.game.scorer_user_id && ctx.game.scorer_user_id !== me;

  return (
    <Screen title={title}>
      <ErrorText message={error} />
      {ctx && ctx.game.status === 'final' ? (
        <Card>
          <ThemedText type="smallBold">{t('gameStatus.final')}</ThemedText>
        </Card>
      ) : null}
      {ctx && ctx.game.status !== 'final' && !ctx.lineups ? (
        <>
          <ThemedText type="headline">{t('score.lineupTitle')}</ThemedText>
          <LineupSetup ctx={ctx} onStarted={reload} />
        </>
      ) : null}
      {ctx && ctx.lineups && ctx.game.status !== 'final' && (lockedByOther || ctx.game.status !== 'live') ? (
        <Card>
          <ThemedText type="small">{lockedByOther ? t('score.locked') : t('score.resume')}</ThemedText>
          <ErrorText message={takeError} />
          <Button label={t('score.resume')} onPress={takeOver} busy={busy} />
        </Card>
      ) : null}
      {ctx && ctx.lineups && me && ctx.game.status === 'live' && !lockedByOther ? <Scorer ctx={ctx} userId={me} onReload={reload} /> : null}
    </Screen>
  );
}
