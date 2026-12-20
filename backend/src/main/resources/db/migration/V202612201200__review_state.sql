CREATE TABLE viewed_mark
(
    id              CHAR(36)  NOT NULL PRIMARY KEY,
    connection_id   CHAR(36)  NOT NULL REFERENCES connection (id) ON DELETE CASCADE,
    repository_id   TEXT      NOT NULL,
    pull_request_id BIGINT    NOT NULL,
    path            TEXT      NOT NULL,
    object_id       TEXT      NOT NULL,
    version         BIGINT    NOT NULL,
    created_at      TIMESTAMP NOT NULL,
    updated_at      TIMESTAMP NOT NULL
);

CREATE UNIQUE INDEX uq_viewed_mark ON viewed_mark (connection_id, repository_id, pull_request_id, path);

CREATE TABLE review_draft
(
    id              CHAR(36)  NOT NULL PRIMARY KEY,
    connection_id   CHAR(36)  NOT NULL REFERENCES connection (id) ON DELETE CASCADE,
    repository_id   TEXT      NOT NULL,
    pull_request_id BIGINT    NOT NULL,
    draft_key       TEXT      NOT NULL,
    body            TEXT      NOT NULL,
    version         BIGINT    NOT NULL,
    created_at      TIMESTAMP NOT NULL,
    updated_at      TIMESTAMP NOT NULL
);

CREATE UNIQUE INDEX uq_review_draft ON review_draft (connection_id, repository_id, pull_request_id, draft_key);
