import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Line, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import type { LiveSnapshot } from '@/lib/scoring/engine';

// 比分表（草野球式）：左邊隊名固定、中間逐局可橫向捲動、右邊 R/H/E 固定
export function LineScore({ names, snap, score, innings, final }: { names: [string, string]; snap: LiveSnapshot; score: [number, number]; innings: number; final?: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const n = Math.max(innings, snap.inning);
  const done = final || snap.over;
  const cols = Array.from({ length: n }, (_, i) => i);
  const current = (side: number, i: number) => !done && i + 1 === snap.inning && (side === 0) === snap.top;
  const cell = (side: 0 | 1, i: number) => {
    const v = snap.runs[side]?.[i];
    if (v === undefined) return done && side === 1 && score[1] > score[0] && i + 1 >= snap.inning ? 'X' : '';
    return String(v);
  };
  const border = { borderColor: theme.border };
  return (
    <View style={[styles.box, border, { backgroundColor: theme.backgroundElement }]}>
      <View style={[styles.names, border]}>
        <ThemedText style={[styles.th]}> </ThemedText>
        {names.map((nm, i) => (
          <ThemedText key={i} numberOfLines={1} style={[styles.name]}>
            {nm}
          </ThemedText>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
        <View>
          <View style={styles.row}>
            {cols.map((i) => (
              <ThemedText key={i} themeColor="textSecondary" style={[styles.th, styles.c, !done && i + 1 === snap.inning && { color: theme.text }]}>
                {i + 1}
              </ThemedText>
            ))}
          </View>
          {([0, 1] as const).map((side) => (
            <View key={side} style={styles.row}>
              {cols.map((i) => (
                <ThemedText key={i} style={[styles.td, styles.c, current(side, i) && { backgroundColor: theme.lampSoft }]}>
                  {cell(side, i)}
                </ThemedText>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={[styles.totals, border]}>
        <View style={styles.row}>
          {(['r', 'h', 'e'] as const).map((k) => (
            <ThemedText key={k} themeColor="textSecondary" style={[styles.th, styles.c]}>
              {t(`score.line.${k}`)}
            </ThemedText>
          ))}
        </View>
        {([0, 1] as const).map((side) => (
          <View key={side} style={styles.row}>
            <ThemedText style={[styles.td, styles.c, { fontWeight: 900 }]}>{score[side]}</ThemedText>
            <ThemedText style={[styles.td, styles.c]}>{snap.hits[side]}</ThemedText>
            <ThemedText style={[styles.td, styles.c]}>{snap.errors[side]}</ThemedText>
          </View>
        ))}
      </View>
    </View>
  );
}

// 好壞球與出局的燈號
export function CountDots({ balls, strikes, outs }: { balls: number; strikes: number; outs: number }) {
  const theme = useTheme();
  const { t } = useI18n();
  const row = (label: string, n: number, max: number, color: string) => (
    <View style={styles.dotRow}>
      <ThemedText type="smallBold" style={{ width: 22 }}>
        {label}
      </ThemedText>
      {Array.from({ length: max }, (_, i) => (
        <View key={i} style={[styles.dot, { borderColor: i < n ? color : theme.border, backgroundColor: i < n ? color : 'transparent' }]} />
      ))}
    </View>
  );
  return (
    <View style={{ gap: 8 }}>
      {row(t('score.b'), balls, 3, theme.success)}
      {row(t('score.s'), strikes, 2, theme.lamp)}
      {row(t('score.o'), outs, 2, theme.accent)}
    </View>
  );
}

// 壘包圖：有跑者的壘包亮黃色，裡面寫打序
export function Diamond({ bases, labels, size = 120 }: { bases: boolean[]; labels?: (string | null)[]; size?: number }) {
  const theme = useTheme();
  const b = size * 0.2;
  const pos = [
    { left: size - b * 1.25, top: size / 2 - b / 2 },
    { left: size / 2 - b / 2, top: b * 0.25 },
    { left: b * 0.25, top: size / 2 - b / 2 },
  ];
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          position: 'absolute',
          left: size * 0.2,
          top: size * 0.2,
          width: size * 0.6,
          height: size * 0.6,
          borderWidth: 2,
          borderColor: theme.border,
          transform: [{ rotate: '45deg' }],
        }}
      />
      {pos.map((p, i) => (
        <View
          key={i}
          style={[
            styles.base,
            { left: p.left, top: p.top, width: b, height: b, backgroundColor: bases[i] ? theme.lamp : theme.backgroundElement, borderColor: bases[i] ? '#B7791F' : theme.textSecondary },
          ]}>
          {bases[i] && labels?.[i] ? <ThemedText style={{ transform: [{ rotate: '-45deg' }], fontSize: 11, lineHeight: 13, fontWeight: 900, color: '#1B2A41' }}>{labels[i]}</ThemedText> : null}
        </View>
      ))}
      <View
        style={[
          styles.base,
          { left: size / 2 - b / 2, top: size - b * 1.15, width: b, height: b, backgroundColor: theme.backgroundElement, borderColor: theme.textSecondary },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', borderWidth: Line, borderRadius: Radius.md, overflow: 'hidden' },
  names: { width: 96, borderRightWidth: Line },
  totals: { borderLeftWidth: Line },
  row: { flexDirection: 'row' },
  th: { fontSize: 12, lineHeight: 16, fontWeight: 800, paddingVertical: 8, textAlign: 'center' },
  name: { fontSize: 14, lineHeight: 18, fontWeight: 900, paddingVertical: 9, paddingHorizontal: 8 },
  td: { fontSize: 16, lineHeight: 18, fontWeight: 700, paddingVertical: 9, fontVariant: ['tabular-nums'] },
  c: { width: 32, textAlign: 'center' },
  dotRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  base: { position: 'absolute', borderWidth: 2, transform: [{ rotate: '45deg' }], alignItems: 'center', justifyContent: 'center' },
});
