import { ThemedText } from '@/components/themed-text';
import { LinkRow } from '@/components/rows';
import { ErrorText, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type LeagueRow = { id: string; name: string; country: string | null; competitions: { id: string }[] };

// 探索：不需登入即可瀏覽公開聯盟
export default function ExploreScreen() {
  const { data: leagues, error } = useLoad(() =>
    must<LeagueRow[]>(
      supabase.from('leagues').select('id, name, country, competitions(id)').eq('is_public', true).order('name'),
    ),
  );

  return (
    <Screen title="探索聯盟">
      <ErrorText message={error} />
      {leagues?.length === 0 && <ThemedText themeColor="textSecondary">目前還沒有公開的聯盟。</ThemedText>}
      {leagues?.map((l) => (
        <LinkRow
          key={l.id}
          href={`/league/${l.id}`}
          title={l.name}
          subtitle={[l.country, `${l.competitions.length} 個聯賽`].filter(Boolean).join(' · ')}
        />
      ))}
    </Screen>
  );
}
