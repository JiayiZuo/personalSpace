CREATE TABLE climb_attachments (
    id CHAR(32) CHARACTER SET ascii PRIMARY KEY,
    record_id CHAR(32) CHARACTER SET ascii NOT NULL,
    filename VARCHAR(255) NOT NULL,
    media_type VARCHAR(100) CHARACTER SET ascii NOT NULL,
    byte_size INT NOT NULL,
    file_data MEDIUMBLOB NOT NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    INDEX climb_attachments_record (record_id, created_at),
    FOREIGN KEY (record_id) REFERENCES records(id) ON DELETE CASCADE
);
