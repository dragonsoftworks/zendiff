Adds a token bucket per user: **30 uploads/minute**, burst 10.

```yaml
lumen:
  upload:
    rate-limit: 30
    burst: 10
```
