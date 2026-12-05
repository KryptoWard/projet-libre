USE fight_and_draw;

SET @column_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'mural_pixels'
      AND COLUMN_NAME = 'version'
);

SET @alter_sql := IF(
    @column_exists = 0,
    'ALTER TABLE mural_pixels ADD COLUMN version BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER strength',
    'SELECT 1'
);

PREPARE stmt_add_pixel_version FROM @alter_sql;
EXECUTE stmt_add_pixel_version;
DEALLOCATE PREPARE stmt_add_pixel_version;

CREATE TABLE IF NOT EXISTS site_staff (
    user_id BIGINT UNSIGNED NOT NULL,
    added_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    CONSTRAINT site_staff_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS moderation_actions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    action_type VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    target_user_id BIGINT UNSIGNED NULL,
    target_username VARCHAR(24) NOT NULL,
    moderator_user_id BIGINT UNSIGNED NULL,
    moderator_username VARCHAR(24) NOT NULL,
    reason VARCHAR(300) NOT NULL,
    expires_at DATETIME NULL,
    reversed_at DATETIME NULL,
    reversed_by BIGINT UNSIGNED NULL,
    reversed_by_username VARCHAR(24) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY moderation_target_history_idx (target_user_id, id),
    KEY moderation_active_bans_idx (action_type, target_user_id, reversed_at, expires_at),
    CONSTRAINT moderation_target_user_fk
        FOREIGN KEY (target_user_id) REFERENCES users (id)
        ON DELETE SET NULL,
    CONSTRAINT moderation_actor_user_fk
        FOREIGN KEY (moderator_user_id) REFERENCES users (id)
        ON DELETE SET NULL,
    CONSTRAINT moderation_reverser_user_fk
        FOREIGN KEY (reversed_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS moderation_pixel_snapshots (
    action_id BIGINT UNSIGNED NOT NULL,
    mural_id BIGINT UNSIGNED NOT NULL,
    x SMALLINT UNSIGNED NOT NULL,
    y SMALLINT UNSIGNED NOT NULL,
    color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    strength TINYINT UNSIGNED NOT NULL,
    placed_at DATETIME NOT NULL,
    cleared_version BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (action_id, mural_id, x, y),
    KEY moderation_snapshot_cell_idx (mural_id, x, y),
    CONSTRAINT moderation_snapshot_action_fk
        FOREIGN KEY (action_id) REFERENCES moderation_actions (id)
        ON DELETE CASCADE,
    CONSTRAINT moderation_snapshot_mural_fk
        FOREIGN KEY (mural_id) REFERENCES murals (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- seuls les trois comptes staff connus sont autorisés à ouvrir la modération.
INSERT IGNORE INTO site_staff (user_id)
SELECT users.id
FROM users
WHERE LOWER(users.username) IN ('kryptoward', 'louis', 'asa');
