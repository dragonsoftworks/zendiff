package com.dragonsoftworks.zendiff.review.internal;

import com.dragonsoftworks.zendiff.core.CacheNames;
import com.dragonsoftworks.zendiff.shared.provider.ContentKey;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;

import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Component;

/** Reads a file version from the provider, once per {@code cacheKey}: the content is immutable. */
@Component
public class ContentFetcher {

    /** Only {@code cacheKey} names the cache entry; a failed load stores nothing. */
    @Cacheable(cacheNames = CacheNames.FILE_CONTENT, sync = true)
    public byte[] fetch(
            String cacheKey, ProviderSession session, PullRequestRef ref, ContentKey key) {
        return session.provider().content(session.target(), session.secret(), ref, key);
    }
}
