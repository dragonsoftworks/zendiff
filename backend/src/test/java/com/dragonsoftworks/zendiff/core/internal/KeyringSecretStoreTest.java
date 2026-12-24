package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.core.SecretStoreException;
import com.github.javakeyring.Keyring;
import com.github.javakeyring.PasswordAccessException;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.env.Environment;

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
                    "Error code 1168",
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
        assertThat(KeyringSecretStore.isNotFound(new PasswordAccessException("Error code 5")))
                .isFalse();
        assertThat(KeyringSecretStore.isNotFound(new PasswordAccessException("Error code 11680")))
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

    private final Keyring keyring = mock(Keyring.class);
    private final Environment environment = mock(Environment.class);
    private final KeyringSecretStore store = new KeyringSecretStore(() -> keyring, environment);

    @BeforeEach
    void serviceName() {
        when(environment.getRequiredProperty("spring.application.name")).thenReturn("zendiff");
    }

    @Test
    void getMapsMissingEntryToEmptyAndLockedToFailure() throws Exception {
        when(keyring.getPassword("zendiff", "k"))
                .thenThrow(new PasswordAccessException("Password not found"));
        assertThat(store.get("k")).isEmpty();

        when(keyring.getPassword("zendiff", "locked"))
                .thenThrow(new PasswordAccessException("Keychain is locked"));
        assertThatThrownBy(() -> store.get("locked"))
                .isInstanceOf(SecretStoreException.class)
                .hasMessage("Keychain read failed");
    }

    @Test
    void putFailureIsASecretStoreException() throws Exception {
        doThrow(new PasswordAccessException("Access denied"))
                .when(keyring)
                .setPassword("zendiff", "k", "v");
        assertThatThrownBy(() -> store.put("k", "v"))
                .isInstanceOf(SecretStoreException.class)
                .hasMessage("Keychain write failed");
    }

    @Test
    void deleteIgnoresOnlyAMissingEntry() throws Exception {
        store.delete("ok");
        verify(keyring).deletePassword("zendiff", "ok");

        doThrow(new PasswordAccessException("Password not found"))
                .when(keyring)
                .deletePassword("zendiff", "gone");
        assertThatCode(() -> store.delete("gone")).doesNotThrowAnyException();

        doThrow(new PasswordAccessException("Keychain is locked"))
                .when(keyring)
                .deletePassword("zendiff", "locked");
        assertThatThrownBy(() -> store.delete("locked"))
                .isInstanceOf(SecretStoreException.class)
                .hasMessage("Keychain delete failed");
    }
}
