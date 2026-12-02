CREATE TABLE calendar_subscriptions (
    owner_id VARBINARY(64) NOT NULL PRIMARY KEY,
    token_digest BINARY(32) NOT NULL UNIQUE,
    include_titles BOOLEAN NOT NULL DEFAULT FALSE
);
