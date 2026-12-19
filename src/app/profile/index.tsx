import { View } from 'react-native';

import { BlockGrid, BlockTile } from '@/components/block-tile';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen, TeamBadge } from '@/components/ui';
import { useI18n } from '@/i18n';
import { languageNames } from '@/i18n/strings';
import { useAuth } from '@/lib/auth';

// 個人頁：上面是自己的名字卡，下面是一塊塊的入口，點進去才看到細節；只放跟這個人有關的方塊
export default function ProfileScreen() {
  const { session, roles, signOut, guardianInvites, invites } = useAuth();
  const { t, lang } = useI18n();

  const appearance = (
    <BlockTile icon="color-palette" tone="accent" title={t('profile.appearance')} hint={languageNames[lang]} href="/profile/appearance" />
  );

  if (!session) {
    return (
      <Screen title={t('profile.title')}>
        <SignInPrompt icon="person-circle-outline" text={t('profile.signedOut')} />
        <BlockGrid>{appearance}</BlockGrid>
      </Screen>
    );
  }

  const email = session.user.email ?? '';
  const name = roles.player ? `${roles.player.first_name} ${roles.player.last_name}` : email;
  const orgs = roles.leagues.length + roles.clubs.length;
  const clubs = [...new Set(roles.players.map((p) => p.club?.name).filter(Boolean))].join('・');
  const showChildren = roles.children.length > 0 || guardianInvites.length > 0;

  return (
    <Screen title={t('profile.title')}>
      <Card tone="brand">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <TeamBadge name={name} size={52} />
          <View style={{ flex: 1 }}>
            <ThemedText type="headline" style={{ color: '#fff' }}>
              {name}
            </ThemedText>
            <ThemedText type="small" style={{ color: 'rgba(255,255,255,0.75)' }}>
              {roles.player ? email : t('profile.account')}
            </ThemedText>
          </View>
        </View>
      </Card>
      <BlockGrid>
        <BlockTile
          icon="briefcase"
          title={t('profile.manage')}
          hint={orgs ? t('profile.manageHint') : t('profile.manageCreateHint')}
          badge={orgs ? String(orgs) : undefined}
          href="/profile/manage"
        />
        <BlockTile
          icon="person"
          tone="success"
          title={t('profile.player')}
          hint={clubs || t('profile.playerHint')}
          badge={invites.length ? String(invites.length) : undefined}
          href="/profile/player"
        />
        {roles.players.length > 0 ? (
          <BlockTile icon="swap-horizontal" tone="accent" title={t('profile.transfer')} hint={t('profile.transferHint')} href="/profile/transfer" />
        ) : null}
        {showChildren ? (
          <BlockTile
            icon="people"
            tone="success"
            title={t('guardian.title')}
            hint={t('profile.childrenHint')}
            badge={guardianInvites.length ? String(guardianInvites.length) : undefined}
            href="/profile/children"
          />
        ) : null}
        <BlockTile icon="key" title={t('profile.password')} hint={t('profile.passwordShortHint')} href="/profile/password" />
        {appearance}
      </BlockGrid>
      <View style={{ marginTop: 12 }}>
        <Button icon="log-out-outline" label={t('profile.signOut')} variant="danger" onPress={signOut} />
      </View>
    </Screen>
  );
}
