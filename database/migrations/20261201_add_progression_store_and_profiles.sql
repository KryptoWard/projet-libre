USE fight_and_draw;

SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'mural_pixels'
      AND COLUMN_NAME = 'strength'
);

SET @alter_sql := IF(
    @col_exists = 0,
    'ALTER TABLE mural_pixels ADD COLUMN strength TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER color',
    'SELECT 1'
);

PREPARE stmt_add_strength FROM @alter_sql;
EXECUTE stmt_add_strength;
DEALLOCATE PREPARE stmt_add_strength;

CREATE TABLE IF NOT EXISTS user_progression (
    user_id BIGINT UNSIGNED NOT NULL,
    coins INT UNSIGNED NOT NULL DEFAULT 250,
    pixel_stock INT UNSIGNED NOT NULL DEFAULT 5,
    stock_updated_ms BIGINT UNSIGNED NOT NULL,
    pixels_placed_total INT UNSIGNED NOT NULL DEFAULT 0,
    regen_level TINYINT UNSIGNED NOT NULL DEFAULT 0,
    solidify_level TINYINT UNSIGNED NOT NULL DEFAULT 0,
    profile_tag VARCHAR(4) NOT NULL DEFAULT 'JOUE',
    profile_clan VARCHAR(24) NOT NULL DEFAULT '',
    equipped_grade VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'member',
    equipped_emblem_color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    equipped_tag_color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    equipped_name_color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    equipped_quote VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    equipped_cursor VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    CONSTRAINT user_progression_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_purchases (
    user_id BIGINT UNSIGNED NOT NULL,
    item_id VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    purchased_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, item_id),
    CONSTRAINT user_purchases_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
