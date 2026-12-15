import { useState } from 'react';

import { DeleteButton } from '@/components/delete-button';
import { AddPanel, Button, EmptyState, ErrorText, Field, IconTile, ListItem, Section } from '@/components/ui';
import { useI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Venue = { id: string; name: string; address: string | null };

// 俱樂部的球場：新增、刪除；聯盟排賽程與友誼賽都從這裡選
export function ClubVenues({ clubId, canDelete = true }: { clubId: string; canDelete?: boolean }) {
  const { t } = useI18n();
  const { data, reload } = useLoad(() => must<Venue[]>(supabase.from('venues').select('id, name, address').eq('club_id', clubId).order('name')), [clubId]);
  return (
    <Section title={t('common.venues')}>
      {data && data.length === 0 ? <EmptyState icon="location-outline" text={t('common.noVenues')} /> : null}
      {data?.map((v) => (
        <ListItem
          key={v.id}
          leading={<IconTile name="location" tone="accent" />}
          title={v.name}
          subtitle={v.address ?? undefined}
          trailingAction
          trailing={canDelete ? <DeleteButton onDelete={() => supabase.from('venues').delete().eq('id', v.id)} onDone={reload} /> : undefined}
        />
      ))}
      <CreateVenue clubId={clubId} onDone={reload} />
    </Section>
  );
}

function CreateVenue({ clubId, onDone }: { clubId: string; onDone: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(close: () => void) {
    const { error } = await supabase.from('venues').insert({ club_id: clubId, name: name.trim(), address: address.trim() || null });
    setError(error ? error.message : null);
    if (!error) {
      setName('');
      setAddress('');
      close();
      onDone();
    }
  }

  return (
    <AddPanel label={t('common.newVenue')}>
      {(close) => (
        <>
          <Field label={t('common.venueName')} value={name} onChangeText={setName} />
          <Field label={t('common.venueAddress')} value={address} onChangeText={setAddress} />
          <ErrorText message={error} />
          <Button icon="add" label={t('common.newVenue')} onPress={() => submit(close)} disabled={name.trim().length < 2} />
        </>
      )}
    </AddPanel>
  );
}
