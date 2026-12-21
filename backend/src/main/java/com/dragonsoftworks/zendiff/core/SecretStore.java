package com.dragonsoftworks.zendiff.core;

import java.util.Optional;

/**
 * Secrets of external services, kept in the OS keychain (desktop.md section 5). Never log or return
 * a secret; the API only says whether one is set.
 */
public interface SecretStore {

    /** The secret stored under {@code key}, or empty when none is set. */
    Optional<String> get(String key);

    /** Stores {@code secret} under {@code key}, replacing any earlier value. */
    void put(String key, String secret);

    /** Removes the secret under {@code key}; nothing happens when none is set. */
    void delete(String key);

    /** Whether a secret is stored under {@code key}; never reads it out. */
    default boolean isSet(String key) {
        return get(key).isPresent();
    }
}
