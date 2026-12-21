-- Idempotency keys for payment capture (retention: 24h, cleaned by IdempotencyCleanupJob).
CREATE TABLE idempotency_keys (
    idempotency_key  VARCHAR(255)  PRIMARY KEY,
    request_hash     CHAR(64)      NOT NULL,
    response_json    JSONB         NOT NULL,
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
    expires_at       TIMESTAMPTZ   NOT NULL
);

CREATE INDEX idx_idempotency_keys_expires_at ON idempotency_keys (expires_at);

COMMENT ON COLUMN idempotency_keys.request_hash IS 'SHA-256 of the canonical request body, hex encoded; a different hash for the same key is rejected with 422';
