# 剪髮預約系統（雛形）

給個人髮型師用的預約系統，取代用 Instagram 私訊約時間。目前是可以操作的雛形，資料是示範用的，只存在打開頁面的那台裝置上。

## 有什麼

- **客人預約**（`#book`）：選服務、日期、空檔，留姓名和手機。用手機號碼加預約代碼可以查詢、改期或取消。
- **髮型師後台**（`#admin`）：每日行程、手動新增預約、保留時段、完成或未到、改期和取消，還有營業時間、休假、服務項目和預約規則。

## 還沒有

- 資料庫和登入：後台目前誰都能打開，客人和髮型師也看不到彼此裝置上的資料，不能拿來收真的預約。
- 通知和提醒：預計走 LINE 官方帳號。Instagram 的訊息 API 只能在客人私訊後 24 小時內回覆，不適合發提醒。

## 開發

```bash
npm install
npm run dev
npm test
npm run build   # 產出單一檔案 dist/index.html
```

技術：Vue 3、TypeScript、Tailwind CSS 4、Vite、Vitest。

- `src/lib/slots.ts`：空檔計算，純函式，之後後端也能共用。
- `src/lib/store.ts`：資料層。接 Supabase 時換掉這個檔案。重複預約要由資料庫的限制再擋一次，前端檢查擋不住兩個人同時送出。
- `src/lib/seed.ts`：示範資料，人名、電話和價格都是編的。

## 部署

推到 `main` 會自動測試和打包。repo 是公開的，而且 Settings → Pages 的 Source 選了 GitHub Actions，才會部署到 https://strike5931.github.io/salon-booking/。
