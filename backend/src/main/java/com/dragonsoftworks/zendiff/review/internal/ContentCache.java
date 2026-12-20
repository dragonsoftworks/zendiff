package com.dragonsoftworks.zendiff.review.internal;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;

import org.springframework.stereotype.Component;

import java.util.function.Supplier;

/**
 * File bytes by key, bounded by total weight (bytes) and never invalidated: an object id or a
 * commit and path names immutable content.
 */
@Component
public class ContentCache {

    static final long MAX_WEIGHT_BYTES = 64L * 1024 * 1024;

    private final Cache<String, byte[]> cache;

    public ContentCache() {
        this(MAX_WEIGHT_BYTES);
    }

    ContentCache(long maxWeightBytes) {
        this.cache =
                Caffeine.newBuilder()
                        .executor(Runnable::run)
                        .maximumWeight(maxWeightBytes)
                        .weigher((String key, byte[] value) -> value.length + key.length())
                        .build();
    }

    /**
     * The cached bytes for {@code key}, loading and storing them on a miss; failures are not
     * stored.
     */
    public byte[] get(String key, Supplier<byte[]> loader) {
        return cache.get(key, k -> loader.get());
    }
}
