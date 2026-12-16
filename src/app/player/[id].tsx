import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FollowButton } from '@/components/follow-button';
import { MediaPicker } from '@/components/media-picker';
import { ThemedText } from '@/components/themed-text';
import { Card, EmptyState, ErrorText, Screen, Section, Segmented, TeamBadge } from '@/components/ui';
import { Line, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { clubRole, useAuth } from '@/lib/auth';
import { loadScoredGames } from '@/lib/scoring/data';
import { aggregate, avg, emptyBatting, emptyPitching, era, fmt2, fmt3, ip, obp, ops, slg, whip } from '@/lib/scoring/stats';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Player = { id: string; club_id: string; first_name: string; last_name: string; bats: string | null; throws: string | null; positions: string[]; photo_url: string | null; club: { name: string } | null };

// 球員頁（草野球式）：基本資料與生涯打擊、投球數據
export default function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const { roles } = useAuth();
  // 草野球大多打友誼賽：成績可以分開看聯賽、友誼賽或全部
  const [scope, setScope] = useState<'all' | 'league' | 'friendly'>('all');
  const { data: loaded, error, reload } = useLoad(async () => {
    const [player, bundle] = await Promise.all([
      must<Player>(supabase.from('players').select('id, club_id, first_name, last_name, bats, throws, positions, photo_url, club:clubs(name)').eq('id', id).single()),
      loadScoredGames({ playerId: id }),
    ]);
    return { player, games: bundle.games };
  }, [id]);

  if (!loaded) return <Screen><ErrorText message={error} /></Screen>;
  const games = loaded.games.filter((g) => scope === 'all' || (scope === 'friendly') === Boolean(g.friendly));
  const mixed = loaded.games.some((g) => g.friendly) && loaded.games.some((g) => !g.friendly);
  const mine = aggregate(games).get(id);
  const { player: p } = loaded;
  const b = mine?.bat ?? emptyBatting();
  const q = mine?.pit ?? emptyPitching();
  const name = `${p.first_name} ${p.last_name}`.trim();
  const hasBat = b.pa > 0 || b.r > 0 || b.sb > 0;
  const hasPit = q.bf > 0 || q.o > 0;
  const sub = [p.club?.name, p.positions.map((x) => t(`score.pos.${x}`)).join(' · '), [p.bats, p.throws].filter(Boolean).join('/')].filter(Boolean).join(' · ');
  const tile = (k: string, v: string | number) => [t(`player.tiles.${k}`), v] as [string, string | number];

  return (
    <Screen>
      <Card tone="brand" style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <TeamBadge name={name} size={64} uri={p.photo_url} />
        <View style={{ flex: 1, gap: 4 }}>
          <ThemedText type="subtitle" style={{ color: '#fff' }}>
            {name}
          </ThemedText>
          {sub ? (
            <ThemedText type="small" style={{ color: 'rgba(255,255,255,0.7)' }}>
              {sub}
            </ThemedText>
          ) : null}
        </View>
        <FollowButton kind="player" id={p.id} light size={26} />
      </Card>
      {['owner', 'admin'].includes(clubRole(roles, p.club_id) ?? '') ? (
        <Section title={t('tools.photo')}>
          <MediaPicker kind="players" id={p.id} name={name} url={p.photo_url} onChange={reload} />
        </Section>
      ) : null}
      {mixed ? (
        <Segmented
          options={[
            { value: 'all', label: t('sandlot.scopeAll') },
            { value: 'league', label: t('sandlot.scopeLeague') },
            { value: 'friendly', label: t('sandlot.scopeFriendly') },
          ]}
          value={scope}
          onChange={(v) => setScope(v as typeof scope)}
        />
      ) : null}
      {!hasBat && !hasPit ? <EmptyState icon="stats-chart-outline" text={t('player.noStats')} /> : null}
      {hasBat ? (
        <Section title={t('player.batting')}>
          <Tiles
            items={[
              tile('g', b.g), tile('pa', b.pa), tile('ab', b.ab), tile('r', b.r),
              tile('h', b.h), tile('b2', b.b2), tile('b3', b.b3), tile('hr', b.hr),
              tile('rbi', b.rbi), tile('bb', b.bb + b.hbp), tile('k', b.k), tile('sb', b.sb),
              tile('avg', fmt3(avg(b))), tile('obp', fmt3(obp(b))), tile('slg', fmt3(slg(b))), tile('ops', fmt3(ops(b))),
            ]}
          />
        </Section>
      ) : null}
      {hasPit ? (
        <Section title={t('player.pitching')}>
          <Tiles
            items={[
              tile('w', q.w), tile('l', q.l), tile('era', fmt2(era(q))), tile('pg', q.g),
              tile('sv', q.sv), tile('hd', q.hd), tile('ip', ip(q.o)), tile('ph', q.h),
              tile('pr', q.r), tile('er', q.er), tile('phr', q.hr), tile('pbb', q.bb),
              tile('pk', q.k), tile('whip', fmt2(whip(q))), tile('np', q.np),
            ]}
          />
        </Section>
      ) : null}
    </Screen>
  );
}

function Tiles({ items }: { items: [string, string | number][] }) {
  const theme = useTheme();
  return (
    <View style={styles.tiles}>
      {items.map(([l, v]) => (
        <View key={l} style={[styles.tile, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
          <ThemedText style={{ fontSize: 20, lineHeight: 26, fontWeight: 900, fontVariant: ['tabular-nums'] }}>{v}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12, lineHeight: 16 }} numberOfLines={1}>
            {l}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '23%', flexGrow: 1, alignItems: 'center', paddingVertical: 10, borderRadius: Radius.md, borderWidth: Line },
});
