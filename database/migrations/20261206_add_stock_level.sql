USE fight_and_draw;

SET @stock_col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user_progression'
      AND COLUMN_NAME = 'stock_level'
);

SET @stock_alter_sql := IF(
    @stock_col_exists = 0,
    'ALTER TABLE user_progression ADD COLUMN stock_level TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER solidify_level',
    'SELECT 1'
);

PREPARE stmt_add_stock_level FROM @stock_alter_sql;
EXECUTE stmt_add_stock_level;
DEALLOCATE PREPARE stmt_add_stock_level;
