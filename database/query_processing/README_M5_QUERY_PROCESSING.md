# M5 — Promotion, Analytics & Query Processing (F06, F07, F13)

Tài liệu tóm tắt phần triển khai của thành viên **M5 (Query Processing)** trong dự án BKPEE.

## 1. Tính năng ứng dụng đã triển khai

| ID | Chức năng | Tiêu chí DBMS | Backend API | Frontend Route |
|---|---|---|---|---|
| **F06** | Tạo & quản lý khuyến mãi (Coupon % / Voucher VNĐ) | `Insert`, `Update`, `Delete` | `GET/POST/PUT/DELETE /api/seller/promotions` | `/seller/promotions` |
| **F06** | Tìm sản phẩm đủ điều kiện khuyến mãi | **`(g) Subquery (EXISTS)`** | `GET /api/seller/promotions/{id}/eligible-products`<br>`GET /api/buyer/promotions/eligible-products` | Modal xem SP đủ ĐK & `/promotions` |
| **F06** | Áp dụng & tính thử Voucher cho giỏ hàng | **`(g) Subquery (IN)`** | `GET /api/buyer/promotions/available`<br>`POST /api/buyer/promotions/preview` | `/promotions` & `<VoucherPicker />` |
| **F07** | Thống kê doanh thu theo tháng cho Seller | **`(h) Aggregate functions`** (`SUM`, `COUNT(DISTINCT)`, `GROUP BY`) | `GET /api/seller/analytics/revenue?year=&statusScope=` | `/seller/dashboard` |
| **F13** | Thống kê chi tiêu cá nhân cho Buyer | **`(h) Aggregate functions`** (`JOIN` 6 bảng + `GROUP BY`) | `GET /api/buyer/analytics/spending?fromDate=&toDate=&statusScope=` | `/spending` |

## 2. Quy tắc nghiệp vụ thống nhất (F07 & F13)

- **Giá lịch sử:** Luôn tính theo `Shop_Order_Item.Quantity * Shop_Order_Item.Purchase_Price`, không dùng giá hiện tại trong `Product_Variant`.
- **Tránh đếm lặp đơn hàng:** Dùng `COUNT(DISTINCT Shop_Order_ID)` (Seller) và `COUNT(DISTINCT Order_ID)` (Buyer).
- **Chế độ lọc trạng thái (`statusScope`):**
  - `VALID` (mặc định): Loại trừ đơn `CANCELLED`, `RETURNED` và giao dịch thanh toán `REFUNDED`.
  - `DELIVERED`: Chỉ tính các đơn con `Delivery_Status = 'DELIVERED'` (khớp 100% với kịch bản đối chiếu MongoDB).
- **Biểu đồ 12 tháng (F07):** Backend tự lấp đầy đủ 12 tháng (`T1`–`T12`) với giá trị `0` cho các tháng không có đơn.

## 3. Tích hợp với M3 (Checkout)

- **Backend:** `CheckoutService` chỉ cần inject `PromotionService` và gọi:
  ```java
  CheckoutDiscountResult discount = promotionService.validateAndConsumeForCheckout(promotionId, variantSubtotals);
  ```
  Hàm sử dụng `UPDATE Promotion SET Quantity = Quantity - 1 WHERE Promotion_ID = ? AND Quantity > 0 AND SYSDATETIME() BETWEEN Start_Date AND Expiration_Date`, an toàn đồng thời và tự rollback cùng `@Transactional` của Checkout nếu bước thanh toán thất bại.
- **Frontend:** Trang `/checkout` của M3 có thể nhúng trực tiếp component `frontend/src/components/VoucherPicker.jsx`:
  ```jsx
  <VoucherPicker selectedPromotionId={promotionId} onSelect={(preview) => setDiscountPreview(preview)} />
  ```

## 4. Hướng dẫn chạy thực nghiệm Query Processing (SQL Server vs MongoDB)

Để không đụng với `BKPEE_DB` (bản V2 chạy Web App) và `BKPEE_INDEX_DB` (bản Indexing) khi demo chung trên cùng một máy, phần Query Processing dùng 2 database tách riêng: **`BKPEE_QP_DB`** (SQL Server) và **`bkpee_qp_db`** (MongoDB).

1. **Khởi tạo & nạp dữ liệu V1 tự động (không ghi đè `BKPEE_DB` hay `bkpee_db`):**
   ```powershell
   python database/query_processing/setup_qp_databases.py
   ```
   *(Có thể thêm `--sql-server localhost,1433`, `--skip-sql` hoặc `--skip-mongo` nếu cần chạy riêng từng DBMS).*
2. **Chạy Demo & xem Execution Plan:**
   - **SQL Server (SSMS):** Mở `database/query_processing/sqlserver_query_processing.sql` (đã trỏ sẵn `USE BKPEE_QP_DB;`), bật **Include Actual Execution Plan (`Ctrl + M`)**, bấm `F5` để xem sơ đồ kế hoạch và `Logical Reads` / `CPU Time` / `Elapsed Time` cho:
     - Demo 1: Doanh thu theo tháng của người bán (`Seller_ID = 5`, `DELIVERED`)
     - Demo 2: Chi tiêu theo danh mục toàn hệ thống năm 2026 (JOIN 6 bảng)
     - Demo 3: Query Rewriting (`Q3a EXISTS` vs `Q3b IN` vs `Q3c INNER JOIN DISTINCT`)
   - **MongoDB (`mongosh` / Compass):** Chạy `mongosh "mongodb://localhost:27017/bkpee_qp_db" database/query_processing/mongodb_query_processing.js` hoặc mở MongoDB Compass trên `bkpee_qp_db` (tab Aggregations → Explain) cho:
     - Demo 1: `Q1a` (`$unwind` trước `$match` → `COLLSCAN`) vs `Q1b` (`$match` trước `$unwind` → `IXSCAN + FETCH`)
     - Demo 2: Chi tiêu theo danh mục năm 2026 (2 tầng `$lookup`)
     - Demo 3: Biến thể đang áp dụng khuyến mãi (`promotions` → `$unwind` → `$group` → `$lookup`)
