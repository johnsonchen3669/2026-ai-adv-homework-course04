# AI Review：訂單、付款、運費、購物車

- 日期：2026-12-25
- 審查對象：`main` 本機 commit `0522149` 的既有程式碼
- 執行者：`security-reviewer`、`code-reviewer`（唯讀審查）、`test-runner`（執行測試），由主 Agent 核對、去重
- 審查階段只整理問題，沒有修改程式碼；後續修正見下方「修正狀態」
- 各題的行號與測試結果為修正前的狀態

## 摘要

- 高 3 題、中 8 題、低 10 題，另有 6 題測試缺口、2 項待確認。
- 建議先修 H1、H2、H3、M1，並補上對應測試 T1～T4。四題都違反 `docs/FEATURES.md`，也都已實際重現，修改範圍小。
- 測試全過，但抓不到上述四題：H1 的測試被 skip，其他三題沒有對應案例。

## 修正狀態

- **已修正**：H1、H2、H3、M1，並補上 T1～T5。四題的迴歸案例在修正前失敗、修正後通過；庫存上限、交易編號不符與 T5 的案例則是補強原本就正確的行為。
- **未處理**：M2～M8、L1～L10、T6 與「待確認」項目，留待後續決定。
- 修正後結果：`test:unit` 66 通過、0 失敗、0 略過；`test:integration` 10 通過、0 失敗。

## 測試結果（修正前）

| 指令 | Exit code | 測試檔 | 通過 | 失敗 | 略過 |
|---|---|---|---|---|---|
| `npm run test:unit` | 0 | 7 | 54 | 0 | 1 |
| `npm run test:integration` | 0 | 1 | 10 | 0 | 0 |

- 略過的是 `tests/shipping.test.js:29`「商品小計 1,500 元時免基本運費」（見 T1）。
- 兩個指令都有 Vite CJS Node API 的棄用警告，不影響結果。
- 未執行 acceptance 與 E2E。

## 確認程度

- **已重現**：主 Agent 以記憶體 DB 執行 API 或函式，得到所列結果。
- **讀碼確認**：由程式碼可直接推得，未實際執行。
- **待驗證**：有部分推測。

## 高

### H1 剛好 1,500 元仍收基本運費

- 位置：`src/utils/shipping.js:40`（`qualifiesForFreeShipping`）
- 問題：門檻用 `>`，規格是「滿 1,500 元」免基本運費（`docs/FEATURES.md:232`）。結帳頁 `public/js/pages/checkout.js:28` 用 `>=`，前後端不一致。
- 觸發情境：750 元商品 × 2、宅配。結帳頁顯示總額 1,500，實際訂單運費 120、總額 1,620，綠界也按 1,620 收款。超商取貨則多收 60。
- 建議：改為 `>=`，並取消 T1 的 skip。
- 確認程度：已重現（訂單金額）；結帳頁顯示為讀碼確認

### H2 會員可讀取他人訂單

- 位置：`src/routes/orderRoutes.js:351`（`GET /api/orders/:id`）
- 問題：用 `findOrderById` 查詢，沒有限定 `user_id`。規格要求他人訂單回 404（`docs/FEATURES.md:291`）。
- 觸發情境：會員 B 用自己的 token 請求會員 A 的訂單 id，得到 200，內容含 A 的姓名、Email、地址、品項與金額。id 是 UUID，攻擊者須先取得 id。
- 建議：改用 `findOrderForUser(req.params.id, req.user.userId)`。
- 確認程度：已重現

### H3 更新購物車數量時沒有驗證正整數

- 位置：`src/routes/cartRoutes.js:296-315`（`PATCH /api/cart/:itemId`）
- 問題：只排除 `NaN`。規格要求非正整數回 400 `VALIDATION_ERROR`（`docs/FEATURES.md:191`、`:202`）；`POST /api/cart` 已使用 `parsePositiveInteger`。
- 觸發情境：
  - `0`、`-1`、`null`、`""` → 500 `INTERNAL_ERROR`，應為 400。
  - `1.5` → 200 並存入 1.5。以 750 元商品結帳，小計變 1,125，庫存扣 1.5。
  - `true`、`[2]` → 200，被當成 1、2。
- 建議：改用 `parsePositiveInteger(quantity)`，為 `null` 時回 400；同步更新 PATCH 的 OpenAPI 400 說明。修正後檢查開發 DB 是否已有小數數量。
- 確認程度：已重現

## 中

### M1 付款查詢回應缺少簽章時跳過驗章

- 位置：`src/services/paymentService.js:15`（`isTradePaid`）
- 問題：條件是 `tradeInfo.CheckMacValue && !verify(...)`，缺少 `CheckMacValue` 就不驗證。規格要求先驗章，不符則回 500 並維持 pending（`docs/FEATURES.md:380`）。
- 觸發情境：查詢回應為 `TradeStatus=1`，編號與金額正確但沒有 `CheckMacValue`，被判定為已付款。會員無法直接注入，需綠界回應異常或伺服器對外連線遭竄改，所以列為中。
- 建議：移除 `tradeInfo.CheckMacValue &&`。
- 確認程度：已重現（直接呼叫 `isTradePaid`，回傳 `true`）

### M2 付款提示只看網址參數

- 位置：`public/js/pages/order-detail.js:9`、`:53`；`views/pages/order-detail.ejs:10-16`
- 觸發情境：
  - pending 訂單開啟 `/orders/<id>?payment=success`，顯示「付款成功！」，狀態卻是「待付款」。
  - 已付款訂單重新整理 `?payment=pending`，仍顯示「付款處理中」。
- 建議：依 `order.status` 決定提示，網址參數只用來觸發查詢。
- 確認程度：讀碼確認

### M3 庫存下降後，購物車按鈕無法調回有效數量

- 位置：`views/pages/cart.ejs:44-59`；`public/js/pages/cart.js:28-39`
- 觸發情境：購物車 5 件、庫存降為 1。按「-」送出 4，仍超過庫存而回 400；「+」則已停用，只能刪除後重加。
- 建議：「-」改送 `Math.min(quantity - 1, stock)`，庫存為 0 時提示移除，並顯示後端錯誤訊息。
- 確認程度：讀碼確認

### M4 Token 過期時結帳頁可能導到購物車

- 位置：`public/js/api.js:13-18`；`public/js/pages/checkout.js:65-76`
- 觸發情境：token 過期後開啟 `/checkout`。`apiFetch` 設定導向 `/login` 後回傳 `undefined`，結帳頁讀 `res.data` 拋錯，`catch` 再導向 `/cart`。
- 建議：401 時拋出帶 status 的錯誤，呼叫端遇 401 不再導頁。
- 確認程度：程式路徑為讀碼確認；瀏覽器最終落點待驗證

### M5 未付款訂單會一直占用庫存

- 位置：`src/services/orderService.js:83-109`（`createOrderFromCart`）
- 觸發情境：會員買下某商品全部庫存但不付款，庫存歸零，其他人無法購買。全專案沒有取消或逾時回補機制。
- 建議：屬功能缺口，不違反現行規格。取消訂單功能（Issue B）可處理一部分，逾時釋放需另行決定。
- 確認程度：讀碼確認

### M6 預設管理員帳密可直接用於部署

- 位置：`src/database.js:116-117`（`seedAdminUser`）
- 觸發情境：部署時未設定 `ADMIN_PASSWORD`，系統以公開的預設帳密建立管理員，任何人可登入後台讀取全部訂單個資。
- 建議：production 缺少 `ADMIN_PASSWORD` 或等於預設值時拒絕啟動；`JWT_SECRET` 等於範本值時也應拒絕。
- 確認程度：讀碼確認；實際影響取決於部署設定

### M7 登入與付款查詢沒有頻率限制

- 位置：`app.js`（全域）；`src/routes/authRoutes.js`（登入）；`src/utils/ecpay.js:160`（`queryTradeInfo`）
- 觸發情境：可無限次嘗試登入密碼；會員反覆呼叫 `check-payment`，每次都會請求綠界，且 `fetch` 沒有逾時。
- 建議：兩條路由加 rate limit，`fetch` 加 `AbortSignal.timeout`。
- 確認程度：讀碼確認。原審查列為低，因登入可被暴力嘗試，且與 M6 疊加，調整為中

### M8 Vue 從 CDN 載入，未鎖定版本

- 位置：`views/layouts/front.ejs:12`；`views/layouts/admin.ejs:15`；`public/js/auth.js:24`
- 觸發情境：unpkg 或套件遭竄改時，惡意腳本可讀取 localStorage 內會員與管理員的 JWT。
- 建議：自行託管，或鎖定完整版本並加 `integrity`。
- 確認程度：寫法由審查 Agent 讀碼確認；利用需供應鏈事件。原審查列為低，因涉及結帳頁與後台 token，調整為中

## 低

| # | 位置 | 問題與觸發情境 | 建議 | 確認程度 |
|---|---|---|---|---|
| L1 | `src/routes/authRoutes.js:32-34`（`mergeGuestCart`） | 會員車 5 件、庫存降為 2、訪客車 1 件，登入後仍為 5。規格以目前庫存為上限（`docs/FEATURES.md:66`） | 直接更新為計算後的數量，為 0 時刪除 | 讀碼確認 |
| L2 | `src/services/orderService.js:9`（`generateOrderNo`） | 每日編號約 105 萬種，撞號時沒有重試。單日約 1,200 筆時，至少撞一次的機率約 50%，該次結帳回 500（會回滾） | 撞號重試或加長亂數；綠界編號上限 20 字元，目前 16 | 讀碼確認 |
| L3 | `src/routes/productRoutes.js:73-78`；`src/routes/adminOrderRoutes.js:91-109`；`src/routes/adminProductRoutes.js:87-92` | `page` 沒有上限。`GET /api/products?page=99999999999999999999` 回 500 | 非安全整數回 400，或限制上限 | 商品列表已重現；後台兩支待驗證 |
| L4 | `src/routes/orderRoutes.js:119`、`:149`；`src/utils/shipping.js:60` | 地址在偏遠地區但送 `isRemoteArea: false`，少收 200 元 | 由伺服器依地址判定，或出貨前人工核對；需產品決定 | 讀碼確認 |
| L5 | `src/middleware/authMiddleware.js:18-31` | 在 DB 將管理員降級後，舊 token 最長 7 天內仍有管理權限 | 改用 DB 的 `role` | 讀碼確認 |
| L6 | `src/routes/pageRoutes.js:9`、`:17` | 頁面渲染失敗時，`err.message` 直接回給瀏覽器，可能含路徑與模板片段 | 改用 `next(err)` | 讀碼確認；未找到外部觸發方式 |
| L7 | `src/routes/pageRoutes.js:61-72`（`GET /ecpay/payment/:orderId`） | 未登入者持有 pending 訂單 id，可看到品項、金額與交易編號。文件已列為已知設計 | 可維持現況 | 讀碼確認 |
| L8 | `tests/setup/testEnvironment.js`；`tests/setup.js:10` | 測試寫死管理員帳密，但沒固定對應環境變數。開發者在 `.env` 改帳密後，後台測試會登入失敗 | 在 `testEnvironment.js` 固定兩個變數 | 讀碼確認 |
| L9 | `tests/setup/integrationGlobalSetup.mjs:10-31` | 只比對 `database.sqlite`，寫入仍在 `-wal` 時可能漏報 | 一併檢查 `-wal`；目前沒有發現實際寫入 | 待驗證 |
| L10 | `tests/e2e/ecpay-atm-payment.spec.js:169-170` | 運費只斷言 `>= 0`、總額只檢查相加，H1 這類錯誤仍會通過 | 依小計算出預期運費再比對 | 讀碼確認 |

## 測試缺口

| # | 位置 | 問題與觸發情境 | 建議 |
|---|---|---|---|
| T1 | `tests/shipping.test.js:29` | 1,500 元邊界測試被 `it.skip`，H1 存在時 CI 仍會通過 | 移除 skip，補超商取貨 1,500 元 |
| T2 | `tests/orders.test.js:110-140` | 只測本人訂單與不存在的 id，抓不到 H2 | 補「B 讀 A 的訂單 → 404」，`pay`、`check-payment` 也各補一條 |
| T3 | `tests/cart.test.js:46-56`、`:100-111` | PATCH 只測數量 3，無效數量只測 POST，抓不到 H3 | PATCH 補 `0`、`-1`、`1.5`、`null`、`"abc"`、庫存與庫存 + 1，並斷言 DB 數量不變 |
| T4 | `tests/integration/order-checkout.integration.test.js:426-436` | 只測簽章錯誤與金額不符，抓不到 M1 | 補「缺少 `CheckMacValue`」與「`MerchantTradeNo` 不符」 |
| T5 | `tests/adminOrders.test.js:50-60` | 只在迴圈內斷言。API 回空陣列，或移除後端的 status 條件而資料只有 pending 時，都會通過 | 同時建立 paid 與 pending 訂單，斷言筆數、id 與 `pagination.total` |
| T6 | `tests/orders.test.js:80`、`:139`；`tests/cart.test.js:27`、`:41`；`tests/e2e/ecpay-atm-payment.spec.js:85-87` | 斷言過弱：只檢查欄位存在，購物車 `total` 算錯也會通過；E2E 的「付款成功！」只由網址參數決定（見 M2） | 斷言實際錯誤碼與數值；移除或改寫 E2E 該斷言 |

## 待確認

- **綠界回應解析**：`src/utils/ecpay.js:171` 用 `URLSearchParams` 解析，會把 `+` 轉成空白並解碼 `%xx`。若綠界回傳未編碼的品名，品名含 `+` 的已付款訂單可能驗章失敗。需在 staging 驗證。
- **商品文案**：`src/database.js:185` 的訂閱商品寫「享免運優惠」，但運費規則沒有此例外，單買仍收基本運費。需決定改文案或加規則。

## 已檢查、未發現問題

- 商品單價、小計與總額由伺服器計算，不採用前端金額；免運時附加費仍照收。
- 建單、品項快照、扣庫存、清空購物車在同一個 transaction，回滾有測試。
- 訂單付款狀態更新都以 `status = 'pending'` 為條件，不會倒退；模擬付款僅限 `NODE_ENV=test`。
- 購物車讀、改、刪與訂單列表、`pay`、`check-payment` 都有擁有者條件；後台 API 需管理員。
- SQL 值皆參數化；未發現 XSS 或開放重導。
- Vitest 使用 `:memory:`，未發現會寫入 `database.sqlite` 的測試。

## 未涵蓋

- 沒有執行瀏覽器、acceptance、E2E，也沒有連綠界 staging。
- 沒有讀取 `.env` 與 `database.sqlite`，無法判斷既有資料是否已受 H1、H3 影響。
- 沒有做相依套件漏洞掃描，也沒有逐欄比對 `openapi.json`。
- 優惠碼、取消訂單、訂單篩選分頁尚未實作，屬後續 Issue，不列為缺陷。
