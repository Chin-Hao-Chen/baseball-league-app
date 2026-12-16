import { ThemedText } from '@/components/themed-text';
import { Field, Segmented } from '@/components/ui';
import { useI18n } from '@/i18n';
import { FLEX_MAX, FLEX_MIN, INNING_CHOICES, type GameRules } from '@/lib/scoring/rules';

// 比賽規則設定：局數、打序人數、再上場、時間限制（友誼賽與聯賽共用）
export function RulesEditor({ value, onChange }: { value: GameRules; onChange: (r: GameRules) => void }) {
  const { t } = useI18n();
  const yesNo = (on: boolean) => (on ? 'yes' : 'no');
  const label = (key: string) => (
    <ThemedText type="label" themeColor="textSecondary">
      {t(key)}
    </ThemedText>
  );
  return (
    <>
      {label('sandlot.innings')}
      <Segmented
        wrap
        options={INNING_CHOICES.map((n) => ({ value: String(n), label: t('sandlot.inningsN', { n }) }))}
        value={String(value.innings)}
        onChange={(v) => onChange({ ...value, innings: Number(v) })}
      />
      {label('sandlot.lineupSize')}
      <Segmented
        wrap
        options={[
          { value: 'no', label: t('sandlot.nine') },
          { value: 'yes', label: t('sandlot.flex', { min: FLEX_MIN, max: FLEX_MAX }) },
        ]}
        value={yesNo(value.flexLineup)}
        onChange={(v) => onChange({ ...value, flexLineup: v === 'yes' })}
      />
      {label('sandlot.reentry')}
      <Segmented
        wrap
        options={[
          { value: 'yes', label: t('sandlot.allowed') },
          { value: 'no', label: t('sandlot.notAllowed') },
        ]}
        value={yesNo(value.reentry)}
        onChange={(v) => onChange({ ...value, reentry: v === 'yes' })}
      />
      <Field
        label={t('sandlot.timeLimit')}
        value={value.timeLimit ? String(value.timeLimit) : ''}
        onChangeText={(v) => {
          const n = parseInt(v.replace(/\D/g, ''), 10);
          onChange({ ...value, timeLimit: n > 0 ? n : null });
        }}
        placeholder="90"
        keyboardType="number-pad"
      />
    </>
  );
}

// 一行摘要：「7 局 · 打序 7–20 人 · 可再上場 · 時間限制 90 分」
export function useRulesSummary() {
  const { t } = useI18n();
  return (r: GameRules) =>
    [
      t('sandlot.inningsN', { n: r.innings }),
      r.flexLineup ? t('sandlot.flex', { min: FLEX_MIN, max: FLEX_MAX }) : t('sandlot.nine'),
      t(r.reentry ? 'sandlot.reentryOn' : 'sandlot.reentryOff'),
      r.timeLimit ? t('sandlot.timeLimitN', { n: r.timeLimit }) : null,
    ]
      .filter(Boolean)
      .join(' · ');
}
