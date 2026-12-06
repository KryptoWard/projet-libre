USE fight_and_draw;

-- les horaires sont en utc pour rester identiques sur les deux sites.
SET @opens_at_column := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'murals'
      AND COLUMN_NAME = 'opens_at_utc'
);

SET @opens_at_sql := IF(
    @opens_at_column = 0,
    'ALTER TABLE murals ADD COLUMN opens_at_utc DATETIME NULL DEFAULT NULL AFTER is_open',
    'SELECT 1'
);

PREPARE stmt_opens_at FROM @opens_at_sql;
EXECUTE stmt_opens_at;
DEALLOCATE PREPARE stmt_opens_at;

SET @closes_at_column := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'murals'
      AND COLUMN_NAME = 'closes_at_utc'
);

SET @closes_at_sql := IF(
    @closes_at_column = 0,
    'ALTER TABLE murals ADD COLUMN closes_at_utc DATETIME NULL DEFAULT NULL AFTER opens_at_utc',
    'SELECT 1'
);

PREPARE stmt_closes_at FROM @closes_at_sql;
EXECUTE stmt_closes_at;
DEALLOCATE PREPARE stmt_closes_at;

-- l'historique garde le délai entre deux largages et empêche de réclamer une bombe deux fois.
CREATE TABLE IF NOT EXISTS mural_pickups (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    mural_id BIGINT UNSIGNED NOT NULL,
    x SMALLINT UNSIGNED NOT NULL,
    y SMALLINT UNSIGNED NOT NULL,
    reward_pixels SMALLINT UNSIGNED NOT NULL DEFAULT 5,
    created_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    claimed_by BIGINT UNSIGNED NULL,
    claimed_at DATETIME NULL,
    PRIMARY KEY (id),
    KEY mural_pickups_mural_created_idx (mural_id, created_at),
    KEY mural_pickups_active_idx (mural_id, expires_at, claimed_at),
    CONSTRAINT mural_pickups_mural_fk
        FOREIGN KEY (mural_id) REFERENCES murals (id)
        ON DELETE CASCADE,
    CONSTRAINT mural_pickups_user_fk
        FOREIGN KEY (claimed_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO murals (slug, name, width, height, is_open, opens_at_utc, closes_at_utc)
VALUES ('forest', 'La Clairière des lucioles', 100, 100, 1, '2026-12-06 23:00:00', '2026-12-13 23:00:00');

UPDATE murals
SET name = 'La Clairière des lucioles',
    width = 100,
    height = 100,
    is_open = 1,
    opens_at_utc = '2026-12-06 23:00:00',
    closes_at_utc = '2026-12-13 23:00:00'
WHERE slug = 'forest';

INSERT IGNORE INTO murals (slug, name, width, height, is_open, opens_at_utc, closes_at_utc)
VALUES ('traversee-aventureuse', 'Traversée aventureuse', 400, 300, 1, '2026-12-06 20:00:00', '2026-12-13 20:00:00');

UPDATE murals
SET name = 'Traversée aventureuse',
    width = 400,
    height = 300,
    is_open = 1,
    opens_at_utc = '2026-12-06 20:00:00',
    closes_at_utc = '2026-12-13 20:00:00'
WHERE slug = 'traversee-aventureuse';
