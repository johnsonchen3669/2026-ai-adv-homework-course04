---
name: e2e-payment-test
description: 以 Playwright MCP 端到端測試綠界金流：結帳欄位驗證、付款未完成、信用卡付款成功、綠界後台對帳。要在真實瀏覽器驗證結帳與付款流程時使用。
---

# 綠界金流 E2E 測試

移植自第二場作業（`2026-ai-adv-homework-course02` 的 `e2e-payment-test`）：步驟骨架、規則、報告格式與綠界操作沿用原版，網站畫面文字改為第四場專案的版本。用 Playwright MCP 操作一個看得見的 Chrome 視窗，依序跑完四個情境，每個情境同時驗證**畫面**與**資料**（API）。頁面上要找的文字、綠界測試資料、API 檢查片段都在 [reference.md](reference.md)，每個情境開始前先讀對應段落。

工具一律用 `playwright` MCP：`browser_navigate`、`browser_snapshot`（找元素用它，不用截圖）、`browser_click`、`browser_type`、`browser_fill_form`、`browser_select_option`、`browser_wait_for`、`browser_evaluate`、`browser_take_screenshot`、`browser_tabs`、`browser_resize`。

這個版本的 Playwright MCP 會把 snapshot 存成 `.playwright-mcp/page-*.yml`，回應裡只給檔案路徑。要用 `grep` 或讀檔找元素和 ref，頁面很長時只讀需要的段落。

## 規則

- **一步一驗**：每個動作之後用 `browser_snapshot` 或 `browser_wait_for` 確認預期文字出現，才做下一步。
- **重試一次**：某步失敗（找不到元素、逾時、頁面沒回應）時重新 snapshot 再試一次；仍失敗就截圖、在報告記下原因，把該情境標為 ❌ 並進入下一個情境。下一個情境需要的前置狀態（例如停在結帳頁、購物車有商品）若因此不成立，先自行補做再開始。
- **準備失敗就中止**：第 0 步任何一項失敗（伺服器起不來、註冊失敗），停止測試並回報，不跑後續情境。
- **一定要收尾**：不論全部跑完或中途中止，結束前都要做第 6 步，把 Skill 自己啟動的伺服器停掉。
- **截圖存證**：每個情境的關鍵畫面用 `browser_take_screenshot`，檔名給完整路徑 `docs/e2e/reports/<RUN>/<情境>-<步驟>.png`。
- **人手步驟**：綠界後台的圖形驗證碼要由使用者輸入。在對話中告訴使用者要做什麼，等使用者回覆後再 snapshot 確認，不要截圖辨識或猜。

## 步驟

### 0. 準備

1. 在專案根目錄執行 `curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/`。
   - 回應 `200`：沿用已啟動的伺服器，記下 `STARTED_BY_SKILL=no`。
   - 不是 `200`：先執行 `npm run css:build`，再在背景執行 `npm run dev:server`，並立刻用 `echo $!` 記下背景程序的 `BG_PID`（這是 npm 的 PID，伺服器 node 是它的子程序）。之後每 2 秒檢查一次直到回應 `200`。
     - 成功：用 `lsof -nP -t -iTCP:3001 -sTCP:LISTEN` 取得監聽 3001 的程序 PID，記下 `STARTED_BY_SKILL=yes` 與 `SERVER_PID=<PID>`。
     - 30 秒內沒有 `200`，或程序提早結束（例如 `.env` 缺 `JWT_SECRET`）：讀程序輸出，再執行 `pkill -P <BG_PID>; kill <BG_PID>` 停掉 npm 與它啟動的 node（程序已結束時忽略錯誤），然後回報並中止。
2. 執行 `date +%Y%m%d-%H%M%S` 取得本次編號 `RUN`（本地時間，精確到秒，避免同一分鐘重跑時測試帳號重複註冊而失敗），建立 `docs/e2e/reports/<RUN>/`。
3. 測試帳號：Email `e2e-<RUN>@example.com`、姓名 `E2E 測試`、密碼 `e2e-pass-1234`。
4. `browser_navigate` 到 `http://localhost:3001/login`，再用 `browser_resize` 把視窗設成 1280×1000。
5. 依 reference.md「登入／註冊」切到「註冊」分頁，填姓名、Email、密碼後按表單內的「註冊」按鈕。

完成條件：瀏覽器回到首頁，頁首出現「E2E 測試」與「登出」。

### 1. 欄位驗證錯誤

1. 在首頁點任一有庫存商品卡片的「加入購物車」。提示訊息很快就會消失，不要等它，改用 reference.md「API 檢查」的購物車片段確認購物車有 1 項。
2. `browser_navigate` 到 `/cart`，按「前往結帳」，確認來到 `/checkout`。
3. 用 `browser_fill_form` 填欄位：「收件人姓名」填空字串、「Email」填 `e2e@invalid`、「收件地址」填空字串，按「確認送出訂單」。
4. 截圖 `1-validation.png`。
5. 用 reference.md「API 檢查」的訂單數片段取得訂單數。

完成條件：三個欄位下方都出現 reference.md 列出的錯誤訊息、網址仍是 `/checkout`、API 訂單數為 `0`。

### 2. 付款未完成

1. 在同一個結帳頁填入有效收件資訊（reference.md「收件資料」），配送方式選「宅配」，按「確認送出訂單」。
2. 頁面會直接導向綠界付款頁。等網址含 `payment-stage.ecpay.com.tw`，截圖 `2-ecpay.png`。
3. 不付款，回到網站：綠界付款頁沒有取消或返回連結，先 `browser_navigate` 到 `http://localhost:3001/`，用訂單數片段確認有 1 筆，並用 reference.md「API 檢查」的最新訂單片段記下訂單 id 與訂單編號。再 `browser_navigate` 到 `http://localhost:3001/orders/<id>?payment=pending`，模擬使用者關掉付款頁後回來。
4. 依 reference.md「等付款結果」等頁面自動查詢結束，截圖 `2-not-paid.png`，再用 API 片段讀這筆訂單狀態。

完成條件：狀態徽章「待付款」、有「前往付款」連結與「查詢付款狀態」按鈕，API 狀態為 `pending`。

### 3. 信用卡付款成功

1. 回首頁，點另一個有庫存商品的「加入購物車」，用購物車片段確認有 1 項，到 `/cart` 按「前往結帳」。
2. 填入有效收件資訊、選「宅配」，按「確認送出訂單」，等導向綠界付款頁。留在付款頁，從畫面記下訂單編號（MerchantTradeNo）與應付金額；訂單 id 等回到網站後再取。
3. 依 reference.md「綠界付款頁」選信用卡、填信用卡與持卡人欄位（卡號一定要逐字輸入），點「立即付款」並在確認框按「確定」。
4. 依 reference.md「綠界 3D 驗證頁」先取得 OTP，再輸入 `1234` 送出。
5. 交易結果頁出現「付款成功」後，點「返回商店」回到網站；找不到連結就先 `browser_navigate` 到 `http://localhost:3001/`，用最新訂單片段取得訂單 id，再到 `http://localhost:3001/orders/<id>?payment=pending`。
6. 依 reference.md「等付款結果」確認訂單變成已付款，截圖 `3-paid.png`，再用 API 片段讀訂單狀態。

完成條件：狀態徽章「已付款」、出現「付款成功！感謝您的購買。」，API 狀態為 `paid`，訂單編號（去掉 `-`）與金額和第 2 步記下的相同。

### 4. 綠界後台確認訂單

只在情境 3 通過時執行。

1. `browser_tabs` 開新分頁，前往 reference.md「綠界測試後台」的網址，依其中「登入分兩步」填帳號、密碼、統一編號。登入頁一定有圖形驗證碼：停下來請使用者在瀏覽器輸入驗證碼並按「登入」，等使用者回覆後 snapshot 確認標題變成「綠界廠商專區」。
2. 依序進入「一般訂單查詢」→「全方位金流訂單」，在「廠商訂單編號」輸入情境 3 的 MerchantTradeNo（訂單編號去掉 `-`），按「查詢」。
3. 把結果列的「已付款」儲存格捲到畫面中間（見 reference.md），截圖 `4-ecpay-backend.png`。

完成條件：查詢結果有這筆訂單，金額與網站相同，付款狀態為已付款。

### 5. 報告

依下列格式寫入 `docs/e2e/reports/<RUN>/report.md`，並在回覆中貼出同一張結果表。

```markdown
# 綠界金流 E2E 測試報告 <RUN>

- 測試帳號：e2e-<RUN>@example.com
- 工具：Playwright MCP（Chrome）
- 伺服器：由 Skill 啟動，測試後已停止／沿用已啟動的伺服器

| # | 情境 | 結果 | 畫面驗證 | 資料驗證 | 截圖 |
|---|---|---|---|---|---|
| 1 | 欄位驗證錯誤 | ✅/❌ | … | 訂單數 0 | 1-validation.png |
| 2 | 付款未完成 | ✅/❌ | … | pending | 2-ecpay.png、2-not-paid.png |
| 3 | 信用卡付款成功 | ✅/❌ | … | paid | 3-paid.png |
| 4 | 綠界後台查到訂單 | ✅/❌/略過 | … | — | 4-ecpay-backend.png |

## 備註
（返回網站走的路徑、重試紀錄、失敗原因、略過原因）
```

完成條件：報告檔存在、四列都有結果、每個 ❌ 都寫明失敗在哪一步與原因。

### 6. 收尾

1. `STARTED_BY_SKILL=yes`：執行 `kill <SERVER_PID>`，再用第 0 步的 `curl` 確認不再回應 `200`。
2. `STARTED_BY_SKILL=no`：保留伺服器，它是使用者自己啟動的。
3. 在回覆中說明伺服器的處理方式。

完成條件：Skill 啟動的伺服器已停止，使用者原本啟動的伺服器仍在執行。
