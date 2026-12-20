package com.dragonsoftworks.zendiff.review.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

import java.util.concurrent.atomic.AtomicInteger;

class ContentCacheTest {

    @Test
    void loadsOnceThenServesFromCache() {
        var cache = new ContentCache();
        var loads = new AtomicInteger();

        byte[] first = cache.get("k", () -> new byte[] {(byte) loads.incrementAndGet()});
        byte[] second = cache.get("k", () -> new byte[] {(byte) loads.incrementAndGet()});

        assertThat(second).isSameAs(first);
        assertThat(loads).hasValue(1);
    }

    @Test
    void failedLoadIsNotStored() {
        var cache = new ContentCache();

        assertThatThrownBy(() ->
                        cache.get(
                                "k",
                                () -> {
                                    throw new IllegalStateException("boom");
                                }))
                .isInstanceOf(IllegalStateException.class);

        assertThat(cache.get("k", () -> new byte[] {1})).containsExactly(1);
    }

    @Test
    void boundedByWeight() {
        var cache = new ContentCache(1000);
        var loads = new AtomicInteger();
        for (int i = 0; i < 50; i++) {
            cache.get("key" + i, () -> new byte[400]);
        }

        cache.get("key0", () -> new byte[loads.incrementAndGet()]);

        assertThat(loads).hasValue(1);
    }
}
