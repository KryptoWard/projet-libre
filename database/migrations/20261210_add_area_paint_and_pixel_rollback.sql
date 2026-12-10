USE fight_and_draw;

ALTER TABLE mural_pixels
    ADD COLUMN last_history_id BIGINT UNSIGNED NULL AFTER user_id,
    ADD KEY mural_pixels_history_idx (last_history_id);

CREATE TABLE IF NOT EXISTS mural_pixel_history (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    actor_user_id BIGINT UNSIGNED NOT NULL,
    action_type VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'placement',
    batch_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    mural_id BIGINT UNSIGNED NOT NULL,
    x SMALLINT UNSIGNED NOT NULL,
    y SMALLINT UNSIGNED NOT NULL,
    previous_history_id BIGINT UNSIGNED NULL,
    previous_color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#ffffff',
    previous_strength TINYINT UNSIGNED NOT NULL DEFAULT 1,
    previous_user_id BIGINT UNSIGNED NULL,
    previous_placed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY mural_pixel_history_actor_time_idx (actor_user_id, created_at, mural_id),
    KEY mural_pixel_history_cell_idx (mural_id, x, y, id),
    CONSTRAINT mural_pixel_history_mural_fk
        FOREIGN KEY (mural_id) REFERENCES murals (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE moderation_pixel_snapshots
    ADD COLUMN user_id BIGINT UNSIGNED NULL AFTER strength,
    ADD COLUMN last_history_id BIGINT UNSIGNED NULL AFTER placed_at,
    ADD COLUMN rollback_color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER cleared_version,
    ADD COLUMN rollback_strength TINYINT UNSIGNED NULL AFTER rollback_color,
    ADD COLUMN rollback_user_id BIGINT UNSIGNED NULL AFTER rollback_strength,
    ADD COLUMN rollback_placed_at DATETIME NULL AFTER rollback_user_id,
    ADD COLUMN rollback_history_id BIGINT UNSIGNED NULL AFTER rollback_placed_at;
