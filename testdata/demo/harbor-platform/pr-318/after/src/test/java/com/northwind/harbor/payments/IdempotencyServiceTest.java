package com.northwind.harbor.payments;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;

class IdempotencyServiceTest {

    private final InMemoryIdempotencyRepository repository = new InMemoryIdempotencyRepository();
    private final Clock clock = Clock.fixed(Instant.parse("2026-01-15T10:00:00Z"), ZoneOffset.UTC);
    private final IdempotencyService service = new IdempotencyService(repository, clock);

    @Test
    void replaysTheStoredResponseForTheSameKeyAndBody() {
        AtomicInteger calls = new AtomicInteger();

        String first = service.execute("key-1", "hash-a", String.class, () -> "captured-" + calls.incrementAndGet());
        String second = service.execute("key-1", "hash-a", String.class, () -> "captured-" + calls.incrementAndGet());

        assertThat(first).isEqualTo("captured-1");
        assertThat(second).isEqualTo("captured-1");
        assertThat(calls).hasValue(1);
    }

    @Test
    void rejectsTheSameKeyWithADifferentBody() {
        service.execute("key-2", "hash-a", String.class, () -> "ok");

        assertThatThrownBy(() -> service.execute("key-2", "hash-b", String.class, () -> "ok"))
                .isInstanceOf(IdempotencyKeyReused.class);
    }

    @Test
    void runsTheActionAgainOnceTheKeyExpired() {
        service.execute("key-3", "hash-a", String.class, () -> "first");
        Clock later = Clock.fixed(Instant.parse("2026-01-17T10:00:00Z"), ZoneOffset.UTC);

        String again = new IdempotencyService(repository, later).execute("key-3", "hash-a", String.class, () -> "second");

        assertThat(again).isEqualTo("second");
    }
}
