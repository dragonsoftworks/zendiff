package com.dragonsoftworks.zendiff.settings;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.settings.internal.SettingRepository;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.modulith.test.ApplicationModuleTest;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

@ApplicationModuleTest
class SettingsModuleTest {

    private static final Instant NOW = Instant.parse("2026-01-02T03:04:05Z");

    @Autowired private SettingsService settings;
    @Autowired private SettingRepository repository;

    @TestConfiguration
    static class FixedClock {
        @Bean
        @Primary
        Clock fixedClock() {
            return Clock.fixed(NOW, ZoneOffset.UTC);
        }
    }

    @Test
    void savedRowGetsAuditTimestampsFromTheClock() {
        String key = "audit-" + UUID.randomUUID();
        settings.put(key, "v");

        assertThat(repository.findByKey(key))
                .hasValueSatisfying(s -> {
                    assertThat(s.getCreatedAt()).isEqualTo(NOW);
                    assertThat(s.getUpdatedAt()).isEqualTo(NOW);
                });
    }

    @Test
    void storedSettingShowsAsSetAndUpdates() {
        String key = "key-" + UUID.randomUUID();
        settings.put(key, "first");
        settings.put(key, "second");

        SettingsStatusResponse status = settings.status();

        assertThat(status.complete()).isTrue();
        assertThat(status.settings())
                .filteredOn(s -> s.key().equals(key))
                .singleElement()
                .satisfies(s -> assertThat(s.set()).isTrue());
    }

    @Test
    void blankValueIsNotSet() {
        String key = "blank-" + UUID.randomUUID();
        settings.put(key, " ");

        assertThat(settings.status().settings())
                .filteredOn(s -> s.key().equals(key))
                .singleElement()
                .satisfies(s -> assertThat(s.set()).isFalse());
    }
}
