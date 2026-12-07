USE fight_and_draw;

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
