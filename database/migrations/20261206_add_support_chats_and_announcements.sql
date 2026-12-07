USE fight_and_draw;

DROP TABLE IF EXISTS contact_messages;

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
