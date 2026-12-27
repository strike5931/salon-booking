# 接上 Supabase

做完這六步，網站就從示範版變成正式版，預約會存進資料庫。沒做之前網站照常是示範版。

1. **開專案**：到 [supabase.com](https://supabase.com) 註冊並建立新專案，地區選 Northeast Asia (Tokyo) 或 Southeast Asia (Singapore)，方案選 Free。資料庫密碼自己收好，網站用不到。
2. **建表格**：打開 SQL Editor，把 [`supabase/migrations/20261227000000_init.sql`](../supabase/migrations/20261227000000_init.sql) 整份貼上，按 Run。只要執行一次。
3. **關閉註冊**：在 Authentication 的 Sign In / Providers，把「Allow new users to sign up」關掉。
4. **開後台帳號**：在 Authentication 的 Users 新增使用者，填 Email 和密碼，並勾選自動確認。再回到 SQL Editor 執行下面這行，換成剛剛的 Email。髮型師的帳號也這樣開，登入後可以在「營業設定」最下面自己改密碼。

   ```sql
   insert into public.owners select id from auth.users where email = '換成你的 Email';
   ```

   結果要顯示加了 1 筆。0 筆代表 Email 打錯了。
5. **填到 GitHub**：在這個 repo 的 Settings → Secrets and variables → Actions → Variables，新增兩個變數。值在 Supabase 專案的 Connect 視窗裡。

   | 名稱 | 值 |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL |
   | `VITE_SUPABASE_KEY` | Publishable key（`sb_publishable_` 開頭） |

   Publishable key 本來就會出現在網頁裡，可以公開。**Secret key 不要放進來**，它能繞過所有權限。
6. **重新部署**：在 Actions 選「部署到 GitHub Pages」，按 Run workflow。

部署完從預約頁最下面的「髮型師登入」進後台，先到「營業設定」確認營業時間，再把服務的名稱、時間、價格改對並打開。服務一開始全部是關的，打開之前客人約不了。

## 要知道的事

- 免費方案一週沒人用會暫停，要到 Supabase 後台按恢復。
- 免費方案沒有自動備份。
- 還沒有通知。客人約好、改期、取消，都要髮型師自己打開後台看。
- 客人的手機沒有驗證。同一個號碼最多 3 筆還沒到的預約，亂約的號碼可以在顧客資料裡暫停線上預約。
