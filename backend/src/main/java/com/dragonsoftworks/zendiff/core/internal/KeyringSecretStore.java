package com.dragonsoftworks.zendiff.core.internal;

import com.dragonsoftworks.zendiff.core.SecretStore;
import com.github.javakeyring.BackendNotSupportedException;
import com.github.javakeyring.Keyring;
import com.github.javakeyring.PasswordAccessException;

import lombok.extern.slf4j.Slf4j;

import org.springframework.stereotype.Component;

import java.util.Optional;

/** SecretStore over the OS keychain through java-keyring (desktop.md section 5). */
@Slf4j
@Component
class KeyringSecretStore implements SecretStore {

    static final String SERVICE = "zendiff";

    @Override
    public Optional<String> get(String key) {
        return withKeyring(keyring -> {
            try {
                return Optional.ofNullable(keyring.getPassword(SERVICE, key));
            } catch (PasswordAccessException e) {
                return Optional.empty();
            }
        });
    }

    @Override
    public void put(String key, String secret) {
        withKeyring(keyring -> {
            try {
                keyring.setPassword(SERVICE, key, secret);
                return null;
            } catch (PasswordAccessException e) {
                throw new IllegalStateException("Keychain write failed", e);
            }
        });
    }

    @Override
    public void delete(String key) {
        withKeyring(keyring -> {
            try {
                keyring.deletePassword(SERVICE, key);
            } catch (PasswordAccessException e) {
                log.debug("No secret to delete for {}", key);
            }
            return null;
        });
    }

    private static <T> T withKeyring(KeyringCall<T> call) {
        Keyring keyring;
        try {
            keyring = Keyring.create();
        } catch (BackendNotSupportedException e) {
            throw new IllegalStateException("No OS keychain available", e);
        }
        try {
            return call.apply(keyring);
        } finally {
            close(keyring);
        }
    }

    private static void close(Keyring keyring) {
        try {
            keyring.close();
        } catch (Exception e) { // NOPMD: Keyring.close() declares Exception
            log.warn("Closing the keychain failed", e);
        }
    }

    @FunctionalInterface
    private interface KeyringCall<T> {
        T apply(Keyring keyring);
    }
}
