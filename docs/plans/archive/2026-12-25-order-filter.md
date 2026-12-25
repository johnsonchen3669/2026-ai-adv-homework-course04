# 2026-12-25 我的訂單篩選與分頁

來源：GitHub Issue #3（規格與驗收條件以 Issue 為準）

## User Story

身為會員，我想依狀態篩選並分頁查詢自己的訂單，以便快速找到需要的訂單。

## Spec

- 路由驗證 `status`、`page`、`limit`，`orderService.listOrdersForUser()` 負責查詢與計數。
- `created_at` 只精確到秒，以 `rowid` 作為次要排序，避免分頁重複或漏掉訂單。
- 訂單列表頁沒有分頁 UI（選做），改為讀取所有分頁，維持顯示全部訂單。

## Tasks

- [x] API 測試與實作
- [x] 訂單列表頁配合新格式與測試
- [x] 更新 docs 與 `openapi.json`
