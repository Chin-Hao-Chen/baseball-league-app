import { useState } from 'react';
import { View } from 'react-native';

import { DeleteButton } from '@/components/delete-button';
import { GameCard, type GameRow } from '@/components/game-card';
import { Button, ErrorText, Field, Grow, Row, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';

const gameStatuses = ['scheduled', 'live', 'final', 'postponed', 'cancelled'];

// 不逐球記分時直接輸入比分與狀態（聯賽管理員、俱樂部的友誼賽）
export function GameEditor({ game, onSaved, canDelete }: { game: GameRow; onSaved: () => void; canDelete: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [away, setAway] = useState(String(game.away_score));
  const [home, setHome] = useState(String(game.home_score));
  const [status, setStatus] = useState(game.status);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const { error } = await supabase
      .from('games')
      .update({ status, away_score: Number(away) || 0, home_score: Number(home) || 0 })
      .eq('id', game.id);
    setError(error ? error.message : null);
    if (!error) {
      setOpen(false);
      onSaved();
    }
  }

  return (
    <GameCard
      game={game}
      footer={
        open ? (
          <View style={{ gap: 10 }}>
            <Row>
              <Grow>
                <Field
                  label={t('manageCompetition.runs', { team: game.away?.name ?? t('common.away') })}
                  value={away}
                  onChangeText={setAway}
                  keyboardType="number-pad"
                />
              </Grow>
              <Grow>
                <Field
                  label={t('manageCompetition.runs', { team: game.home?.name ?? t('common.home') })}
                  value={home}
                  onChangeText={setHome}
                  keyboardType="number-pad"
                />
              </Grow>
            </Row>
            <Segmented wrap options={gameStatuses.map((value) => ({ value, label: t(`gameStatus.${value}`) }))} value={status} onChange={setStatus} />
            <ErrorText message={error} />
            <Row>
              <Grow>
                <Button label={t('common.cancel')} variant="secondary" onPress={() => setOpen(false)} />
              </Grow>
              <Grow>
                <Button label={t('common.save')} onPress={save} />
              </Grow>
            </Row>
            {canDelete ? <DeleteButton compact={false} onDelete={() => supabase.from('games').delete().eq('id', game.id)} onDone={onSaved} /> : null}
          </View>
        ) : (
          <Button compact icon="create-outline" label={t('manageCompetition.editScore')} variant="secondary" onPress={() => setOpen(true)} />
        )
      }
    />
  );
}
