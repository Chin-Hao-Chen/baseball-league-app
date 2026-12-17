# 棒球聯盟平台 App

Expo（React Native + TypeScript）+ Supabase。規格見專案文件「棒球聯盟平台：資料模型與權限規格」。

## 開始

```bash
npm install
cp .env.example .env   # 填入 Supabase URL 與 publishable key
npx expo start
```

## 在手機上試用

1. 手機安裝 Expo Go（App Store／Google Play）。
2. 電腦安裝 Node.js 22 以上，然後：
   ```bash
   git clone https://github.com/Chin-Hao-Chen/baseball-league-app
   cd baseball-league-app
   npm install
   cp .env.example .env   # 把 EXPO_PUBLIC_SUPABASE_KEY 換成 publishable key
   npx expo start
   ```
3. 用手機相機掃終端機上的 QR code，就會在 Expo Go 打開 App。

## 結構

- `src/app/(tabs)/` 四個分頁：探索、我的賽程（簽到）、管理、個人（認領、轉會）
- `src/app/league`、`competition`、`game` 球迷看的聯盟、聯賽（賽程、排名）、比賽頁
- `src/app/manage/` 聯盟管理（聯賽、邀請、審核報名、排賽程、比分）與俱樂部管理（回覆邀請、球隊名單、球員與認領碼、報名、轉會審核）
- `src/app/sign-in.tsx` Email 登入連結（之後可改回 6 位數驗證碼）
- `src/app/auth-callback.tsx` 點了登入連結後完成登入
- `src/lib/supabase.ts` Supabase client
- `src/lib/auth.tsx` 登入狀態與角色（我的聯盟／俱樂部／球員檔案）
- `supabase/migrations/` 資料表、RLS 權限與資料庫函式

## Supabase 設定

- 專案：`baseball-league`（區域 eu-central-2，Zurich）
- 登入目前用 Supabase 內建寄信的「登入連結」。Authentication > URL Configuration > Redirect URLs 需要加入 `baseballleagueapp://**`（正式 App）與 `exp://**`（Expo Go 開發用）。
- 免費方案用內建寄信不能改信件範本；之後要改成 6 位數驗證碼，需先接自己的寄信服務（SMTP），再在 Magic Link 範本加入 `{{ .Token }}`。
- 權限輔助函式放在 `private` schema，不對外開放；對外的 RPC 只有 `respond_invitation`、`claim_player`、`decide_transfer`，函式內自行檢查權限。
- 未成年球員（出生年在 18 年內，或有家長）的資料只有相關的人看得到：本人與家長、同俱樂部、同聯盟的工作人員與俱樂部、交手過的俱樂部。其他人（包括沒登入的球迷）在比賽畫面只看到背號，領先榜也不列出。
- 權限測試：`PGHOST=... PGUSER=postgres bash supabase/tests/permissions/run.sh`（本機 Postgres 16 以上）。

## 登入與連結球員

- 登入：輸入 Email，收信點連結（Supabase 內建寄信，免費方案每小時寄信數有限）。登入後會回到原本的頁面。
- 第一次登入會出現引導頁，選擇球員／球迷／管理者。
- 俱樂部新增球員時填上球員的 Email，球員用同一個 Email 登入後會看到「這是你嗎？」，按確認才會連結。沒有 Email 的球員仍可用認領碼。
