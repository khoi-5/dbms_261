-- T3: Ảnh hưởng của thứ tự khóa trong Composite Index
USE BKPEE_INDEX_DB;

GO

SET NOCOUNT ON;
SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Đếm số dòng trong bảng Product
SELECT COUNT(*) AS Total_Rows FROM dbo.Product;

-- Xóa Index thực nghiệm cũ nếu còn
DROP INDEX IF EXISTS IX_EXP_T3_SellerName ON dbo.Product;
DROP INDEX IF EXISTS IX_EXP_T3_NameSeller ON dbo.Product;

-- Xem Index hiện tại
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;

GO

-- ========================================
-- 1. BASELINE (BOI DEN TU DAY DEN GO)
-- ========================================
DECLARE @BASELINE_StartTime DATETIME2(7);
DECLARE @BASELINE_EndTime DATETIME2(7);
DECLARE @BASELINE_RowsQ1 INT, @BASELINE_TimeQ1 DECIMAL(19,3);
DECLARE @BASELINE_RowsQ2 INT, @BASELINE_TimeQ2 DECIMAL(19,3);

SET NOCOUNT ON;
DROP INDEX IF EXISTS IX_EXP_T3_SellerName ON dbo.Product;
DROP INDEX IF EXISTS IX_EXP_T3_NameSeller ON dbo.Product;




SET STATISTICS TIME ON;
SET STATISTICS IO ON;

-- Q1: Lọc bảng Product với Seller_ID = 2,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'BASELINE | Q1 - SINGLE_SELLER';
SET @BASELINE_StartTime = SYSDATETIME();

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID = 2
ORDER BY Product_Name ASC, Product_ID ASC;

SET @BASELINE_RowsQ1 = @@ROWCOUNT;
SET @BASELINE_EndTime = SYSDATETIME();
SET @BASELINE_TimeQ1 = DATEDIFF_BIG(MICROSECOND, @BASELINE_StartTime, @BASELINE_EndTime) / 1000.0;

-- Q2: Lọc bảng Product với Seller_ID từ 2 đến 51,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'BASELINE | Q2 - 50_SELLERS';
SET @BASELINE_StartTime = SYSDATETIME();

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID BETWEEN 2 AND 51
ORDER BY Product_Name ASC, Product_ID ASC;

SET @BASELINE_RowsQ2 = @@ROWCOUNT;
SET @BASELINE_EndTime = SYSDATETIME();
SET @BASELINE_TimeQ2 = DATEDIFF_BIG(MICROSECOND, @BASELINE_StartTime, @BASELINE_EndTime) / 1000.0;

-- Bảng tổng hợp BASELINE: không chạy lại các truy vấn
SELECT 'BASELINE' AS Phase, QueryName, RowsReturned, TimeMs
FROM (VALUES
    (1, 'Q1 - SINGLE_SELLER', @BASELINE_RowsQ1, @BASELINE_TimeQ1),
    (2, 'Q2 - 50_SELLERS', @BASELINE_RowsQ2, @BASELINE_TimeQ2)
) AS Summary(QueryOrder, QueryName, RowsReturned, TimeMs)
ORDER BY QueryOrder;

SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

GO

-- ========================================
-- 2. INDEX (Seller_ID, Product_Name) - BOI DEN TU DAY DEN GO
-- ========================================
DECLARE @SELLER_NAME_StartTime DATETIME2(7);
DECLARE @SELLER_NAME_EndTime DATETIME2(7);
DECLARE @SELLER_NAME_RowsQ1 INT, @SELLER_NAME_TimeQ1 DECIMAL(19,3);
DECLARE @SELLER_NAME_RowsQ2 INT, @SELLER_NAME_TimeQ2 DECIMAL(19,3);

SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;
DROP INDEX IF EXISTS IX_EXP_T3_SellerName ON dbo.Product;
DROP INDEX IF EXISTS IX_EXP_T3_NameSeller ON dbo.Product;
-- Tạo Index với Seller_ID đứng trước Product_Name
CREATE NONCLUSTERED INDEX IX_EXP_T3_SellerName ON dbo.Product(Seller_ID, Product_Name);
-- Xem Index hiện tại
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;

SET NOCOUNT ON;




SET STATISTICS TIME ON;
SET STATISTICS IO ON;

-- Q1: Lọc bảng Product với Seller_ID = 2,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'SELLER_NAME | Q1 - SINGLE_SELLER';
SET @SELLER_NAME_StartTime = SYSDATETIME();

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID = 2
ORDER BY Product_Name ASC, Product_ID ASC;

SET @SELLER_NAME_RowsQ1 = @@ROWCOUNT;
SET @SELLER_NAME_EndTime = SYSDATETIME();
SET @SELLER_NAME_TimeQ1 = DATEDIFF_BIG(MICROSECOND, @SELLER_NAME_StartTime, @SELLER_NAME_EndTime) / 1000.0;

-- Q2: Lọc bảng Product với Seller_ID từ 2 đến 51,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'SELLER_NAME | Q2 - 50_SELLERS';
SET @SELLER_NAME_StartTime = SYSDATETIME();

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID BETWEEN 2 AND 51
ORDER BY Product_Name ASC, Product_ID ASC;

SET @SELLER_NAME_RowsQ2 = @@ROWCOUNT;
SET @SELLER_NAME_EndTime = SYSDATETIME();
SET @SELLER_NAME_TimeQ2 = DATEDIFF_BIG(MICROSECOND, @SELLER_NAME_StartTime, @SELLER_NAME_EndTime) / 1000.0;

-- Bảng tổng hợp SELLER_NAME: không chạy lại các truy vấn
SELECT 'SELLER_NAME' AS Phase, QueryName, RowsReturned, TimeMs
FROM (VALUES
    (1, 'Q1 - SINGLE_SELLER', @SELLER_NAME_RowsQ1, @SELLER_NAME_TimeQ1),
    (2, 'Q2 - 50_SELLERS', @SELLER_NAME_RowsQ2, @SELLER_NAME_TimeQ2)
) AS Summary(QueryOrder, QueryName, RowsReturned, TimeMs)
ORDER BY QueryOrder;

SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

GO

-- ========================================
-- 3. INDEX (Product_Name, Seller_ID) - BOI DEN TU DAY DEN GO
-- ========================================
DECLARE @NAME_SELLER_StartTime DATETIME2(7);
DECLARE @NAME_SELLER_EndTime DATETIME2(7);
DECLARE @NAME_SELLER_RowsQ1 INT, @NAME_SELLER_TimeQ1 DECIMAL(19,3);
DECLARE @NAME_SELLER_RowsQ2 INT, @NAME_SELLER_TimeQ2 DECIMAL(19,3);

SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;
DROP INDEX IF EXISTS IX_EXP_T3_NameSeller ON dbo.Product;
-- Xóa Index trước và đảo thứ tự hai khóa
DROP INDEX IF EXISTS IX_EXP_T3_SellerName ON dbo.Product;
CREATE NONCLUSTERED INDEX IX_EXP_T3_NameSeller ON dbo.Product(Product_Name, Seller_ID);
-- Xem Index hiện tại
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;

SET NOCOUNT ON;




SET STATISTICS TIME ON;
SET STATISTICS IO ON;

-- Q1: Lọc bảng Product với Seller_ID = 2,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'NAME_SELLER | Q1 - SINGLE_SELLER';
SET @NAME_SELLER_StartTime = SYSDATETIME();

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID = 2
ORDER BY Product_Name ASC, Product_ID ASC;

SET @NAME_SELLER_RowsQ1 = @@ROWCOUNT;
SET @NAME_SELLER_EndTime = SYSDATETIME();
SET @NAME_SELLER_TimeQ1 = DATEDIFF_BIG(MICROSECOND, @NAME_SELLER_StartTime, @NAME_SELLER_EndTime) / 1000.0;

-- Q2: Lọc bảng Product với Seller_ID từ 2 đến 51,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'NAME_SELLER | Q2 - 50_SELLERS';
SET @NAME_SELLER_StartTime = SYSDATETIME();

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID BETWEEN 2 AND 51
ORDER BY Product_Name ASC, Product_ID ASC;

SET @NAME_SELLER_RowsQ2 = @@ROWCOUNT;
SET @NAME_SELLER_EndTime = SYSDATETIME();
SET @NAME_SELLER_TimeQ2 = DATEDIFF_BIG(MICROSECOND, @NAME_SELLER_StartTime, @NAME_SELLER_EndTime) / 1000.0;

-- Bảng tổng hợp NAME_SELLER: không chạy lại các truy vấn
SELECT 'NAME_SELLER' AS Phase, QueryName, RowsReturned, TimeMs
FROM (VALUES
    (1, 'Q1 - SINGLE_SELLER', @NAME_SELLER_RowsQ1, @NAME_SELLER_TimeQ1),
    (2, 'Q2 - 50_SELLERS', @NAME_SELLER_RowsQ2, @NAME_SELLER_TimeQ2)
) AS Summary(QueryOrder, QueryName, RowsReturned, TimeMs)
ORDER BY QueryOrder;

SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

GO

-- ========================================
-- 4. CLEANUP
-- ========================================
SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Xóa Index thực nghiệm
DROP INDEX IF EXISTS IX_EXP_T3_SellerName ON dbo.Product;
DROP INDEX IF EXISTS IX_EXP_T3_NameSeller ON dbo.Product;
-- Xem Index hiện tại
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;
PRINT 'T3 COMPLETE';

GO
