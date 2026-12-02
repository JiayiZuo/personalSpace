CREATE TABLE outbox_events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    owner_id VARBINARY(64) NOT NULL,
    record_id CHAR(32) CHARACTER SET ascii NOT NULL,
    kind VARCHAR(24) NOT NULL,
    operation VARCHAR(16) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    published_at TIMESTAMP(6) NULL,
    INDEX outbox_pending (published_at, id)
);

CREATE TRIGGER records_outbox_insert AFTER INSERT ON records FOR EACH ROW
    INSERT INTO outbox_events (owner_id, record_id, kind, operation)
    VALUES (NEW.owner_id, NEW.id, NEW.kind, 'created');

CREATE TRIGGER records_outbox_update AFTER UPDATE ON records FOR EACH ROW
    INSERT INTO outbox_events (owner_id, record_id, kind, operation)
    VALUES (NEW.owner_id, NEW.id, NEW.kind, CASE
        WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN 'deleted'
        WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN 'restored'
        ELSE 'updated' END);
