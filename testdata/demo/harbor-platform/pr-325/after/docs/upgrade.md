# Upgrade notes

## 2.13

- Java 25 required.
- `harbor.gateway.timeout` is now a duration (`8s`), plain numbers are no longer accepted.

## 2.14

- Spring Boot 4.0.2: no action needed.
- Flyway 11.2: `flyway.clean-disabled` now defaults to `true` outside tests.
