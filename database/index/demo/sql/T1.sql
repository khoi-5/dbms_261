-- T1: Thời gian tạo và dung lượng Index (SQL Server)
-- Chạy trong SSMS: 1 warmup + 3 lần đo chính thức trên mỗi dataset.
-- Mỗi cấu hình tạo đúng một Index thực nghiệm, đo rồi hủy.
USE BKPEE_INDEX_DB;
GO
SET NOCOUNT ON;
SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Kiểm tra quy mô của cả hai bảng.
SELECT (SELECT COUNT(*) FROM dbo.Product) AS Products,
       (SELECT COUNT(*) FROM dbo.Product_Variant) AS Variants;
GO

-- ========================================
-- T1 - Price: dbo.Product_Variant(Price)
-- ========================================
SET NOCOUNT ON;
SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Chỉ xóa Index thực nghiệm cùng tên nếu còn từ lần chạy trước.
DROP INDEX IF EXISTS IX_EXP_T1_Price ON dbo.Product_Variant;

-- Xem các Index hiện tại.
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
ORDER BY index_id;

DECLARE @StartTime DATETIME2(7);
DECLARE @CreateIndexMs DECIMAL(18,3);
DECLARE @ReservedKiB BIGINT;

BEGIN TRY
    SET @StartTime = SYSUTCDATETIME();
    CREATE NONCLUSTERED INDEX IX_EXP_T1_Price ON dbo.Product_Variant(Price);
    SET @CreateIndexMs = CAST(DATEDIFF_BIG(MICROSECOND, @StartTime, SYSUTCDATETIME()) / 1000.0 AS DECIMAL(18,3));

    -- Đo dung lượng các trang đã cấp phát, không tính vào thời gian tạo.
    SELECT @ReservedKiB = SUM(ps.reserved_page_count) * 8
    FROM sys.indexes AS i
    JOIN sys.dm_db_partition_stats AS ps
        ON ps.object_id = i.object_id AND ps.index_id = i.index_id
    WHERE i.object_id = OBJECT_ID(N'dbo.Product_Variant')
      AND i.name = N'IX_EXP_T1_Price';

    -- Xem Index vừa tạo.
    SELECT name AS IndexName, type_desc, is_primary_key, is_unique
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
    ORDER BY index_id;

    -- Bảng kết quả để lấy số liệu hoặc quay demo.
    SELECT N'Price' AS IndexType,
           N'IX_EXP_T1_Price' AS IndexName,
           N'Price' AS IndexKeys,
           @CreateIndexMs AS CreateIndexMs,
           @ReservedKiB AS ReservedKiB;

    DROP INDEX IX_EXP_T1_Price ON dbo.Product_Variant;
END TRY
BEGIN CATCH
    DROP INDEX IF EXISTS IX_EXP_T1_Price ON dbo.Product_Variant;
    THROW;
END CATCH;

-- Kiểm tra trạng thái cuối.
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
ORDER BY index_id;
PRINT 'T1 Price COMPLETE';
GO

-- ========================================
-- T1 - SellerName: dbo.Product(Seller_ID, Product_Name)
-- ========================================
SET NOCOUNT ON;
SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Chỉ xóa Index thực nghiệm cùng tên nếu còn từ lần chạy trước.
DROP INDEX IF EXISTS IX_EXP_T1_SellerName ON dbo.Product;

-- Xem các Index hiện tại.
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;

DECLARE @StartTime DATETIME2(7);
DECLARE @CreateIndexMs DECIMAL(18,3);
DECLARE @ReservedKiB BIGINT;

BEGIN TRY
    SET @StartTime = SYSUTCDATETIME();
    CREATE NONCLUSTERED INDEX IX_EXP_T1_SellerName ON dbo.Product(Seller_ID, Product_Name);
    SET @CreateIndexMs = CAST(DATEDIFF_BIG(MICROSECOND, @StartTime, SYSUTCDATETIME()) / 1000.0 AS DECIMAL(18,3));

    -- Đo dung lượng các trang đã cấp phát, không tính vào thời gian tạo.
    SELECT @ReservedKiB = SUM(ps.reserved_page_count) * 8
    FROM sys.indexes AS i
    JOIN sys.dm_db_partition_stats AS ps
        ON ps.object_id = i.object_id AND ps.index_id = i.index_id
    WHERE i.object_id = OBJECT_ID(N'dbo.Product')
      AND i.name = N'IX_EXP_T1_SellerName';

    -- Xem Index vừa tạo.
    SELECT name AS IndexName, type_desc, is_primary_key, is_unique
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
    ORDER BY index_id;

    -- Bảng kết quả để lấy số liệu hoặc quay demo.
    SELECT N'SellerName' AS IndexType,
           N'IX_EXP_T1_SellerName' AS IndexName,
           N'Seller_ID, Product_Name' AS IndexKeys,
           @CreateIndexMs AS CreateIndexMs,
           @ReservedKiB AS ReservedKiB;

    DROP INDEX IX_EXP_T1_SellerName ON dbo.Product;
END TRY
BEGIN CATCH
    DROP INDEX IF EXISTS IX_EXP_T1_SellerName ON dbo.Product;
    THROW;
END CATCH;

-- Kiểm tra trạng thái cuối.
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;
PRINT 'T1 SellerName COMPLETE';
GO

-- ========================================
-- T1 - NameSeller: dbo.Product(Product_Name, Seller_ID)
-- ========================================
SET NOCOUNT ON;
SET STATISTICS TIME OFF;
SET STATISTICS IO OFF;

-- Chỉ xóa Index thực nghiệm cùng tên nếu còn từ lần chạy trước.
DROP INDEX IF EXISTS IX_EXP_T1_NameSeller ON dbo.Product;

-- Xem các Index hiện tại.
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;

DECLARE @StartTime DATETIME2(7);
DECLARE @CreateIndexMs DECIMAL(18,3);
DECLARE @ReservedKiB BIGINT;

BEGIN TRY
    SET @StartTime = SYSUTCDATETIME();
    CREATE NONCLUSTERED INDEX IX_EXP_T1_NameSeller ON dbo.Product(Product_Name, Seller_ID);
    SET @CreateIndexMs = CAST(DATEDIFF_BIG(MICROSECOND, @StartTime, SYSUTCDATETIME()) / 1000.0 AS DECIMAL(18,3));

    -- Đo dung lượng các trang đã cấp phát, không tính vào thời gian tạo.
    SELECT @ReservedKiB = SUM(ps.reserved_page_count) * 8
    FROM sys.indexes AS i
    JOIN sys.dm_db_partition_stats AS ps
        ON ps.object_id = i.object_id AND ps.index_id = i.index_id
    WHERE i.object_id = OBJECT_ID(N'dbo.Product')
      AND i.name = N'IX_EXP_T1_NameSeller';

    -- Xem Index vừa tạo.
    SELECT name AS IndexName, type_desc, is_primary_key, is_unique
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
    ORDER BY index_id;

    -- Bảng kết quả để lấy số liệu hoặc quay demo.
    SELECT N'NameSeller' AS IndexType,
           N'IX_EXP_T1_NameSeller' AS IndexName,
           N'Product_Name, Seller_ID' AS IndexKeys,
           @CreateIndexMs AS CreateIndexMs,
           @ReservedKiB AS ReservedKiB;

    DROP INDEX IX_EXP_T1_NameSeller ON dbo.Product;
END TRY
BEGIN CATCH
    DROP INDEX IF EXISTS IX_EXP_T1_NameSeller ON dbo.Product;
    THROW;
END CATCH;

-- Kiểm tra trạng thái cuối.
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product') AND index_id > 0
ORDER BY index_id;
PRINT 'T1 NameSeller COMPLETE';
GO

PRINT 'T1 ALL COMPLETE';
GO
