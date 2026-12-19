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
    void lockedOrDeniedKeychainIsNotNotFound() {
        assertThat(KeyringSecretStore.isNotFound(new PasswordAccessException("Keychain is locked")))
                .isFalse();
        assertThat(KeyringSecretStore.isNotFound(new PasswordAccessException("Access denied")))
                .isFalse();
        assertThat(KeyringSecretStore.isNotFound(new PasswordAccessException(null))).isFalse();
    }
}
