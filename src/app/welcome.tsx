import { router, type Href } from 'expo-router';
import { useState } from 'react';

import { PlayerLink } from '@/components/player-link';
import { Button, Icon, IconTile, ListItem, Screen, type IconName } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

type Choice = 'player' | 'fan' | 'admin';

const choices: { value: Choice; icon: IconName; tone: 'brand' | 'accent' | 'success'; next: Href }[] = [
  { value: 'player', icon: 'baseball', tone: 'brand', next: '/schedule' },
  { value: 'fan', icon: 'megaphone', tone: 'accent', next: '/' },
  { value: 'admin', icon: 'shield-checkmark', tone: 'success', next: '/manage' },
];

// 第一次登入的引導：選身分，球員順便連結球員檔案
export default function WelcomeScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const { finishOnboarding, roles } = useAuth();
  const [choice, setChoice] = useState<Choice | null>(roles.player ? 'player' : null);
  const [busy, setBusy] = useState(false);

  async function finish(next: Href) {
    setBusy(true);
    await finishOnboarding();
    setBusy(false);
    if (router.canGoBack()) router.back();
    router.navigate(next);
  }

  const selected = choices.find((c) => c.value === choice);

  return (
    <Screen title={t('welcome.title')} subtitle={t('welcome.subtitle')}>
      {choices.map((c) => (
        <ListItem
          key={c.value}
          leading={<IconTile name={c.icon} tone={c.tone} />}
          title={t(`welcome.${c.value}`)}
          subtitle={t(`welcome.${c.value}Hint`)}
          onPress={() => setChoice(c.value)}
          trailing={
            <Icon
              name={choice === c.value ? 'checkmark-circle' : 'ellipse-outline'}
              size={26}
              color={choice === c.value ? theme.brand : theme.border}
            />
          }
        />
      ))}
      {choice === 'player' ? <PlayerLink /> : null}
      <Button
        icon="arrow-forward"
        label={t('welcome.continue')}
        disabled={!selected}
        busy={busy}
        onPress={() => selected && finish(selected.next)}
      />
      <Button label={t('welcome.skip')} variant="ghost" onPress={() => finish('/')} />
    </Screen>
  );
}
