CREATE DATABASE IF NOT EXISTS fight_and_draw
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE fight_and_draw;

CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    username VARCHAR(24) NOT NULL,
    email VARCHAR(254) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    email_verified_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY users_username_unique (username),
    UNIQUE KEY users_email_unique (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY email_tokens_hash_unique (token_hash),
    KEY email_tokens_user_idx (user_id),
    CONSTRAINT email_tokens_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_sessions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY user_sessions_token_unique (token_hash),
    KEY user_sessions_user_expires_idx (user_id, expires_at),
    CONSTRAINT user_sessions_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- seul le hash du jeton est conservé pour limiter l'impact d'une fuite de base.
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY password_reset_tokens_hash_unique (token_hash),
    KEY password_reset_tokens_user_idx (user_id),
    CONSTRAINT password_reset_tokens_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS murals (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    slug VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(80) NOT NULL,
    width SMALLINT UNSIGNED NOT NULL,
    height SMALLINT UNSIGNED NOT NULL,
    is_open TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    opens_at_utc DATETIME NULL DEFAULT NULL,
    closes_at_utc DATETIME NULL DEFAULT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY murals_slug_unique (slug),
    CONSTRAINT murals_width_positive CHECK (width > 0),
    CONSTRAINT murals_height_positive CHECK (height > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO murals (slug, name, width, height, is_open)
VALUES ('main', 'Fresque principale', 500, 240, 1);

INSERT IGNORE INTO murals (slug, name, width, height, is_open, opens_at_utc, closes_at_utc)
VALUES ('forest', 'La Clairière des lucioles', 100, 100, 1, '2026-12-06 23:00:00', '2026-12-13 23:00:00');

INSERT IGNORE INTO murals (slug, name, width, height, is_open, opens_at_utc, closes_at_utc)
VALUES ('traversee-aventureuse', 'Traversée aventureuse', 400, 300, 1, '2026-12-06 20:00:00', '2026-12-13 20:00:00');

-- chaque ligne garde la couleur et l'auteur de la dernière pose sur une case.
CREATE TABLE IF NOT EXISTS mural_pixels (
    mural_id BIGINT UNSIGNED NOT NULL,
    x SMALLINT UNSIGNED NOT NULL,
    y SMALLINT UNSIGNED NOT NULL,
    color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    strength TINYINT UNSIGNED NOT NULL DEFAULT 1,
    version BIGINT UNSIGNED NOT NULL DEFAULT 0,
    user_id BIGINT UNSIGNED NULL,
    last_history_id BIGINT UNSIGNED NULL,
    placed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (mural_id, x, y),
    KEY mural_pixels_user_idx (user_id),
    KEY mural_pixels_history_idx (last_history_id),
    CONSTRAINT mural_pixels_mural_fk
        FOREIGN KEY (mural_id) REFERENCES murals (id)
        ON DELETE CASCADE,
    CONSTRAINT mural_pixels_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS user_progression (
    user_id BIGINT UNSIGNED NOT NULL,
    coins INT UNSIGNED NOT NULL DEFAULT 250,
    pixel_stock INT UNSIGNED NOT NULL DEFAULT 5,
    unlimited_pixels_until DATETIME NULL,
    stock_updated_ms BIGINT UNSIGNED NOT NULL,
    pixels_placed_total INT UNSIGNED NOT NULL DEFAULT 0,
    regen_level TINYINT UNSIGNED NOT NULL DEFAULT 0,
    solidify_level TINYINT UNSIGNED NOT NULL DEFAULT 0,
    stock_level TINYINT UNSIGNED NOT NULL DEFAULT 0,
    profile_tag VARCHAR(4) NOT NULL DEFAULT 'JOUE',
    profile_clan VARCHAR(24) NOT NULL DEFAULT '',
    use_clan_tag TINYINT(1) NOT NULL DEFAULT 0,
    equipped_grade VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'member',
    equipped_emblem_color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    equipped_tag_color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    equipped_name_color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    equipped_quote VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    equipped_cursor VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    equipped_sound VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    CONSTRAINT user_progression_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS clans (
    name VARCHAR(24) NOT NULL,
    tag VARCHAR(4) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (name)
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

CREATE TABLE IF NOT EXISTS user_achievements (
    user_id BIGINT UNSIGNED NOT NULL,
    achievement_id VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    claimed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, achievement_id),
    CONSTRAINT user_achievements_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS arcade_discoveries (
    user_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (user_id),
    CONSTRAINT arcade_discoveries_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS treasure_chest_claims (
    user_id BIGINT UNSIGNED NOT NULL,
    chest_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    reward_coins TINYINT UNSIGNED NOT NULL,
    claimed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (user_id, chest_id),
    CONSTRAINT treasure_chest_claims_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT treasure_chest_claims_reward_check
        CHECK (reward_coins IN (5, 10))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- chaque message est lié à un clan et au compte qui l'a écrit.
CREATE TABLE IF NOT EXISTS clan_messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    clan_name VARCHAR(24) NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    message VARCHAR(500) NOT NULL,
    created_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    KEY clan_messages_history_idx (clan_name, id),
    CONSTRAINT clan_messages_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    user_id BIGINT UNSIGNED NULL,
    placed_at DATETIME NOT NULL,
    last_history_id BIGINT UNSIGNED NULL,
    cleared_version BIGINT UNSIGNED NOT NULL,
    rollback_color VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
    rollback_strength TINYINT UNSIGNED NULL,
    rollback_user_id BIGINT UNSIGNED NULL,
    rollback_placed_at DATETIME NULL,
    rollback_history_id BIGINT UNSIGNED NULL,
    PRIMARY KEY (action_id, mural_id, x, y),
    KEY moderation_snapshot_cell_idx (mural_id, x, y),
    CONSTRAINT moderation_snapshot_action_fk
        FOREIGN KEY (action_id) REFERENCES moderation_actions (id)
        ON DELETE CASCADE,
    CONSTRAINT moderation_snapshot_mural_fk
        FOREIGN KEY (mural_id) REFERENCES murals (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS private_rooms (
    mural_id BIGINT UNSIGNED NOT NULL,
    owner_id BIGINT UNSIGNED NULL,
    invite_code CHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    PRIMARY KEY (mural_id),
    UNIQUE KEY private_rooms_invite_unique (invite_code),
    CONSTRAINT private_rooms_mural_fk FOREIGN KEY (mural_id) REFERENCES murals (id) ON DELETE CASCADE,
    CONSTRAINT private_rooms_owner_fk FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS private_room_members (
    mural_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (mural_id, user_id),
    KEY private_room_members_user_idx (user_id, mural_id),
    CONSTRAINT private_room_members_room_fk FOREIGN KEY (mural_id) REFERENCES private_rooms (mural_id) ON DELETE CASCADE,
    CONSTRAINT private_room_members_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS private_room_creation_codes (
    code CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    purchase_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    used_at DATETIME NULL,
    mural_id BIGINT UNSIGNED NULL,
    PRIMARY KEY (code),
    UNIQUE KEY private_room_code_purchase_unique (user_id, purchase_id),
    KEY private_room_code_user_used_idx (user_id, used_at),
    CONSTRAINT private_room_codes_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT private_room_codes_room_fk FOREIGN KEY (mural_id) REFERENCES private_rooms (mural_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS support_threads (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    topic VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    coords VARCHAR(40) NULL,
    status VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'open',
    last_sender_role VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'user',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    closed_by BIGINT UNSIGNED NULL,
    closed_by_username VARCHAR(24) NULL,
    closed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY support_threads_user_idx (user_id, updated_at, id),
    KEY support_threads_status_idx (status, updated_at, id),
    CONSTRAINT support_threads_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT support_threads_closer_fk
        FOREIGN KEY (closed_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS support_messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    thread_id BIGINT UNSIGNED NOT NULL,
    sender_id BIGINT UNSIGNED NULL,
    sender_username VARCHAR(24) NOT NULL,
    is_staff TINYINT(1) NOT NULL DEFAULT 0,
    message VARCHAR(1200) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY support_messages_thread_idx (thread_id, id),
    CONSTRAINT support_messages_thread_fk
        FOREIGN KEY (thread_id) REFERENCES support_threads (id)
        ON DELETE CASCADE,
    CONSTRAINT support_messages_sender_fk
        FOREIGN KEY (sender_id) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NULL,
    username VARCHAR(24) NOT NULL,
    message VARCHAR(800) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT staff_messages_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_announcements (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    title VARCHAR(120) NOT NULL,
    category VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'update',
    body VARCHAR(1500) NOT NULL,
    link_url VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    link_label VARCHAR(40) NULL,
    is_featured TINYINT(1) NOT NULL DEFAULT 0,
    author_id BIGINT UNSIGNED NULL,
    author_username VARCHAR(24) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY site_announcements_category_idx (category, id),
    CONSTRAINT site_announcements_author_fk
        FOREIGN KEY (author_id) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
