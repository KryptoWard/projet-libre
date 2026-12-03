USE fight_and_draw;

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
