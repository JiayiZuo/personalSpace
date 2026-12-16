CREATE TABLE google_calendar_connections (
    owner_id VARBINARY(64) NOT NULL PRIMARY KEY,
    refresh_token BLOB NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);
