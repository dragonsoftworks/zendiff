package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.core.CacheNames;

import org.junit.jupiter.api.Test;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.interceptor.KeyGenerator;

import java.util.concurrent.atomic.AtomicInteger;

class CacheConfigTest {

    private final CacheManager manager = new CacheConfig().cacheManager();

    @Test
    void unknownCacheNameIsNotCreatedOnFirstUse() {
        assertThat(manager.getCache("nope")).isNull();
        assertThat(manager.getCacheNames()).containsExactly(CacheNames.FILE_CONTENT);
    }

    @Test
    void loadsOnceThenServesFromCache() {
        Cache cache = manager.getCache(CacheNames.FILE_CONTENT);
        var loads = new AtomicInteger();

        byte[] first =
                cache.get(
                        "k",
                        () -> new byte[] {Integer.valueOf(loads.incrementAndGet()).byteValue()});
        byte[] second =
                cache.get(
                        "k",
                        () -> new byte[] {Integer.valueOf(loads.incrementAndGet()).byteValue()});

        assertThat(second).isSameAs(first);
        assertThat(loads).hasValue(1);
    }

    @Test
    void isBoundedByWeight() {
        Cache cache = manager.getCache(CacheNames.FILE_CONTENT);
        int chunk = 8 * 1024 * 1024;
        for (int i = 0; i < 20; i++) {
            cache.get("key" + i, () -> new byte[chunk]);
        }
        var loads = new AtomicInteger();

        cache.get("key0", () -> new byte[loads.incrementAndGet()]);

        assertThat(loads).hasValue(1);
    }

    @Test
    void keyIsTheFirstArgument() {
        KeyGenerator generator = new CacheConfig().keyGenerator();

        assertThat(generator.generate(this, null, "k", new Object())).isEqualTo("k");
    }
}
