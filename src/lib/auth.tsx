import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase';

type Owned = { id: string; name: string } | null;

export type Roles = {
  league: Owned; // 我擁有的聯盟
  club: Owned; // 我擁有的俱樂部
  player: { id: string; club_id: string; first_name: string; last_name: string; club: { name: string } | null } | null; // 我認領的球員檔案
  children: Child[]; // 我以家長身分追蹤的球員
};

// 俱樂部用我的登入 Email 建立、等我確認的球員檔案
export type Child = { id: string; first_name: string; last_name: string; club: { name: string } | null };

export type PlayerInvite = { player_id: string; first_name: string; last_name: string; club_name: string };

type AuthState = {
  session: Session | null;
  loading: boolean;
  roles: Roles;
  refreshRoles: () => Promise<void>;
  signOut: () => Promise<void>;
  onboarded: boolean | null; // null = 還在讀取或未登入
  finishOnboarding: () => Promise<void>;
  invites: PlayerInvite[];
  guardianInvites: PlayerInvite[];
};

const emptyRoles: Roles = { league: null, club: null, player: null, children: [] };

const AuthContext = createContext<AuthState>({
  session: null,
  loading: true,
  roles: emptyRoles,
  refreshRoles: async () => {},
  signOut: async () => {},
  onboarded: null,
  finishOnboarding: async () => {},
  invites: [],
  guardianInvites: [],
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<Roles>(emptyRoles);
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [invites, setInvites] = useState<PlayerInvite[]>([]);
  const [guardianInvites, setGuardianInvites] = useState<PlayerInvite[]>([]);

  const loadRoles = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setRoles(emptyRoles);
      setOnboarded(null);
      setInvites([]);
      setGuardianInvites([]);
      return;
    }
    const [league, club, player, profile, pending, children, pendingChildren] = await Promise.all([
      supabase.from('leagues').select('id, name').eq('owner_id', userId).maybeSingle(),
      supabase.from('clubs').select('id, name').eq('owner_id', userId).maybeSingle(),
      supabase.from('players').select('id, club_id, first_name, last_name, club:clubs(name)').eq('user_id', userId).maybeSingle(),
      supabase.from('profiles').select('onboarded_at').eq('id', userId).maybeSingle(),
      supabase.rpc('my_player_invites'),
      supabase.from('player_guardians').select('player:players(id, first_name, last_name, club:clubs(name))').eq('user_id', userId),
      supabase.rpc('my_guardian_invites'),
    ]);
    const kids = ((children.data ?? []) as unknown as { player: Child | null }[]).flatMap((g) => (g.player ? [g.player] : []));
    setRoles({ league: league.data, club: club.data, player: player.data as Roles['player'], children: kids });
    setGuardianInvites((pendingChildren.data as PlayerInvite[] | null) ?? []);
    setInvites((pending.data as PlayerInvite[] | null) ?? []);
    // 讀不到個人資料時不要一直跳引導頁
    setOnboarded(profile.error ? true : Boolean(profile.data?.onboarded_at));
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadRoles(data.session?.user.id);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      // 不在回呼裡直接 await Supabase 查詢，避免鎖死
      setTimeout(() => loadRoles(next?.user.id), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadRoles]);

  const value: AuthState = {
    session,
    loading,
    roles,
    refreshRoles: () => loadRoles(session?.user.id),
    signOut: async () => {
      await supabase.auth.signOut();
    },
    onboarded,
    finishOnboarding: async () => {
      if (!session) return;
      await supabase.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', session.user.id);
      setOnboarded(true);
    },
    invites,
    guardianInvites,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
