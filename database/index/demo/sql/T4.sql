-- T4: Chi phí INSERT và UPDATE khi sử dụng Index
USE BKPEE_INDEX_DB;
GO

SET NOCOUNT ON;

-- Đếm số dòng trong bảng Product_Variant
SELECT COUNT(*) AS Total_Rows
FROM dbo.Product_Variant;

-- Đo mỗi thao tác một lần; ROLLBACK để giữ nguyên các dòng dữ liệu.
-- Giá trị IDENTITY vẫn có thể tăng sau ROLLBACK.

-- Xem Index hiện tại
SELECT i.name AS IndexName, i.type_desc, i.is_primary_key, i.is_unique
FROM sys.indexes AS i
WHERE i.object_id = OBJECT_ID(N'dbo.Product_Variant') AND i.index_id > 0
ORDER BY i.index_id;
DROP INDEX IF EXISTS IX_EXP_T4_Price ON dbo.Product_Variant;
DROP INDEX IF EXISTS IX_EXP_T4_Product ON dbo.Product_Variant;
DROP INDEX IF EXISTS IX_EXP_T4_PriceProduct ON dbo.Product_Variant;

-- Chọn 100 Product_ID và 100 Variant_ID có sẵn để dùng cho cả hai cấu hình
DROP TABLE IF EXISTS #T4Products;
DROP TABLE IF EXISTS #T4Variants;
SELECT TOP (100) Product_ID INTO #T4Products FROM dbo.Product ORDER BY Product_ID;
SELECT TOP (100) Variant_ID INTO #T4Variants FROM dbo.Product_Variant ORDER BY Variant_ID;
SELECT (SELECT COUNT(*) FROM #T4Products) AS Selected_Products,
       (SELECT COUNT(*) FROM #T4Variants) AS Selected_Variants;

DECLARE @start DATETIME2(7), @insertMs DECIMAL(18,3), @updateMs DECIMAL(18,3);

-- ========================================
-- 1. BEFORE INDEX
-- ========================================
BEGIN TRY
    BEGIN TRANSACTION;
    SET @start=SYSUTCDATETIME();
    -- Thêm 100 dòng vào Product_Variant với Price = 150000
    INSERT INTO dbo.Product_Variant (Product_ID, Price, Is_Active, Quantity_Stock, Variant_Name, Image)
    SELECT Product_ID, CAST(150000 AS DECIMAL(18,2)), 1, 20, N'T4 demo', NULL FROM #T4Products;
    SET @insertMs=CAST(DATEDIFF_BIG(MICROSECOND,@start,SYSUTCDATETIME())/1000.0 AS DECIMAL(18,3));

    SET @start=SYSUTCDATETIME();
    -- Tăng Price thêm 1 cho 100 dòng Product_Variant đã chọn
    UPDATE v SET Price=v.Price+1
    FROM dbo.Product_Variant AS v
    JOIN #T4Variants AS x ON x.Variant_ID=v.Variant_ID;
    SET @updateMs=CAST(DATEDIFF_BIG(MICROSECOND,@start,SYSUTCDATETIME())/1000.0 AS DECIMAL(18,3));
    -- Hủy các thay đổi dữ liệu sau khi đo
    ROLLBACK TRANSACTION;
    SELECT 'BEFORE' AS Stage, @insertMs AS Insert100Ms, @updateMs AS Update100Ms;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

-- ========================================
-- 2. CREATE INDEX
-- ========================================

-- Tạo 3 Nonclustered Index trên Price, Product_ID và (Price, Product_ID)
CREATE NONCLUSTERED INDEX IX_EXP_T4_Price ON dbo.Product_Variant(Price);
CREATE NONCLUSTERED INDEX IX_EXP_T4_Product ON dbo.Product_Variant(Product_ID);
CREATE NONCLUSTERED INDEX IX_EXP_T4_PriceProduct ON dbo.Product_Variant(Price, Product_ID);
SELECT i.name AS IndexName, i.type_desc, i.is_primary_key, i.is_unique
FROM sys.indexes AS i
WHERE i.object_id = OBJECT_ID(N'dbo.Product_Variant') AND i.index_id > 0
ORDER BY i.index_id;

-- ========================================
-- 3. AFTER INDEX
-- ========================================
BEGIN TRY
    BEGIN TRANSACTION;
    SET @start=SYSUTCDATETIME();
    -- Thêm 100 dòng vào Product_Variant với Price = 150000
    INSERT INTO dbo.Product_Variant (Product_ID, Price, Is_Active, Quantity_Stock, Variant_Name, Image)
    SELECT Product_ID, CAST(150000 AS DECIMAL(18,2)), 1, 20, N'T4 demo', NULL FROM #T4Products;
    SET @insertMs=CAST(DATEDIFF_BIG(MICROSECOND,@start,SYSUTCDATETIME())/1000.0 AS DECIMAL(18,3));

    SET @start=SYSUTCDATETIME();
    -- Tăng Price thêm 1 cho 100 dòng Product_Variant đã chọn
    UPDATE v SET Price=v.Price+1
    FROM dbo.Product_Variant AS v
    JOIN #T4Variants AS x ON x.Variant_ID=v.Variant_ID;
    SET @updateMs=CAST(DATEDIFF_BIG(MICROSECOND,@start,SYSUTCDATETIME())/1000.0 AS DECIMAL(18,3));
    -- Hủy các thay đổi dữ liệu sau khi đo
    ROLLBACK TRANSACTION;
    SELECT 'AFTER_3_INDEXES' AS Stage, @insertMs AS Insert100Ms, @updateMs AS Update100Ms;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

-- ========================================
-- 4. CLEANUP
-- ========================================

-- Xóa 3 Index thực nghiệm và bảng tạm, giữ nguyên PK/UNIQUE.
DROP INDEX IX_EXP_T4_Price ON dbo.Product_Variant;
DROP INDEX IX_EXP_T4_Product ON dbo.Product_Variant;
DROP INDEX IX_EXP_T4_PriceProduct ON dbo.Product_Variant;
DROP TABLE #T4Products;
DROP TABLE #T4Variants;
SELECT i.name AS IndexName, i.type_desc, i.is_primary_key, i.is_unique
FROM sys.indexes AS i
WHERE i.object_id = OBJECT_ID(N'dbo.Product_Variant') AND i.index_id > 0
ORDER BY i.index_id;
SELECT COUNT_BIG(*) AS VariantCountAfterT4 FROM dbo.Product_Variant;

PRINT 'T4 COMPLETE';
