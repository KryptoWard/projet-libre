USE fight_and_draw;

SET @forest_schedule_column := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'murals'
      AND COLUMN_NAME = 'opens_at_utc'
);

SET @forest_schedule_sql := IF(
    @forest_schedule_column = 0,
    'ALTER TABLE murals ADD COLUMN opens_at_utc DATETIME NULL DEFAULT NULL AFTER is_open',
    'SELECT 1'
);

PREPARE stmt_forest_schedule FROM @forest_schedule_sql;
EXECUTE stmt_forest_schedule;
DEALLOCATE PREPARE stmt_forest_schedule;

-- 6 décembre 2026 à 18 h, heure de l’Est (UTC−05:00).
INSERT IGNORE INTO murals (slug, name, width, height, is_open, opens_at_utc)
VALUES ('forest', 'La Clairière des lucioles', 100, 100, 1, '2026-12-06 23:00:00');

UPDATE murals
SET opens_at_utc = '2026-12-06 23:00:00'
WHERE slug = 'forest' AND opens_at_utc IS NULL;

-- l'horaire bloque les poses avant l'ouverture, sans fermer la fresque en base.
UPDATE murals
SET is_open = 1
WHERE slug = 'forest' AND opens_at_utc = '2026-12-06 23:00:00';
