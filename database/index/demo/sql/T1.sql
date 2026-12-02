-- T1: Thời gian tạo và dung lượng Index
USE BKPEE_INDEX_DB;
GO

SET NOCOUNT ON;

-- Đếm số dòng trong bảng Product_Variant
SELECT COUNT(*) AS Total_Rows
FROM dbo.Product_Variant;

-- Xóa Index thực nghiệm cũ nếu còn
DROP INDEX IF EXISTS IX_EXP_T1_Price ON dbo.Product_Variant;

-- ========================================
-- 1. BEFORE INDEX
-- ========================================

-- Xem các Index hiện tại của Product_Variant
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
ORDER BY index_id;

-- ========================================
-- 2. CREATE INDEX
-- ========================================

-- Tạo Nonclustered Index trên Price và đo thời gian (ms)
DECLARE @start DATETIME2(7) = SYSUTCDATETIME();
CREATE NONCLUSTERED INDEX IX_EXP_T1_Price ON dbo.Product_Variant(Price);
SELECT CAST(DATEDIFF_BIG(MICROSECOND, @start, SYSUTCDATETIME()) / 1000.0
    AS DECIMAL(18,3)) AS CreateIndexMs;

-- ========================================
-- 3. AFTER INDEX
-- ========================================

-- Xem Index vừa tạo
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
ORDER BY index_id;

-- Tính dung lượng trang đã cấp phát cho Index (KiB)
SELECT i.name AS IndexName, SUM(ps.reserved_page_count) * 8 AS ReservedKiB
FROM sys.indexes AS i
JOIN sys.dm_db_partition_stats AS ps
    ON ps.object_id = i.object_id AND ps.index_id = i.index_id
WHERE i.object_id = OBJECT_ID(N'dbo.Product_Variant')
    AND i.name = N'IX_EXP_T1_Price'
GROUP BY i.name;

-- ========================================
-- 4. CLEANUP
-- ========================================

-- Xóa Index thực nghiệm
DROP INDEX IX_EXP_T1_Price ON dbo.Product_Variant;
SELECT name AS IndexName, type_desc, is_primary_key, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.Product_Variant') AND index_id > 0
ORDER BY index_id;
PRINT 'T1 COMPLETE';
