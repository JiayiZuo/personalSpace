CREATE TABLE profile_images (
    owner_id VARBINARY(64) NOT NULL,
    slot VARCHAR(8) CHARACTER SET ascii NOT NULL,
    media_type VARCHAR(20) CHARACTER SET ascii NOT NULL,
    image_data MEDIUMBLOB NOT NULL,
    PRIMARY KEY (owner_id, slot),
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);
