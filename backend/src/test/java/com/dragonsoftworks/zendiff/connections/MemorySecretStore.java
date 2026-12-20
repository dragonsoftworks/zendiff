package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.core.SecretStore;
import com.dragonsoftworks.zendiff.core.SecretStoreException;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

/** In-memory SecretStore for tests, with a switch that makes it fail like a locked keychain. */
class MemorySecretStore implements SecretStore {

    final Map<String, String> data = new ConcurrentHashMap<>();
    final AtomicBoolean broken = new AtomicBoolean();

    @Override
    public Optional<String> get(String key) {
        check();
        return Optional.ofNullable(data.get(key));
    }

    @Override
    public void put(String key, String secret) {
        check();
        data.put(key, secret);
    }

    @Override
    public void delete(String key) {
        check();
        data.remove(key);
    }

    private void check() {
        if (broken.get()) {
            throw new SecretStoreException("Keychain locked");
        }
    }
}
