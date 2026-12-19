# 讓使用者感覺不到「角色」 實作計畫

1. strings.ts（en/fr/de/ja）：移除 welcome.player/parent/fan/admin 及 Hint、welcome.skip、profile.setup/setupHint；改寫 welcome.subtitle、profile.signedOut；新增 manage.createOrg、manage.kindLeague、manage.kindClub。
2. _layout.tsx：沒有邀請就直接完成引導，有邀請才開歡迎頁。
3. welcome.tsx：只顯示邀請確認與「繼續」。
4. manage-section.tsx＋profile.tsx：管理區只給有組織的人；建立入口收成一個 CreateOrg。
5. (tabs)/index.tsx：「我的下一場」移到最上面。
6. 驗證：npx tsc --noEmit、npx expo lint、網頁版 Playwright 截圖（球迷個人頁、歡迎頁、首頁）。
7. Commit、push、開 PR。
