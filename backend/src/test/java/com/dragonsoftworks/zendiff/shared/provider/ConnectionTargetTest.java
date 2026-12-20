package com.dragonsoftworks.zendiff.shared.provider;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ConnectionTargetTest {

    @Test
    void normalizesUrlAndProject() {
        var target = new ConnectionTarget("  https://dev.azure.com/acme//  ", " Web ");

        assertThat(target.serverUrl()).isEqualTo("https://dev.azure.com/acme");
        assertThat(target.project()).isEqualTo("Web");
    }

    @Test
    void defaultNameUsesLastPathSegmentOfTheUrl() {
        assertThat(new ConnectionTarget("https://dev.azure.com/acme", "Web").defaultName())
                .isEqualTo("acme / Web");
        assertThat(new ConnectionTarget("https://dev.azure.com/acme/", "Web").defaultName())
                .isEqualTo("acme / Web");
        assertThat(
                        new ConnectionTarget("https://tfs.example.com/tfs/DefaultCollection", "Web")
                                .defaultName())
                .isEqualTo("DefaultCollection / Web");
    }

    @Test
    void defaultNameFallsBackToTheHostThenTheRawUrl() {
        assertThat(new ConnectionTarget("https://tfs.example.com", "Web").defaultName())
                .isEqualTo("tfs.example.com / Web");
        assertThat(new ConnectionTarget("not a url", "Web").defaultName())
                .isEqualTo("not a url / Web");
        assertThat(new ConnectionTarget("mailto:x", "Web").defaultName())
                .isEqualTo("mailto:x / Web");
    }

    @Test
    void defaultNameHandlesMissingProjectOrServerUrl() {
        assertThat(new ConnectionTarget("https://dev.azure.com/acme", null).defaultName())
                .isEqualTo("acme");
        assertThat(new ConnectionTarget("https://dev.azure.com/acme", "  ").defaultName())
                .isEqualTo("acme");
        assertThat(new ConnectionTarget(null, "Web").defaultName()).isEqualTo(" / Web");
        assertThat(new ConnectionTarget(null, null).defaultName()).isEmpty();
    }
}
