package com.northwind.harbor.payments;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.function.Supplier;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Replays the stored response for a repeated {@code Idempotency-Key} and rejects a key that is
 * reused with a different request body.
 */
@Component
class IdempotencyService {

    static final Duration RETENTION = Duration.ofHours(24);

    private final IdempotencyRepository repository;
    private final Clock clock;

    IdempotencyService(IdempotencyRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    <T> T execute(String key, String requestHash, Class<T> type, Supplier<T> action) {
        Optional<IdempotencyRecord> existing = repository.findByKey(key);
        if (existing.isPresent()) {
            IdempotencyRecord record = existing.get();
            if (!record.requestHash().equals(requestHash)) {
                throw new IdempotencyKeyReused(key);
            }
            if (record.expiresAt().isBefore(Instant.now(clock))) {
                repository.delete(record);
            } else {
                return record.responseAs(type);
            }
        }
        T result = action.get();
        repository.save(new IdempotencyRecord(key, requestHash, result, Instant.now(clock).plus(RETENTION)));
        return result;
    }
}
