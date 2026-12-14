import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

// 畫面取得焦點時讀取資料，並提供 reload() 給寫入後重新整理
export function useLoad<T>(loader: () => PromiseLike<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => {
    try {
      setData(await loader());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, deps);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { data, error, reload };
}

// 把 Supabase 回傳的 { data, error } 轉成丟出錯誤的 Promise。
// 資料庫尚未產生型別，所以由呼叫端用 T 指定回傳的形狀。
export async function must<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(friendlyError(error.message));
  return data as T;
}

export function friendlyError(message: string): string {
  if (message.includes('row-level security')) return '你沒有權限做這個操作。';
  if (message.includes('duplicate key')) return '資料重複，可能已經存在。';
  if (message.includes('leagues_owner_id_key')) return '每個帳號只能建立一個聯盟。';
  if (message.includes('clubs_owner_id_key')) return '每個帳號只能建立一個俱樂部。';
  return message;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 解析「2027-04-12 14:00」為本地時間
export function parseDateTime(text: string): Date | null {
  const m = text.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export const gameStatusLabel: Record<string, string> = {
  scheduled: '已排定',
  live: '進行中',
  final: '完賽',
  postponed: '延賽',
  cancelled: '取消',
};

export const competitionStatusLabel: Record<string, string> = {
  draft: '草稿',
  registration: '報名中',
  active: '進行中',
  finished: '已結束',
};
