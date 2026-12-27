# 剪髮預約系統

給個人髮型師用的預約系統，取代用 Instagram 私訊約時間。沒接資料庫時是示範版，資料是編的，只存在打開頁面的那台裝置上。接上 Supabase 就是正式版，步驟在 [docs/setup.md](docs/setup.md)。

## 有什麼

- **客人預約**（`#book`）：一步一步選服務、時間、填聯絡資料，最上面是一張月曆封面，出國的日子用國旗標、休息的日子用黑點標，可以直接點日期開始約。約滿的日期可以候補。用手機號碼加預約代碼可以查詢、改期或取消。
- **髮型師後台**（`#admin`）：行程有時間軸和清單兩種看法，可以手動新增預約、保留時段、安排候補。顧客資料用手機號碼對應，有來店次數、未到次數、備註、標籤，也能暫停某個號碼線上預約。
- **休假和月曆背景**：後台的營業設定可以一次排一段休假並選國旗，月曆背景有四張內建布紋，也可以換成自己的圖。圖片會縮小後存在裝置裡，並依亮度加深，讓字看得清楚。月曆可以存成 1080 × 1920 的圖，直接發 Instagram 限動。
- **日夜配色**：預設跟著裝置，右上角可以切換。色票在 `src/lib/palette.ts`，測試會檢查文字對比。

## 還沒有

- 通知和提醒：預計走 LINE 官方帳號。Instagram 的訊息 API 只能在客人私訊後 24 小時內回覆，不適合發提醒。

## 開發

```bash
npm install
npm run dev
npm test
npm run build   # 產出單一檔案 dist/index.html
```

技術：Vue 3、TypeScript、Tailwind CSS 4、Vite、Vitest。

- `src/lib/slots.ts`：空檔計算，純函式，規則和資料庫的 `private.open_for_web` 一樣，要一起改，測試會比對兩邊的結果。
- `src/lib/store.ts`：資料層，示範版讀寫瀏覽器，正式版讀寫資料庫。
- `src/lib/api.ts`：連 Supabase。
- `supabase/migrations/`：表格、權限和所有規則。表格全部鎖住，網頁只能呼叫函式；重複預約由資料庫的限制擋下來。
- `tests/db.test.ts`、`tests/live.test.ts`：在測試裡開一個真的 Postgres（PGlite），跑建表檔和整個預約流程。
- `src/lib/customers.ts`：從預約紀錄整理出每位客人。
- `src/lib/seed.ts`：示範資料，人名、電話和價格都是編的。

## 部署

推到 `main` 會自動測試和打包。repo 是公開的，而且 Settings → Pages 的 Source 選了 GitHub Actions，才會部署到 https://strike5931.github.io/salon-booking/。
