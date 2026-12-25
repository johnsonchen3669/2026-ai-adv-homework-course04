# E2E 測試參考資料

## 頁面與預期文字

| 頁面 | 網址 | 可辨識的元素與文字 |
|---|---|---|
| 登入／註冊 | `/login` | 上方兩個分頁按鈕「登入」「註冊」；註冊表單欄位 placeholder「請輸入姓名」「請輸入 Email」「至少 6 個字元」；送出按鈕也叫「註冊」，要點表單裡的那一個（`type=submit`）；成功提示「註冊成功」後導回首頁 |
| 首頁 | `/` | 商品卡片，每張有「加入購物車」按鈕；售完商品按鈕顯示「已售完」；成功提示「已加入購物車」 |
| 商品頁 | `/products/<id>` | 商品名稱 h1、數量步進器、按鈕「加入購物車」 |
| 頁首 | 所有前台頁 | 連結「商品列表」「購物車」（有商品時右上角有數字徽章）；登入後出現「我的訂單」、使用者姓名與「登出」按鈕 |
| 購物車 | `/cart` | h1「購物車」、按鈕「前往結帳」；空車時顯示「購物車是空的」 |
| 結帳 | `/checkout` | h1「結帳」；欄位 placeholder「請輸入收件人姓名」「請輸入 Email」「請輸入收件地址」；配送方式 radio「宅配」「超商取貨」，選項「偏遠地區」「當日急件」；按鈕「確認送出訂單」（`data-testid="submit-order"`）。建立成功會提示「訂單已建立，正在前往付款...」並直接導向 `/ecpay/payment/<id>`，再自動送到綠界 |
| 訂單詳情 | `/orders/<id>` | h1「訂單詳情」；狀態徽章「待付款」「已付款」「付款失敗」；待付款時有按鈕「查詢付款狀態」（查詢中顯示「查詢中...」）與連結「前往付款」 |

提示訊息（Notification）只出現約 3 秒，跨工具呼叫時 `browser_wait_for` 常常來不及等到。購物車改用 API 片段確認。

### 等付款結果

從綠界回來的網址是 `/orders/<id>?payment=pending`，頁面會顯示「付款處理中，請點擊「查詢付款狀態」確認結果。」。本機的綠界 `ReturnURL` 收不到 staging 的伺服器通知，狀態要靠向綠界查詢；訂單仍是待付款時，頁面載入後會**自動查詢一次**（按鈕顯示「查詢中...」並停用）：

1. 確認網址已是 `http://localhost:3001/orders/<id>`。
2. snapshot 看按鈕：還是「查詢中...」就用 `browser_wait_for` 的 `textGone: "查詢中..."` 等自動查詢結束。
3. 徽章變成「已付款」且出現「付款成功！感謝您的購買。」就完成；還是「待付款」時，用 `browser_wait_for` 的 `time: 3` 等一下，再按「查詢付款狀態」並等「查詢中...」消失，最多 60 秒。情境 2 刻意不付款，自動查詢結束後仍是「待付款」就是預期結果。
4. 狀態確定之後，才截圖、呼叫 API。

## 結帳欄位驗證錯誤訊息

| 欄位 | 輸入 | 預期錯誤訊息 |
|---|---|---|
| 收件人姓名 | 空白 | 請輸入收件人姓名 |
| Email | `e2e@invalid` | Email 格式不正確 |
| 收件地址 | 空白 | 請輸入收件地址 |

驗證失敗時不會送出 API。

## 收件資料

- 收件人姓名：`E2E 測試`
- Email：`e2e-<RUN>@example.com`
- 收件地址：`台北市大安區溫州街 18 巷 3 號`
- 配送方式：宅配

## API 檢查

在網站分頁用 `browser_evaluate` 執行，沿用頁面上的登入 token（`localStorage` 的 `flower_token`）。`GET /api/orders` 的回應格式可能因 Issue 而改變，片段同時相容陣列與 `{ orders: [...] }` 兩種格式。

片段只能在 `http://localhost:3001` 的頁面執行；停在綠界網域時讀不到 token，要先回到網站。

購物車項目數：

```js
() => fetch('/api/cart', { headers: { Authorization: 'Bearer ' + localStorage.getItem('flower_token') } })
  .then(r => r.json()).then(b => b.data.items.length)
```

訂單數：

```js
() => fetch('/api/orders', { headers: { Authorization: 'Bearer ' + localStorage.getItem('flower_token') } })
  .then(r => r.json()).then(b => (Array.isArray(b.data) ? b.data : b.data.orders).length)
```

最新一筆訂單：

```js
() => fetch('/api/orders', { headers: { Authorization: 'Bearer ' + localStorage.getItem('flower_token') } })
  .then(r => r.json()).then(b => {
    const orders = Array.isArray(b.data) ? b.data : b.data.orders;
    const o = [...orders].sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))[0];
    return { id: o.id, order_no: o.order_no, status: o.status, total: o.total_amount };
  })
```

單筆訂單狀態（把 `<id>` 換成訂單 id）：

```js
() => fetch('/api/orders/<id>', { headers: { Authorization: 'Bearer ' + localStorage.getItem('flower_token') } })
  .then(r => r.json()).then(b => ({ order_no: b.data.order_no, status: b.data.status, total: b.data.total_amount }))
```

## 綠界測試信用卡

來源：[綠界測試介接資訊](https://developers.ecpay.com.tw/2856/)。

- 卡號：`4311952222222222`
- 安全碼：任意三碼，例如 `222`
- 有效月年：必須是當月或之後，例如 `12` / `28`
- 3D 驗證簡訊碼：固定 `1234`，不需要手機
- 付款方式選「信用卡」。「綠界 Pay」錢包需要 App 完成，測試環境不會變成已付款；超商代碼只會取號，也不會變成已付款。

## 綠界付款頁（payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5）

頁面沒有「取消」或「返回商店」連結。本專案送出的 `ChoosePayment` 是 `ALL`，通常已預設選「信用卡」；沒有選到時才點「信用卡」讓表單出現。

| 欄位 | 怎麼找 | 填什麼 |
|---|---|---|
| 信用卡卡號 | 四個 textbox「0000」，第一格是 `#CCpart1` | 用 `browser_type` 加 `slowly: true` 在 `#CCpart1` 一次輸入 16 碼，會自動跳格。**不要用 `browser_fill_form` 分格填**，那樣不會觸發頁面的鍵盤事件，隱藏欄位 `CardNo` 會是空的，送出時顯示「請輸入信用卡卡號」。 |
| 卡片有效期限 | textbox「MM」「YY」 | `12`、`28` |
| 信用卡安全碼 | textbox「CVV」 | `222` |
| 持卡人姓名 | textbox「持卡人姓名 *」 | `TEST USER`。只接受英文字母和 `/ - ' ,`，有數字（例如 `E2E`）會顯示「請輸入2個以上的英文字母或符號」。 |
| 手機號碼（必填） | textbox「0987654321」 | `0912345678` |
| 電子信箱 | textbox「ecpay@ecpay.com.tw」 | 收件資料的 Email |

送出：

1. 點連結「立即付款」。
2. 通常會先跳出「您目前正在使用的是綠界科技的付款測試環境…」提示，按「關閉」後再點一次「立即付款」。
3. 跳出確認框「您確定使用信用卡，支付此筆訂單金額…」，按「確定」。

## 綠界 3D 驗證頁（cc-stage.ecpay.com.tw/form_ssl.php）

點連結時用 snapshot 的 ref，不要用 `link:has-text(...)` 當 target，會找不到元素。

1. 標題「交易驗證碼確認」。先點連結「取得OTP服務密碼(Get the password)」，頁面會顯示「(OTP密碼：1234)」並出現輸入框。
2. 在 textbox「請輸入網路刷卡OTP服務密碼…」輸入 `1234`，點連結「送出(Submit)」。
3. 來到交易結果頁，標題「付款成功」，點連結「返回商店」會回到 `/orders/<id>?payment=pending`。

## 綠界測試後台

- 網址：`https://vendor-stage.ecpay.com.tw/`
- 特店編號：`3002607`
- 帳號：`stagetest3`
- 密碼：`test1234`
- 統一編號：`00000000`
- 廠商訂單編號（MerchantTradeNo）＝網站訂單編號去掉 `-`，例如 `ORD-20261212-5C3D2` → `ORD202612125C3D2`

登入分兩步：

1. textbox「請輸入6-20位英/數混合帳號」填帳號，點連結「繼續」。
2. 同一頁會多出密碼、統一編號、驗證碼：textbox「請輸入您的登入密碼」填密碼，textbox「請輸入您的統一編號」填統一編號。驗證碼（textbox「請輸入驗證碼」，旁邊有驗證碼圖片和「刷新」）請使用者輸入並按「登入」，不要截圖或自己辨識。
3. 登入成功後網址變成 `/Frame/Index`，標題「綠界廠商專區」。

後台是 frameset：左邊選單在 `leftFrame` iframe，右邊內容在 `contentFrame` iframe。snapshot 的 ref 可以直接點，不用自己切 frame。

查詢：

1. 左邊選單點「一般訂單查詢」展開，再點「全方位金流訂單」。
2. 右邊表單的「廠商訂單編號」下拉維持預設，在 textbox「請輸入訂單編號(至少前四碼)」輸入 MerchantTradeNo，按「查詢」。訂單日期預設是今天，不用改。
3. 結果表在表單下方、畫面外，而且比視窗寬，付款狀態欄可能在右邊畫面外。用 `browser_evaluate` 對結果列「<付款時間> 已付款」那一格執行 `el => el.scrollIntoView({ block: 'center', inline: 'center' })` 再截圖，橫向、縱向都會捲到。`fullPage` 截圖拍不到 iframe 裡捲動的內容。
4. 結果列含廠商訂單編號、付款方式「信用卡」、「<付款時間> 已付款」、金額；表下方有「已付款筆數」「已付款金額」。
5. 底部有 Cookie 提示列，會遮住一部分畫面，可以忽略，不用點它。

以上帳密是綠界公開的測試資料，不是機密。
