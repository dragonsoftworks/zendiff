package com.northwind.harbor.payments;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "idempotency_keys")
class IdempotencyRecord {

    @Id
    @Column(name = "idempotency_key", length = 255)
    private String key;

    @Column(name = "request_hash", nullable = false, length = 64)
    private String requestHash;

    @Column(name = "response_json", nullable = false, columnDefinition = "jsonb")
    private String responseJson;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    protected IdempotencyRecord() {}

    IdempotencyRecord(String key, String requestHash, Object response, Instant expiresAt) {
        this.key = key;
        this.requestHash = requestHash;
        this.responseJson = Json.write(response);
        this.expiresAt = expiresAt;
    }

    String key() {
        return key;
    }

    String requestHash() {
        return requestHash;
    }

    Instant expiresAt() {
        return expiresAt;
    }

    <T> T responseAs(Class<T> type) {
        return Json.read(responseJson, type);
    }
}
