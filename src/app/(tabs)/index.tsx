import { useEffect, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Card, ErrorText, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';

type LeagueRow = { id: string; name: string; country: string | null; competitions: { id: string }[] };

// 探索：不需登入即可瀏覽公開聯盟
export default function ExploreScreen() {
  const [leagues, setLeagues] = useState<LeagueRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('leagues')
      .select('id, name, country, competitions(id)')
      .eq('is_public', true)
      .order('name')
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setLeagues(data as LeagueRow[]);
      });
  }, []);

  return (
    <Screen title="探索聯盟">
      <ErrorText message={error} />
      {leagues?.length === 0 && <ThemedText themeColor="textSecondary">目前還沒有公開的聯盟。</ThemedText>}
      {leagues?.map((l) => (
        <Card key={l.id}>
          <ThemedText type="smallBold">{l.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[l.country, `${l.competitions.length} 個聯賽`].filter(Boolean).join(' · ')}
          </ThemedText>
        </Card>
      ))}
    </Screen>
  );
}
