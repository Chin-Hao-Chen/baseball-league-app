import { useState } from 'react';

import { Button, ErrorText, Field, Grow, Row } from '@/components/ui';
import { useI18n } from '@/i18n';
import { guestPlayer, type RosterPlayer } from '@/lib/scoring/data';
import { supabase } from '@/lib/supabase';

// 新增客串球員：只填名字（和背號），不需要帳號，只屬於這一場比賽
export function GuestAdd({ gameId, side, onAdded }: { gameId: string; side: 'home' | 'away'; onAdded: (p: RosterPlayer) => void }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('add_game_guest', { p_game_id: gameId, p_side: side, p_name: n, p_number: number.trim() || null });
    setBusy(false);
    if (e) return setError(e.message);
    onAdded(guestPlayer({ id: data as string, first_name: n, guest_number: number.trim() || null }));
    setName('');
    setNumber('');
  }

  return (
    <>
      <Row>
        <Grow>
          <Field label={t('sandlot.guestName')} value={name} onChangeText={setName} />
        </Grow>
        <Grow>
          <Field label={t('sandlot.guestNumber')} value={number} onChangeText={setNumber} keyboardType="number-pad" />
        </Grow>
      </Row>
      <ErrorText message={error} />
      <Button compact icon="person-add" variant="secondary" label={t('sandlot.addGuest')} onPress={add} busy={busy} disabled={!name.trim()} />
    </>
  );
}
