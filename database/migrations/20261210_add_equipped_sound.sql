USE fight_and_draw;

SET @sound_col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user_progression'
      AND COLUMN_NAME = 'equipped_sound'
);

SET @sound_alter_sql := IF(
    @sound_col_exists = 0,
    "ALTER TABLE user_progression ADD COLUMN equipped_sound VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '' AFTER equipped_cursor",
    'SELECT 1'
);

PREPARE stmt_add_equipped_sound FROM @sound_alter_sql;
EXECUTE stmt_add_equipped_sound;
DEALLOCATE PREPARE stmt_add_equipped_sound;
