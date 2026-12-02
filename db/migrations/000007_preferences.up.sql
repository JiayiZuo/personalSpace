CREATE TABLE user_preferences (
    owner_id VARBINARY(64) NOT NULL PRIMARY KEY,
    theme VARCHAR(12) NOT NULL,
    timezone VARCHAR(100) NOT NULL,
    language VARCHAR(12) NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);
