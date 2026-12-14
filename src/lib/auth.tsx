import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase';

type Owned = { id: string; name: string } | null;

export type Roles = {
  league: Owned; // 我擁有的聯盟
  club: Owned; // 我擁有的俱樂部
  player: { id: string; club_id: string; first_name: string; last_name: string } | null; // 我認領的球員檔案
};

type AuthState = {
  session: Session | null;
  loading: boolean;
  roles: Roles;
  refreshRoles: () => Promise<void>;
  signOut: () => Promise<void>;
};

const emptyRoles: Roles = { league: null, club: null, player: null };

const AuthContext = createContext<AuthState>({
  session: null,
  loading: true,
  roles: emptyRoles,
  refreshRoles: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<Roles>(emptyRoles);

  const loadRoles = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setRoles(emptyRoles);
      return;
    }
    const [league, club, player] = await Promise.all([
      supabase.from('leagues').select('id, name').eq('owner_id', userId).maybeSingle(),
      supabase.from('clubs').select('id, name').eq('owner_id', userId).maybeSingle(),
      supabase.from('players').select('id, club_id, first_name, last_name').eq('user_id', userId).maybeSingle(),
    ]);
    setRoles({ league: league.data, club: club.data, player: player.data });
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
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
