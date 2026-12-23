package com.dragonsoftworks.zendiff.core.internal;

import com.dragonsoftworks.zendiff.core.SecretStore;
import com.dragonsoftworks.zendiff.core.SecretStoreException;
import com.github.javakeyring.BackendNotSupportedException;
import com.github.javakeyring.Keyring;
import com.github.javakeyring.PasswordAccessException;

import jakarta.annotation.PreDestroy;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.function.Function;

/** SecretStore over the OS keychain through java-keyring (desktop.md section 5). */
@Slf4j
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class KeyringSecretStore implements SecretStore {

    /** Opens the OS keychain; a seam so tests can inject a fake. */
    @FunctionalInterface
    interface KeyringFactory {
        Keyring create() throws BackendNotSupportedException;
    }

    private final KeyringFactory factory;

    /** The keychain service name: the app's identity comes from {@code spring.application.name}. */
    private final Environment environment;

    private Keyring keyring;

    private String service() {
        return environment.getRequiredProperty("spring.application.name");
    }

    /** Windows Credential Manager: ERROR_NOT_FOUND (1168) for a missing entry. */
    private static final String WINDOWS_NOT_FOUND = "error code 1168";

    /**
     * java-keyring has no error type for a missing entry. These are the exact messages its backends
     * throw for "no such entry" (KWallet, Secret Service and modern macOS, legacy macOS); Windows
     * reports an error code (above). Every other failure is a real error.
     */
    private static final List<String> NOT_FOUND_PREFIXES =
            List.of(
                    "password not found",
                    "password is not in wallet",
                    "no stored credentials match",
                    "the specified item could not be found in the keychain");

    @Override
    public Optional<String> get(String key) {
        return withKeyring(keyring -> {
            try {
                return Optional.ofNullable(keyring.getPassword(service(), key));
            } catch (PasswordAccessException e) {
                if (isNotFound(e)) {
                    return Optional.empty();
                }
                throw new SecretStoreException("Keychain read failed", e);
            }
        });
    }

    /** Only "no such entry" reads as unset; a locked or denied keychain must not. */
    static boolean isNotFound(PasswordAccessException e) {
        String message = e.getMessage();
        if (message == null) {
            return false;
        }
        String lower = message.trim().toLowerCase(Locale.ROOT);
        return WINDOWS_NOT_FOUND.equals(lower)
                || NOT_FOUND_PREFIXES.stream().anyMatch(lower::startsWith);
    }

    @Override
    public void put(String key, String secret) {
        withKeyring(keyring -> {
            try {
                keyring.setPassword(service(), key, secret);
                return null;
            } catch (PasswordAccessException e) {
                throw new SecretStoreException("Keychain write failed", e);
            }
        });
    }

    @Override
    public void delete(String key) {
        withKeyring(keyring -> {
            try {
                keyring.deletePassword(service(), key);
            } catch (PasswordAccessException e) {
                if (!isNotFound(e)) {
                    throw new SecretStoreException("Keychain delete failed", e);
                }
                log.debug("No secret to delete for {}", key);
            }
            return null;
        });
    }

    /** One keyring for the store's lifetime; calls are serialized because backends are not safe. */
    private synchronized <T> T withKeyring(Function<Keyring, T> call) {
        if (keyring == null) {
            try {
                keyring = factory.create();
            } catch (BackendNotSupportedException e) {
                throw new SecretStoreException("No OS keychain available", e);
            }
        }
        return call.apply(keyring);
    }

    @PreDestroy
    synchronized void close() {
        if (keyring == null) {
            return;
        }
        try {
            keyring.close();
        } catch (Exception e) { // NOPMD: Keyring.close() declares Exception
            log.warn("Closing the keychain failed", e);
        } finally {
            keyring = null;
        }
    }
}
