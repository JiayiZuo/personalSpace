CREATE TABLE users (
    id VARBINARY(64) PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
);

ALTER TABLE calendar_subscriptions
    ADD FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE;

CREATE TABLE records (
    id CHAR(32) CHARACTER SET ascii PRIMARY KEY,
    owner_id VARBINARY(64) NOT NULL,
    kind VARCHAR(24) NOT NULL,
    title VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    record_date DATE NULL,
    properties JSON NOT NULL,
    version INT NOT NULL DEFAULT 1,
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    deleted_at TIMESTAMP(6) NULL,
    INDEX records_owner_kind (owner_id, kind, deleted_at, record_date),
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);
