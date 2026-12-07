USE fight_and_draw;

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
