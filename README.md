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
- 登入用 Email＋6 位數驗證碼；信裡也附登入連結。Authentication > URL Configuration > Redirect URLs 需要加入 `baseballleagueapp://**`（正式 App）與 `exp://**`（Expo Go 開發用），連結才會打開 App。
- 驗證碼需要自己的寄信服務（Supabase 內建寄信不能改範本）。設定步驟：
  1. 在 [Resend](https://resend.com) 註冊，到 Domains 加入並驗證你的網域（未驗證網域只能寄給自己）。
  2. 在 Resend 建立 API Key。
  3. Supabase > Authentication > Emails > SMTP Settings 開啟 Custom SMTP：Host `smtp.resend.com`、Port `465`、Username `resend`、Password 填 API Key、寄件人用已驗證網域的地址。
  4. Supabase > Authentication > Emails > Templates：把 `supabase/templates/magic_link.html` 貼到「Magic Link」，`supabase/templates/confirmation.html` 貼到「Confirm signup」。主旨可用 `Your sign-in code: {{ .Token }}`。
  5. 確認 Authentication > Providers > Email 的 Email OTP Length 是 6。
- 還沒設定 SMTP 之前，信裡只有連結、沒有驗證碼；點連結一樣能登入。
- 權限輔助函式放在 `private` schema，不對外開放；對外的 RPC 只有 `respond_invitation`、`claim_player`、`decide_transfer`，函式內自行檢查權限。
- 未成年球員（出生年在 18 年內，或有家長）的資料只有相關的人看得到：本人與家長、同俱樂部、同聯盟的工作人員與俱樂部、交手過的俱樂部。其他人（包括沒登入的球迷）在比賽畫面只看到背號，領先榜也不列出。
- 權限測試：`PGHOST=... PGUSER=postgres bash supabase/tests/permissions/run.sh`（本機 Postgres 16 以上）。

## 登入與連結球員

- 登入：輸入 Email，收 6 位數驗證碼並輸入（或點信裡的連結）。第一次使用會自動建立帳號。登入後會回到原本的頁面。
- 在個人頁設定過密碼的人，也可以在登入畫面選「用密碼登入」。登入畫面不提供用密碼建立帳號。
- 第一次登入會出現引導頁，選擇從球員／家長／球迷／管理者哪裡開始。這個選擇不會存下來，只決定下一步；權限來自實際資料（被俱樂部加為球員、自己建立的聯盟或俱樂部）。之後可從個人頁再打開。
- 俱樂部新增球員時填上球員的 Email，球員用同一個 Email 登入後會看到「這是你嗎？」，按確認才會連結。沒有 Email 的球員仍可用認領碼。
