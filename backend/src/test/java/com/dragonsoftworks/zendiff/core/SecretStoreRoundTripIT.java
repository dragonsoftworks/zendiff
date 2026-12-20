package com.dragonsoftworks.zendiff.core;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.UUID;

/** Real OS keychain; runs only in the packaging jobs (desktop.md section 5). */
@Tag("keychain")
@SpringBootTest
class SecretStoreRoundTripIT {

    @Autowired private SecretStore secrets;

    @Test
    void roundTrip() {
        String key = "round-trip-" + UUID.randomUUID();
        try {
            secrets.put(key, "value-1");
            assertThat(secrets.get(key)).hasValue("value-1");
        } finally {
            secrets.delete(key);
        }
        assertThat(secrets.isSet(key)).isFalse();
    }
}
