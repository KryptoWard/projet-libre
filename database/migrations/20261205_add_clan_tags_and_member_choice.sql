USE fight_and_draw;

SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user_progression'
      AND COLUMN_NAME = 'use_clan_tag'
);

SET @alter_sql := IF(
    @col_exists = 0,
    'ALTER TABLE user_progression ADD COLUMN use_clan_tag TINYINT(1) NOT NULL DEFAULT 0 AFTER profile_clan',
    'SELECT 1'
);

PREPARE stmt_add_clan_tag_preference FROM @alter_sql;
EXECUTE stmt_add_clan_tag_preference;
DEALLOCATE PREPARE stmt_add_clan_tag_preference;

CREATE TABLE IF NOT EXISTS clans (
    name VARCHAR(24) NOT NULL,
    tag VARCHAR(4) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reprend le tag actuellement porté par le fondateur sans activer son usage pour les membres.
INSERT IGNORE INTO clans (name, tag)
SELECT
    up.profile_clan,
    COALESCE(
        NULLIF(MAX(CASE WHEN up.equipped_grade = 'clan_leader' THEN up.profile_tag END), 'JOUE'),
        NULLIF(MAX(CASE WHEN up.equipped_grade <> 'clan_member' THEN up.profile_tag END), 'JOUE'),
        ''
    )
FROM user_progression up
WHERE TRIM(up.profile_clan) <> ''
GROUP BY up.profile_clan;
