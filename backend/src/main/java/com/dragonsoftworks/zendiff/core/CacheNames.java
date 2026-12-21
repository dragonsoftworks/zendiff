package com.dragonsoftworks.zendiff.core;

/** Names of the caches {@code core} registers; a {@code @Cacheable} names one of these. */
public final class CacheNames {

    /** File bytes by connection and object id or commit and path, bounded by weight. */
    public static final String FILE_CONTENT = "fileContent";

    private CacheNames() {}
}
