package com.dragonsoftworks.zendiff.core;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;

class ClientErrorServiceTest {

    private final AtomicReference<Instant> now =
            new AtomicReference<>(Instant.parse("2026-01-01T00:00:00Z"));
    private final Clock clock = new MutableClock(now);
    private final ClientErrorService service = new ClientErrorService(clock);
    private final ClientErrorRequest report =
            new ClientErrorRequest("boom", "Error: boom\n at a", "/a", "1.0.0");

    @Test
    void acceptsUpToTheLimitThenThrottlesWithRetryAfter() {
        for (int i = 0; i < ClientErrorService.MAX_PER_WINDOW; i++) {
            service.report("client", report);
        }
        assertThatThrownBy(() -> service.report("client", report))
                .isInstanceOf(ClientErrorThrottled.class)
                .satisfies(e ->
                        assertThat(((ClientErrorThrottled) e).getRetryAfter().toSeconds())
                                .isPositive());
    }

    @Test
    void otherClientsAndNextWindowAreNotThrottled() {
        for (int i = 0; i < ClientErrorService.MAX_PER_WINDOW; i++) {
            service.report("client", report);
        }
        assertThatCode(() -> service.report("other", report)).doesNotThrowAnyException();
        now.set(now.get().plus(ClientErrorService.WINDOW));
        assertThatCode(() -> service.report("client", report)).doesNotThrowAnyException();
    }

    @Test
    void refusesNewClientWhenMapIsFullOfLiveWindows() {
        for (int i = 0; i < ClientErrorService.MAX_CLIENTS; i++) {
            service.report("client-" + i, report);
        }
        assertThatThrownBy(() -> service.report("overflow", report))
                .isInstanceOf(ClientErrorThrottled.class)
                .satisfies(e ->
                        assertThat(((ClientErrorThrottled) e).getRetryAfter().toSeconds())
                                .isPositive());
        assertThatCode(() -> service.report("client-0", report)).doesNotThrowAnyException();
        now.set(now.get().plus(ClientErrorService.WINDOW));
        assertThatCode(() -> service.report("overflow", report)).doesNotThrowAnyException();
    }

    private static final class MutableClock extends Clock {
        private final AtomicReference<Instant> now;

        MutableClock(AtomicReference<Instant> now) {
            this.now = now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now.get();
        }
    }
}
