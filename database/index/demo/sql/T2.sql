-- T2: Ảnh hưởng của Index đến truy vấn sắp xếp
USE BKPEE_INDEX_DB;
GO

SET NOCOUNT ON;

-- Đếm số dòng trong bảng Product_Variant
SELECT COUNT(*) AS Total_Rows
FROM dbo.Product_Variant;

-- Xóa Index thực nghiệm cũ nếu còn
DROP INDEX IF EXISTS IX_EXP_T2_Price ON dbo.Product_Variant;

-- Xem Index hiện tại
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
ORDER BY index_id;

-- ========================================
-- 1. BEFORE INDEX
-- ========================================

SET STATISTICS TIME ON;
SET STATISTICS IO ON;

-- Q1: Sắp xếp toàn bộ bảng Product_Variant theo Price tăng dần,
-- nếu trùng Price thì sắp xếp theo Variant_ID tăng dần.
PRINT 'BEFORE | Q1 - SORT_ALL';

SELECT Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC, Variant_ID ASC;

-- Q2: Lấy 100 dòng có Price thấp nhất trong bảng Product_Variant,
-- nếu trùng Price thì sắp xếp theo Variant_ID tăng dần.
PRINT 'BEFORE | Q2 - TOP100_ASC';

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC, Variant_ID ASC;

-- Q3: Lấy 100 dòng có Price cao nhất trong bảng Product_Variant,
-- nếu trùng Price thì sắp xếp theo Variant_ID giảm dần.
PRINT 'BEFORE | Q3 - TOP100_DESC';

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price DESC, Variant_ID DESC;

-- Q4: Lấy 100 dòng có Price thấp nhất trong bảng Product_Variant,
-- chỉ sắp xếp theo Price.
PRINT 'BEFORE | Q4 - TOP100_PRICE_ASC';

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC;


-- ========================================
-- 2. CREATE INDEX
-- ========================================

SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Tạo Nonclustered Index trên Price
CREATE NONCLUSTERED INDEX IX_EXP_T2_Price ON dbo.Product_Variant(Price);
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
ORDER BY index_id;

-- ========================================
-- 3. AFTER INDEX
-- ========================================

SET STATISTICS TIME ON;
SET STATISTICS IO ON;

-- Q1: Sắp xếp toàn bộ bảng Product_Variant theo Price tăng dần,
-- nếu trùng Price thì sắp xếp theo Variant_ID tăng dần.
PRINT 'AFTER | Q1 - SORT_ALL';

SELECT Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC, Variant_ID ASC;

-- Q2: Lấy 100 dòng có Price thấp nhất trong bảng Product_Variant,
-- nếu trùng Price thì sắp xếp theo Variant_ID tăng dần.
PRINT 'AFTER | Q2 - TOP100_ASC';

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC, Variant_ID ASC;

-- Q3: Lấy 100 dòng có Price cao nhất trong bảng Product_Variant,
-- nếu trùng Price thì sắp xếp theo Variant_ID giảm dần.
PRINT 'AFTER | Q3 - TOP100_DESC';

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price DESC, Variant_ID DESC;

-- Q4: Lấy 100 dòng có Price thấp nhất trong bảng Product_Variant,
-- chỉ sắp xếp theo Price.
PRINT 'AFTER | Q4 - TOP100_PRICE_ASC';

SELECT TOP (100) Variant_ID, Price
FROM dbo.Product_Variant
ORDER BY Price ASC;


-- ========================================
-- 4. CLEANUP
-- ========================================

SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Xóa Index thực nghiệm
DROP INDEX IX_EXP_T2_Price ON dbo.Product_Variant;
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
ORDER BY index_id;
PRINT 'T2 COMPLETE';
