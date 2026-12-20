CREATE TABLE connection
(
    id            CHAR(36)  NOT NULL PRIMARY KEY,
    name          TEXT      NOT NULL,
    provider_kind TEXT      NOT NULL,
    server_url    TEXT      NOT NULL,
    project       TEXT      NOT NULL,
    active        BOOLEAN   NOT NULL,
    version       BIGINT    NOT NULL,
    created_at    TIMESTAMP NOT NULL,
    updated_at    TIMESTAMP NOT NULL
);
