CREATE TABLE profiles (
    owner_id VARBINARY(64) NOT NULL PRIMARY KEY,
    handle VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    display_name VARCHAR(60) NOT NULL,
    bio VARCHAR(500) NOT NULL,
    location VARCHAR(80) NOT NULL,
    discoverable BOOLEAN NOT NULL DEFAULT FALSE,
    INDEX profiles_discoverable (discoverable, handle),
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);
