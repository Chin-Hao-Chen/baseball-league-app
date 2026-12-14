import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, ErrorText, Row, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';

// 上傳隊徽或球員照片到 Supabase Storage（media/teams/<id>.jpg、media/players/<id>.jpg），
// 再把公開網址寫回 teams.logo_url 或 players.photo_url
export function MediaPicker({ kind, id, name, url, onChange }: { kind: 'teams' | 'players'; id: string; name: string; url: string | null; onChange: () => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const table = kind;
  const column = kind === 'teams' ? 'logo_url' : 'photo_url';

  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setError(t('tools.permission'));
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (res.canceled || !res.assets[0]) return;
    setBusy(true);
    setError(null);
    try {
      const asset = res.assets[0];
      const body = await (await fetch(asset.uri)).arrayBuffer();
      const path = `${kind}/${id}.jpg`;
      const up = await supabase.storage.from('media').upload(path, body, { contentType: asset.mimeType ?? 'image/jpeg', upsert: true });
      if (up.error) throw up.error;
      const publicUrl = `${supabase.storage.from('media').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
      const { error: e } = await supabase.from(table).update({ [column]: publicUrl }).eq('id', id);
      if (e) throw e;
      onChange();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    await supabase.storage.from('media').remove([`${kind}/${id}.jpg`]);
    const { error: e } = await supabase.from(table).update({ [column]: null }).eq('id', id);
    setBusy(false);
    if (e) setError(e.message);
    else onChange();
  };

  return (
    <View style={{ gap: 8 }}>
      <Row gap={12}>
        <TeamBadge name={name} uri={url} size={72} />
        <View style={{ flex: 1, gap: 8 }}>
          <Button compact icon="image-outline" label={busy ? t('tools.uploading') : t('tools.upload')} onPress={pick} busy={busy} />
          {url ? <Button compact variant="secondary" label={t('tools.remove')} onPress={remove} disabled={busy} /> : null}
        </View>
      </Row>
      <ErrorText message={error} />
    </View>
  );
}
