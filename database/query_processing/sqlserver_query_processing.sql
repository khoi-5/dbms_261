-- ==============================================================================
-- BTL HỆ QUẢN TRỊ CSDL (CO3021) - DEMO QUERY PROCESSING (SQL SERVER)
-- File: sqlserver_query_processing.sql
-- Hệ quản trị: Microsoft SQL Server 2022 Developer Edition (BKPEE_QP_DB - V1)
-- Chuẩn bị DB: python database/query_processing/setup_qp_databases.py
-- Cách chạy:
--   1. Mở trong SSMS -> Bật "Include Actual Execution Plan" (Ctrl+M)
--   2. Chạy toàn bộ script hoặc từng Demo để xem Actual Execution Plan
--      cùng thống kê Logical Reads, CPU Time và Elapsed Time (tab Messages).
-- ==============================================================================

USE BKPEE_QP_DB;
GO

SET STATISTICS IO ON;
SET STATISTICS TIME ON;
GO

PRINT N'======================================================================';
PRINT N'DEMO 1: THỐNG KÊ DOANH THU THEO THÁNG CỦA NGƯỜI BÁN (Seller_ID = 5)';
PRINT N'======================================================================';

-- Q1: Thống kê doanh thu theo tháng năm 2026 của Seller #5 (chỉ tính đơn DELIVERED)
SELECT
    YEAR(o.Order_Time) AS OrderYear,
    MONTH(o.Order_Time) AS OrderMonth,
    COUNT(DISTINCT so.Shop_Order_ID) AS TotalOrders,
    SUM(CAST(soi.Quantity AS BIGINT)) AS TotalItemsSold,
    SUM(CAST(soi.Quantity AS DECIMAL(18,2)) * soi.Purchase_Price) AS MonthlyRevenue
FROM Shop_Order so
JOIN [Order] o ON o.Order_ID = so.Order_ID
JOIN Shop_Order_Item soi ON soi.Shop_Order_ID = so.Shop_Order_ID
WHERE so.Seller_ID = 5
  AND so.Delivery_Status = N'DELIVERED'
  AND o.Order_Time >= '2026-01-01' AND o.Order_Time < '2027-01-01'
GROUP BY YEAR(o.Order_Time), MONTH(o.Order_Time)
ORDER BY OrderYear ASC, OrderMonth ASC;
GO

PRINT N'======================================================================';
PRINT N'DEMO 2: THỐNG KÊ CHI TIÊU THEO DANH MỤC NĂM 2026 (JOIN 6 BẢNG)';
PRINT N'======================================================================';

-- Q2: Tổng hợp chi tiêu theo danh mục trên toàn bộ đơn hàng năm 2026 (loại CANCELLED/RETURNED)
SELECT
    c.Category_ID,
    c.Category_Name,
    c.Target_Type,
    COUNT(DISTINCT o.Order_ID) AS OrderCount,
    SUM(CAST(soi.Quantity AS BIGINT)) AS ItemsPurchased,
    SUM(CAST(soi.Quantity AS DECIMAL(18,2)) * soi.Purchase_Price) AS TotalSpent
FROM [Order] o
JOIN Shop_Order so ON so.Order_ID = o.Order_ID
JOIN Shop_Order_Item soi ON soi.Shop_Order_ID = so.Shop_Order_ID
JOIN Product_Variant pv ON pv.Variant_ID = soi.Variant_ID
JOIN Product p ON p.Product_ID = pv.Product_ID
JOIN Category c ON c.Category_ID = p.Category_ID
WHERE o.Order_Time >= '2026-01-01' AND o.Order_Time < '2027-01-01'
  AND so.Delivery_Status NOT IN (N'CANCELLED', N'RETURNED')
GROUP BY c.Category_ID, c.Category_Name, c.Target_Type
ORDER BY TotalSpent DESC;
GO

PRINT N'======================================================================';
PRINT N'DEMO 3: BIẾN THỂ ĐANG ÁP DỤNG KHUYẾN MÃI (QUERY REWRITING: EXISTS vs IN vs JOIN DISTINCT)';
PRINT N'======================================================================';

-- Q3a: Correlated EXISTS Subquery (CBO tự viết lại thành kế hoạch khử trùng sớm)
SELECT
    pv.Variant_ID,
    p.Product_Name,
    pv.Variant_Name,
    pv.Price
FROM Product_Variant pv
JOIN Product p ON p.Product_ID = pv.Product_ID
WHERE pv.Is_Active = 1
  AND pv.Quantity_Stock > 0
  AND EXISTS (
      SELECT 1
      FROM Promotion_Apply pa
      JOIN Promotion pr ON pr.Promotion_ID = pa.Promotion_ID
      WHERE pa.Variant_ID = pv.Variant_ID
        AND pr.Quantity > 0
        AND SYSDATETIME() BETWEEN pr.Start_Date AND pr.Expiration_Date
  )
ORDER BY pv.Variant_ID;
GO

-- Q3b: IN Subquery tương đương ngữ nghĩa
SELECT
    pv.Variant_ID,
    p.Product_Name,
    pv.Variant_Name,
    pv.Price
FROM Product_Variant pv
JOIN Product p ON p.Product_ID = pv.Product_ID
WHERE pv.Is_Active = 1
  AND pv.Quantity_Stock > 0
  AND pv.Variant_ID IN (
      SELECT pa.Variant_ID
      FROM Promotion_Apply pa
      JOIN Promotion pr ON pr.Promotion_ID = pa.Promotion_ID
      WHERE pr.Quantity > 0
        AND SYSDATETIME() BETWEEN pr.Start_Date AND pr.Expiration_Date
  )
ORDER BY pv.Variant_ID;
GO

-- Q3c: INNER JOIN + DISTINCT (sinh dòng lặp rồi khử trùng bằng Sort/Hash Aggregate)
SELECT DISTINCT
    pv.Variant_ID,
    p.Product_Name,
    pv.Variant_Name,
    pv.Price
FROM Product_Variant pv
JOIN Product p ON p.Product_ID = pv.Product_ID
JOIN Promotion_Apply pa ON pa.Variant_ID = pv.Variant_ID
JOIN Promotion pr ON pr.Promotion_ID = pa.Promotion_ID
WHERE pv.Is_Active = 1
  AND pv.Quantity_Stock > 0
  AND pr.Quantity > 0
  AND SYSDATETIME() BETWEEN pr.Start_Date AND pr.Expiration_Date
ORDER BY pv.Variant_ID;
GO

SET STATISTICS IO OFF;
SET STATISTICS TIME OFF;
GO
