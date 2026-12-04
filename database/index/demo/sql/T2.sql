-- T2: Ảnh hưởng của Index đến truy vấn sắp xếp và lọc theo giá
USE BKPEE_INDEX_DB;
GO
SET NOCOUNT ON;
SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Đếm số dòng trong bảng Product_Variant
SELECT COUNT(*) AS Total_Rows FROM dbo.Product_Variant;

-- Xóa Index thực nghiệm cũ nếu còn
DROP INDEX IF EXISTS IX_EXP_T2_Price ON dbo.Product_Variant;

-- Xem Index hiện tại
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
ORDER BY index_id;
GO

-- ========================================
-- 1. BEFORE INDEX
-- ========================================
SET NOCOUNT ON;
DECLARE @StartTime DATETIME2(7);
DECLARE @EndTime DATETIME2(7);
DECLARE @RowsQ1 INT, @TimeQ1 DECIMAL(19,3);
DECLARE @RowsQ2 INT, @TimeQ2 DECIMAL(19,3);
DECLARE @RowsQ3 INT, @TimeQ3 DECIMAL(19,3);
DECLARE @RowsQ4 INT, @TimeQ4 DECIMAL(19,3);
DECLARE @RowsQ5 INT, @TimeQ5 DECIMAL(19,3);
DECLARE @RowsQ6 INT, @TimeQ6 DECIMAL(19,3);

SET STATISTICS TIME ON;
SET STATISTICS IO ON;

-- Q1: Sắp xếp toàn bộ theo Price và Variant_ID tăng dần.
PRINT 'BEFORE | Q1 - SORT_ALL';
SET @StartTime = SYSDATETIME();

SELECT Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC, Variant_ID ASC;

SET @RowsQ1 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ1 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Q2: Lấy 100 dòng giá thấp nhất, có xét Variant_ID.
PRINT 'BEFORE | Q2 - TOP100_ASC';
SET @StartTime = SYSDATETIME();

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC, Variant_ID ASC;

SET @RowsQ2 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ2 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Q3: Lấy 100 dòng giá cao nhất, có xét Variant_ID.
PRINT 'BEFORE | Q3 - TOP100_DESC';
SET @StartTime = SYSDATETIME();

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price DESC, Variant_ID DESC;

SET @RowsQ3 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ3 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Q4: Lấy 100 dòng giá thấp nhất, chỉ xét Price.
PRINT 'BEFORE | Q4 - TOP100_PRICE_ASC';
SET @StartTime = SYSDATETIME();

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC;

SET @RowsQ4 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ4 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Q5: Lấy các dòng có Price bằng 100.000.
PRINT 'BEFORE | Q5 - PRICE_EQ';
SET @StartTime = SYSDATETIME();

SELECT Variant_ID, Price
FROM dbo.Product_Variant
WHERE Price = 100000;

SET @RowsQ5 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ5 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Q6: Lấy các dòng có Price từ 100.000 đến 200.000 (bao gồm hai đầu mút).
PRINT 'BEFORE | Q6 - PRICE_RANGE';
SET @StartTime = SYSDATETIME();

SELECT Variant_ID, Price
FROM dbo.Product_Variant
WHERE Price BETWEEN 100000 AND 200000;

SET @RowsQ6 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ6 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Bảng tổng hợp BEFORE: không chạy lại các truy vấn
SELECT 'BEFORE' AS Phase, QueryName, RowsReturned, TimeMs
FROM (VALUES
    (1, 'Q1 - SORT_ALL', @RowsQ1, @TimeQ1),
    (2, 'Q2 - TOP100_ASC', @RowsQ2, @TimeQ2),
    (3, 'Q3 - TOP100_DESC', @RowsQ3, @TimeQ3),
    (4, 'Q4 - TOP100_PRICE_ASC', @RowsQ4, @TimeQ4),
    (5, 'Q5 - PRICE_EQ', @RowsQ5, @TimeQ5),
    (6, 'Q6 - PRICE_RANGE', @RowsQ6, @TimeQ6)
) AS Summary(QueryOrder, QueryName, RowsReturned, TimeMs)
ORDER BY QueryOrder;

SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;
GO

-- ========================================
-- 2. CREATE INDEX
-- ========================================
CREATE NONCLUSTERED INDEX IX_EXP_T2_Price ON dbo.Product_Variant(Price);
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
ORDER BY index_id;
GO

-- ========================================
-- 3. AFTER INDEX
-- ========================================
SET NOCOUNT ON;
DECLARE @StartTime DATETIME2(7);
DECLARE @EndTime DATETIME2(7);
DECLARE @RowsQ1 INT, @TimeQ1 DECIMAL(19,3);
DECLARE @RowsQ2 INT, @TimeQ2 DECIMAL(19,3);
DECLARE @RowsQ3 INT, @TimeQ3 DECIMAL(19,3);
DECLARE @RowsQ4 INT, @TimeQ4 DECIMAL(19,3);
DECLARE @RowsQ5 INT, @TimeQ5 DECIMAL(19,3);
DECLARE @RowsQ6 INT, @TimeQ6 DECIMAL(19,3);

SET STATISTICS TIME ON;
SET STATISTICS IO ON;

-- Q1: Sắp xếp toàn bộ theo Price và Variant_ID tăng dần.
PRINT 'AFTER | Q1 - SORT_ALL';
SET @StartTime = SYSDATETIME();

SELECT Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC, Variant_ID ASC;

SET @RowsQ1 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ1 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Q2: Lấy 100 dòng giá thấp nhất, có xét Variant_ID.
PRINT 'AFTER | Q2 - TOP100_ASC';
SET @StartTime = SYSDATETIME();

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC, Variant_ID ASC;

SET @RowsQ2 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ2 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Q3: Lấy 100 dòng giá cao nhất, có xét Variant_ID.
PRINT 'AFTER | Q3 - TOP100_DESC';
SET @StartTime = SYSDATETIME();

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price DESC, Variant_ID DESC;

SET @RowsQ3 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ3 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Q4: Lấy 100 dòng giá thấp nhất, chỉ xét Price.
PRINT 'AFTER | Q4 - TOP100_PRICE_ASC';
SET @StartTime = SYSDATETIME();

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC;

SET @RowsQ4 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ4 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Q5: Lấy các dòng có Price bằng 100.000.
PRINT 'AFTER | Q5 - PRICE_EQ';
SET @StartTime = SYSDATETIME();

SELECT Variant_ID, Price
FROM dbo.Product_Variant
WHERE Price = 100000;

SET @RowsQ5 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ5 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Q6: Lấy các dòng có Price từ 100.000 đến 200.000 (bao gồm hai đầu mút).
PRINT 'AFTER | Q6 - PRICE_RANGE';
SET @StartTime = SYSDATETIME();

SELECT Variant_ID, Price
FROM dbo.Product_Variant
WHERE Price BETWEEN 100000 AND 200000;

SET @RowsQ6 = @@ROWCOUNT;
SET @EndTime = SYSDATETIME();
SET @TimeQ6 = DATEDIFF_BIG(MICROSECOND, @StartTime, @EndTime) / 1000.0;

-- Bảng tổng hợp AFTER: không chạy lại các truy vấn
SELECT 'AFTER' AS Phase, QueryName, RowsReturned, TimeMs
FROM (VALUES
    (1, 'Q1 - SORT_ALL', @RowsQ1, @TimeQ1),
    (2, 'Q2 - TOP100_ASC', @RowsQ2, @TimeQ2),
    (3, 'Q3 - TOP100_DESC', @RowsQ3, @TimeQ3),
    (4, 'Q4 - TOP100_PRICE_ASC', @RowsQ4, @TimeQ4),
    (5, 'Q5 - PRICE_EQ', @RowsQ5, @TimeQ5),
    (6, 'Q6 - PRICE_RANGE', @RowsQ6, @TimeQ6)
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
DROP INDEX IF EXISTS IX_EXP_T2_Price ON dbo.Product_Variant;
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
ORDER BY index_id;
PRINT 'T2 COMPLETE';
GO
