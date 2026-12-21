# Payments

## Capture

`POST /api/payments/{id}/capture` captures an authorised payment at the gateway.

| Field      | Type    | Notes                          |
|------------|---------|--------------------------------|
| `amount`   | integer | Minor units, at most the authorised amount |
| `currency` | string  | ISO 4217                       |

Send an `Idempotency-Key` header (any unique string up to 255 characters). A retry with the same key and body returns the first response; the same key with a different body is rejected with `422`.

Captures cannot be undone; use a refund instead.

## Void

`POST /api/payments/{id}/void` releases an authorisation that was not captured.
