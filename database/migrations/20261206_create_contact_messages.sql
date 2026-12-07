USE fight_and_draw;

CREATE TABLE IF NOT EXISTS contact_messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NULL,
    topic VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    username VARCHAR(24) NULL,
    email VARCHAR(254) NOT NULL,
    coords VARCHAR(40) NULL,
    message VARCHAR(1200) NOT NULL,
    status VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'open',
    mail_sent TINYINT(1) NOT NULL DEFAULT 0,
    handled_by BIGINT UNSIGNED NULL,
    handled_by_username VARCHAR(24) NULL,
    handled_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY contact_messages_status_idx (status, id),
    CONSTRAINT contact_messages_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE SET NULL,
    CONSTRAINT contact_messages_handler_fk
        FOREIGN KEY (handled_by) REFERENCES users (id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

