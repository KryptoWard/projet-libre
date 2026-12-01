CREATE TABLE IF NOT EXISTS murals (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    slug VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(80) NOT NULL,
    width SMALLINT UNSIGNED NOT NULL,
    height SMALLINT UNSIGNED NOT NULL,
    is_open TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY murals_slug_unique (slug),
    CONSTRAINT murals_width_positive CHECK (width > 0),
    CONSTRAINT murals_height_positive CHECK (height > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO murals (slug, name, width, height, is_open)
VALUES ('main', 'Fresque principale', 250, 120, 1);

CREATE TABLE IF NOT EXISTS mural_pixels (
    mural_id BIGINT UNSIGNED NOT NULL,
    x SMALLINT UNSIGNED NOT NULL,
    y SMALLINT UNSIGNED NOT NULL,
    color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    user_id BIGINT UNSIGNED NULL,
    placed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (mural_id, x, y),
    KEY mural_pixels_user_idx (user_id),
    CONSTRAINT mural_pixels_mural_fk
        FOREIGN KEY (mural_id) REFERENCES murals (id)
        ON DELETE CASCADE,
    CONSTRAINT mural_pixels_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
