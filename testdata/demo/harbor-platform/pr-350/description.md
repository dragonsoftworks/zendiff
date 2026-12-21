## Cache layer for the product catalog

The catalog endpoint is 80% of our read traffic and every request hits Postgres. This puts a Redis cache in front of `find(sku)`.

**Numbers from staging** (p95, 200 rps):

| | before | after |
|--|--|--|
| `GET /api/catalog/{sku}` | 118 ms | 9 ms |
| DB CPU | 62% | 21% |

### Behaviour

1. Read-through on `find`, TTL 5 minutes.
2. `update` evicts the SKU.
3. If Redis is down, requests fall back to the database (timeout 200 ms).

```yaml
harbor:
  catalog:
    cache:
      enabled: true
      ttl: 5m
```

Warm-up after deploy:

```bash
./scripts/warm-cache.sh https://harbor.northwind.example
```

A one-line example of a long cache key, to check horizontal scrolling in the description: `catalog:v2:tenant=northwind-production-eu-west-1:locale=en-GB:currency=EUR:channel=web:sku=HB-ONBOARDING-KIT-2026-LARGE-BLUE`.
