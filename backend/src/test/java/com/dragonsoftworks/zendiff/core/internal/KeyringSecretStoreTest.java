package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.github.javakeyring.PasswordAccessException;

import org.junit.jupiter.api.Test;

class KeyringSecretStoreTest {

    @Test
    void missingEntryMessagesReadAsNotFound() {
        assertThat(KeyringSecretStore.isNotFound(new PasswordAccessException("Password not Found")))
                .isTrue();
        assertThat(
                        KeyringSecretStore.isNotFound(
                                new PasswordAccessException("No stored credentials match x")))
                .isTrue();
    }

    @Test
    void everyBackendNoEntryMessageReadsAsNotFound() {
        for (String m :
                new String[] {
                    "Password is not in wallet",
                    "The specified item could not be found in the keychain."
                }) {
            assertThat(KeyringSecretStore.isNotFound(new PasswordAccessException(m))).isTrue();
        }
    }

    @Test
    void lockedOrDeniedKeychainIsNotNotFound() {
        assertThat(KeyringSecretStore.isNotFound(new PasswordAccessException("Keychain is locked")))
                .isFalse();
        assertThat(KeyringSecretStore.isNotFound(new PasswordAccessException("Access denied")))
                .isFalse();
        assertThat(
                        KeyringSecretStore.isNotFound(
                                new PasswordAccessException("Host not found: dbus unreachable")))
                .isFalse();
        assertThat(
                        KeyringSecretStore.isNotFound(
                                new PasswordAccessException("Backend could not be found")))
                .isFalse();
        assertThat(KeyringSecretStore.isNotFound(new PasswordAccessException(null))).isFalse();
    }
}
