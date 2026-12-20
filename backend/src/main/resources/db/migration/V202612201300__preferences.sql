CREATE TABLE preferences
(
    id         CHAR(36)    NOT NULL PRIMARY KEY,
    theme      VARCHAR(16) NOT NULL,
    version    BIGINT      NOT NULL,
    created_at TIMESTAMP   NOT NULL,
    updated_at TIMESTAMP   NOT NULL
);
