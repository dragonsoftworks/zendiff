package com.dragonsoftworks.zendiff.core.internal;

import com.dragonsoftworks.zendiff.core.CacheNames;
import com.github.benmanes.caffeine.cache.Caffeine;

import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.cache.interceptor.KeyGenerator;
import org.springframework.cache.interceptor.SimpleKey;
import org.springframework.cache.transaction.TransactionAwareCacheManagerProxy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

/** The one place caches are built: each by name, bounded, none created on first use. */
@Configuration
@EnableCaching
class CacheConfig {

    // File versions are immutable by object id or commit and path, so they never expire; the
    // weight (bytes) bounds them.
    static final long FILE_CONTENT_MAX_WEIGHT_BYTES = 64L * 1024 * 1024;

    @Bean
    CacheManager cacheManager() {
        var manager = new CaffeineCacheManager();
        manager.setAllowNullValues(false);
        manager.registerCustomCache(
                CacheNames.FILE_CONTENT,
                Caffeine.newBuilder()
                        .executor(Runnable::run)
                        .maximumWeight(FILE_CONTENT_MAX_WEIGHT_BYTES)
                        .<Object, Object>weigher((key, value) ->
                                (value instanceof byte[] bytes ? bytes.length : 1)
                                        + key.toString().length())
                        .build());
        manager.setCacheNames(List.of());
        return new TransactionAwareCacheManagerProxy(manager);
    }

    /**
     * The first argument is the key; the other arguments only feed the loader on a miss, so they
     * are never retained by the cache.
     */
    @Bean
    KeyGenerator keyGenerator() {
        return (target, method, params) -> params.length == 0 ? SimpleKey.EMPTY : params[0];
    }
}
