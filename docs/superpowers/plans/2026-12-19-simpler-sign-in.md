# 簡化登入流程 實作計畫

1. strings.ts（en/fr/de/ja）：改寫 signIn.*，新增 code 相關字串、errors.badCode，改寫 errors.notConfirmed，profile.signInOrUp 改為「登入」，welcome.subtitle 改寫。
2. sign-in.tsx：第 1 步寄驗證碼（signInWithOtp，保留 emailRedirectTo 讓連結也能用）；第 2 步 verifyOtp({ email, token, type: 'email' })，滿 6 碼自動送出；密碼模式只留登入；錯誤對應修正。
3. supabase/templates/magic_link.html＋README 設定步驟。
4. 驗證：npx tsc --noEmit、npx expo lint、網頁版 Playwright 截圖三個狀態。
5. Commit、push、開 PR。
