# 棒球聯盟平台 App

Expo（React Native + TypeScript）+ Supabase。規格見專案文件「棒球聯盟平台：資料模型與權限規格」。

## 開始

```bash
npm install
cp .env.example .env   # 填入 Supabase URL 與 publishable key
npx expo start
```

## 結構

- `src/app/(tabs)/` 四個分頁：探索、我的賽程、管理、個人
- `src/app/sign-in.tsx` Email 驗證碼登入
- `src/lib/supabase.ts` Supabase client
- `src/lib/auth.tsx` 登入狀態與角色（我的聯盟／俱樂部／球員檔案）
- `supabase/migrations/` 資料表、RLS 權限與資料庫函式

## Supabase 設定

- 專案：`baseball-league`（區域 eu-central-2，Zurich）
- 登入用 Email 驗證碼：在 Supabase Dashboard > Authentication > Email Templates 的「Magic Link」範本中加入 `{{ .Token }}`，使用者才會收到 6 位數驗證碼。
- 權限輔助函式放在 `private` schema，不對外開放；對外的 RPC 只有 `respond_invitation`、`claim_player`、`decide_transfer`，函式內自行檢查權限。
