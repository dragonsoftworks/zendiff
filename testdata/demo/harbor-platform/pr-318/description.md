## What

Capturing a payment twice (client retry after a timeout, double click, a flaky mobile network) used to charge the customer twice, because the gateway call is not idempotent on our side.

This adds an `Idempotency-Key` header to `POST /api/payments/{id}/capture`:

- the first request with a key runs and stores its response for **24 hours**
- a repeat with the same key and body replays the stored response
- the same key with a *different* body fails with `422 idempotency_key_reused`

## How it looks to a client

```bash
curl -X POST https://harbor.example/api/payments/pay_91/capture \
  -H 'Idempotency-Key: 6f1c1d5e-3b43-4d26-a6c7-4a5e1d0e2f10' \
  -H 'Content-Type: application/json' \
  -d '{"amount": 4200, "currency": "EUR"}'
```

## Storage

```sql
CREATE TABLE idempotency_keys (
    idempotency_key VARCHAR(255) PRIMARY KEY,
    request_hash    CHAR(64)     NOT NULL,
    response_json   JSONB        NOT NULL,
    expires_at      TIMESTAMPTZ  NOT NULL
);
```

## Not in this PR

1. Cleanup job for expired keys (tracked in [HRB-2291](https://tracker.northwind.example/browse/HRB-2291))
2. Applying the same filter to refunds
3. Metrics

## Test plan

- [x] unit tests for replay, conflict and expiry
- [x] manual retry against the sandbox gateway
- [ ] load test with 200 concurrent captures of the same key
