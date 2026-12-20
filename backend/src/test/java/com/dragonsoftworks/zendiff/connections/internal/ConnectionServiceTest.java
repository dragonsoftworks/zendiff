package com.dragonsoftworks.zendiff.connections.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ConnectionServiceTest {

    @Test
    void defaultNameUsesLastPathSegmentOfTheUrl() {
        assertThat(ConnectionService.defaultName("https://dev.azure.com/acme", "Web"))
                .isEqualTo("acme / Web");
        assertThat(ConnectionService.defaultName("https://dev.azure.com/acme/", "Web"))
                .isEqualTo("acme / Web");
        assertThat(
                        ConnectionService.defaultName(
                                "https://tfs.example.com/tfs/DefaultCollection", "Web"))
                .isEqualTo("DefaultCollection / Web");
    }

    @Test
    void defaultNameFallsBackToTheHost() {
        assertThat(ConnectionService.defaultName("https://tfs.example.com", "Web"))
                .isEqualTo("tfs.example.com / Web");
    }
}
