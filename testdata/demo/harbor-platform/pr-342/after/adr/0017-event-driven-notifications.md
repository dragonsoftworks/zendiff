# ADR 0017: Event-driven notifications

Status: proposed

## Context

Notifications are sent inline from request handlers. A slow mail provider slows the request.

## Decision

Publish domain events to an outbox table and deliver them from a worker.

```sql
CREATE TABLE outbox (
    id          BIGSERIAL PRIMARY KEY,
    topic       TEXT        NOT NULL,
    payload     JSONB       NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    sent_at     TIMESTAMPTZ
);
```

## Consequences

- At-least-once delivery; consumers must be idempotent
- One more moving part to operate
