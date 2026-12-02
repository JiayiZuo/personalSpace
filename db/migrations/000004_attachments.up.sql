CREATE TABLE attachments (
    id CHAR(32) CHARACTER SET ascii PRIMARY KEY,
    record_id CHAR(32) CHARACTER SET ascii NOT NULL,
    filename VARCHAR(255) NOT NULL,
    media_type VARCHAR(80) NOT NULL,
    INDEX attachments_record (record_id),
    FOREIGN KEY (record_id) REFERENCES records(id) ON DELETE CASCADE
);
