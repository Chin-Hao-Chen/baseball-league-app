import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Line, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { playerLabel, type RosterPlayer } from '@/lib/scoring/data';
import type { LogEntry } from '@/lib/scoring/engine';

export function useLogText(players: Record<string, RosterPlayer>) {
  const { t } = useI18n();
  return (e: LogEntry): string => {
    const name = (id: string | null) => playerLabel(players, id);
    if (e.kind === 'side') return `— ${t('score.sideRetired')} —`;
    if (e.kind === 'end') return `— ${t('score.ended', { away: e.away, home: e.home })}${e.reason ? ` · ${t(`sandlot.end.${e.reason}`)}` : ''} —`;
    if (e.kind === 'play') {
      const half = t(e.top ? 'score.top' : 'score.bottom', { n: e.inning });
      const runs = e.runs ? `（${t('score.runs', { n: e.runs })}）` : '';
      return `${half}  ${e.batter ? `${name(e.batter)}  ` : ''}${t(`score.plays.${e.k}`)}${runs}`;
    }
    const key = { pit: 'subPit', ph: 'subPh', pr: 'subPr', pos: 'subPos', in: 'subIn' }[e.sub];
    return t(`score.${key}`, { a: name(e.a), b: name(e.b), pos: e.pos ? t(`score.posLong.${e.pos}`) : '' });
  };
}

// 比賽紀錄：新的在最上面
export function PlayLog({ log, players, limit = 60 }: { log: LogEntry[]; players: Record<string, RosterPlayer>; limit?: number }) {
  const theme = useTheme();
  const { t } = useI18n();
  const text = useLogText(players);
  return (
    <View style={[styles.box, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      {log.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.item}>
          {t('score.noLog')}
        </ThemedText>
      ) : (
        log.slice(0, limit).map((e, i) => (
          <ThemedText
            key={`${e.seq}-${i}`}
            type="small"
            themeColor={e.kind === 'play' ? 'text' : 'textSecondary'}
            style={[styles.item, i < Math.min(log.length, limit) - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border }]}>
            {text(e)}
          </ThemedText>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: Line, borderRadius: Radius.lg, paddingHorizontal: 12 },
  item: { paddingVertical: 8 },
});
