-- T3: Ảnh hưởng của thứ tự khóa trong Composite Index
USE BKPEE_INDEX_DB;
GO

SET NOCOUNT ON;

-- Đếm số dòng trong bảng Product
SELECT COUNT(*) AS Total_Rows
FROM dbo.Product;

-- Xóa Index thực nghiệm cũ nếu còn
DROP INDEX IF EXISTS IX_EXP_T3_SellerName ON dbo.Product;
DROP INDEX IF EXISTS IX_EXP_T3_NameSeller ON dbo.Product;

-- Xem Index hiện tại
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;

-- ========================================
-- 1. BASELINE
-- ========================================

SET STATISTICS TIME ON;
SET STATISTICS IO ON;

-- Q1: Lọc bảng Product với Seller_ID = 2,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'BASELINE | Q1 - EQ_SELLER';

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID = 2
ORDER BY Product_Name ASC, Product_ID ASC;

-- Q2: Lọc bảng Product với Seller_ID từ 2 đến 51,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'BASELINE | Q2 - MULTI_SELLER';

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID BETWEEN 2 AND 51
ORDER BY Product_Name ASC, Product_ID ASC;


-- ========================================
-- 2. INDEX (Seller_ID, Product_Name)
-- ========================================

SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Tạo Index với Seller_ID đứng trước Product_Name
CREATE NONCLUSTERED INDEX IX_EXP_T3_SellerName ON dbo.Product(Seller_ID, Product_Name);
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;

SET STATISTICS TIME ON;
SET STATISTICS IO ON;

-- Q1: Lọc bảng Product với Seller_ID = 2,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'SELLER_NAME | Q1 - EQ_SELLER';

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID = 2
ORDER BY Product_Name ASC, Product_ID ASC;

-- Q2: Lọc bảng Product với Seller_ID từ 2 đến 51,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'SELLER_NAME | Q2 - MULTI_SELLER';

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID BETWEEN 2 AND 51
ORDER BY Product_Name ASC, Product_ID ASC;


-- ========================================
-- 3. INDEX (Product_Name, Seller_ID)
-- ========================================

SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Xóa Index trước và đảo thứ tự hai khóa
DROP INDEX IX_EXP_T3_SellerName ON dbo.Product;
CREATE NONCLUSTERED INDEX IX_EXP_T3_NameSeller ON dbo.Product(Product_Name, Seller_ID);
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;

SET STATISTICS TIME ON;
SET STATISTICS IO ON;

-- Q1: Lọc bảng Product với Seller_ID = 2,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'NAME_SELLER | Q1 - EQ_SELLER';

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID = 2
ORDER BY Product_Name ASC, Product_ID ASC;

-- Q2: Lọc bảng Product với Seller_ID từ 2 đến 51,
-- sắp xếp theo Product_Name và Product_ID tăng dần.
PRINT 'NAME_SELLER | Q2 - MULTI_SELLER';

SELECT Product_ID, Seller_ID, Product_Name
FROM dbo.Product
WHERE Seller_ID BETWEEN 2 AND 51
ORDER BY Product_Name ASC, Product_ID ASC;


-- ========================================
-- 4. CLEANUP
-- ========================================

SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Xóa Index thực nghiệm
DROP INDEX IX_EXP_T3_NameSeller ON dbo.Product;
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;
PRINT 'T3 COMPLETE';
