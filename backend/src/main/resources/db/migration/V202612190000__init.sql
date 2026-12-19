-- Modulith's event publication registry: columns of spring-modulith-events-jdbc 2.2.0
-- schemas/v2/schema-postgresql.sql in SQLite types (desktop.md section 3; no SQLite script ships).
CREATE TABLE event_publication
(
    id                     CHAR(36)    NOT NULL PRIMARY KEY,
    listener_id            TEXT    NOT NULL,
    event_type             TEXT    NOT NULL,
    serialized_event       TEXT    NOT NULL,
    publication_date       TIMESTAMP NOT NULL,
    completion_date        TIMESTAMP,
    status                 TEXT,
    completion_attempts    INTEGER,
    last_resubmission_date TIMESTAMP
);
CREATE INDEX event_publication_serialized_event_idx ON event_publication (serialized_event);
CREATE INDEX event_publication_by_completion_date_idx ON event_publication (completion_date);

CREATE TABLE setting
(
    id            CHAR(36)      NOT NULL PRIMARY KEY,
    setting_key   TEXT      NOT NULL UNIQUE,
    setting_value TEXT      NOT NULL,
    version       BIGINT    NOT NULL,
    created_at    TIMESTAMP NOT NULL,
    updated_at    TIMESTAMP NOT NULL
);
