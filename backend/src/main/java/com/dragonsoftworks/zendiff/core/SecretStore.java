package com.dragonsoftworks.zendiff.core;

import java.util.Optional;

/**
 * Secrets of external services, kept in the OS keychain (desktop.md section 5). Never log or return
 * a secret; the API only says whether one is set.
 */
public interface SecretStore {

    Optional<String> get(String key);

    void put(String key, String secret);

    void delete(String key);

    default boolean isSet(String key) {
        return get(key).isPresent();
    }
}
