USE fight_and_draw;

-- La découverte et la validation du trophée (user_achievements) sont deux étapes.
CREATE TABLE IF NOT EXISTS arcade_discoveries (
    user_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (user_id),
    CONSTRAINT arcade_discoveries_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
