import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { unregisterPushToken } from '@/lib/push';
import { supabase } from '@/lib/supabase';

// 我在聯盟或俱樂部的角色：擁有者（全部）、管理員（新增和編輯，不能刪）、記錄員（只能記分）
export type OrgRole = 'owner' | 'admin' | 'scorer';
export type Org = { id: string; name: string; role: OrgRole; archived?: boolean };

export type Roles = {
  leagues: Org[]; // 我有角色的聯盟
  clubs: Org[]; // 我有角色的俱樂部
  players: MyPlayer[]; // 我認領的球員檔案（每個俱樂部一個，草野球常同時在幾支隊打球）
  player: MyPlayer | null; // 第一個球員檔案，顯示名字用
  children: Child[]; // 我以家長身分追蹤的球員
};

export type MyPlayer = { id: string; club_id: string; first_name: string; last_name: string; club: { name: string } | null };

// 俱樂部用我的登入 Email 建立、等我確認的球員檔案
export type Child = { id: string; club_id: string; first_name: string; last_name: string; club: { name: string } | null };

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

const emptyRoles: Roles = { leagues: [], clubs: [], players: [], player: null, children: [] };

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
    const [ownLeagues, staffLeagues, ownClubs, staffClubs, player, profile, pending, children, pendingChildren] = await Promise.all([
      supabase.from('leagues').select('id, name').eq('owner_id', userId).order('name'),
      supabase.from('league_admins').select('role, league:leagues(id, name)').eq('user_id', userId),
      supabase.from('clubs').select('id, name, archived_at').eq('owner_id', userId).order('name'),
      supabase.from('club_admins').select('role, club:clubs(id, name, archived_at)').eq('user_id', userId),
      supabase.from('players').select('id, club_id, first_name, last_name, club:clubs(name)').eq('user_id', userId).order('created_at'),
      supabase.from('profiles').select('onboarded_at').eq('id', userId).maybeSingle(),
      supabase.rpc('my_player_invites'),
      supabase.from('player_guardians').select('player:players(id, club_id, first_name, last_name, club:clubs(name))').eq('user_id', userId),
      supabase.rpc('my_guardian_invites'),
    ]);
    const kids = ((children.data ?? []) as unknown as { player: Child | null }[]).flatMap((g) => (g.player ? [g.player] : []));
    type Row = { id: string; name: string; archived_at?: string | null };
    const org = (o: Row, role: OrgRole): Org => ({ id: o.id, name: o.name, role, archived: Boolean(o.archived_at) });
    const leagues = [
      ...((ownLeagues.data ?? []) as Row[]).map((o) => org(o, 'owner')),
      ...((staffLeagues.data ?? []) as unknown as { role: OrgRole; league: Row | null }[]).flatMap((a) => (a.league ? [org(a.league, a.role)] : [])),
    ];
    const clubs = [
      ...((ownClubs.data ?? []) as Row[]).map((o) => org(o, 'owner')),
      ...((staffClubs.data ?? []) as unknown as { role: OrgRole; club: Row | null }[]).flatMap((a) => (a.club ? [org(a.club, a.role)] : [])),
    ];
    const mine = (player.data ?? []) as unknown as MyPlayer[];
    setRoles({ leagues, clubs, players: mine, player: mine[0] ?? null, children: kids });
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
      // 先刪掉推播代碼（需要登入中的權限），再登出
      await unregisterPushToken().catch(() => {});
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

// 我在某個聯盟／俱樂部的角色（沒有角色時為 null）
export function leagueRole(roles: Roles, leagueId: string | null | undefined): OrgRole | null {
  return roles.leagues.find((o) => o.id === leagueId)?.role ?? null;
}
export function clubRole(roles: Roles, clubId: string | null | undefined): OrgRole | null {
  return roles.clubs.find((o) => o.id === clubId)?.role ?? null;
}
