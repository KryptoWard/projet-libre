USE fight_and_draw;

CREATE TABLE IF NOT EXISTS achievement_reward_migrations (
    migration_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    credited_users INT UNSIGNED NOT NULL DEFAULT 0,
    applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (migration_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- les anciennes réclamations n'avaient pas de récompense. le marqueur empêche un second versement.
START TRANSACTION;
INSERT IGNORE INTO achievement_reward_migrations (migration_id)
VALUES ('20261207_unique_arcade_reward');
SET @nouvelle_migration_arcade = ROW_COUNT();

UPDATE user_progression AS progression
INNER JOIN user_achievements AS trophee
    ON trophee.user_id = progression.user_id
SET progression.coins = progression.coins + 10
WHERE trophee.achievement_id = 'unique_arcade'
    AND @nouvelle_migration_arcade = 1;
SET @joueurs_creditees_arcade = ROW_COUNT();

UPDATE achievement_reward_migrations
SET credited_users = @joueurs_creditees_arcade,
    applied_at = CURRENT_TIMESTAMP
WHERE migration_id = '20261207_unique_arcade_reward'
    AND @nouvelle_migration_arcade = 1;

COMMIT;
SELECT @joueurs_creditees_arcade AS anciennes_reclamations_creditees;
