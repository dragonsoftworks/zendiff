package com.dragonsoftworks.zendiff.connections.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.connections.ConnectionResponse;

import org.junit.jupiter.api.Test;

import java.util.Arrays;

class ConnectionMapperTest {

    private final ConnectionMapper mapper = new ConnectionMapperImpl();

    @Test
    void mapsEveryFieldAndTheSecretFlag() {
        SavedConnection saved =
                new SavedConnection(
                        "Work", "azuredevops", "https://dev.azure.com/acme", "Web", true);

        ConnectionResponse response = mapper.toResponse(saved, true);

        assertThat(response.name()).isEqualTo("Work");
        assertThat(response.providerKind()).isEqualTo("azuredevops");
        assertThat(response.serverUrl()).isEqualTo("https://dev.azure.com/acme");
        assertThat(response.project()).isEqualTo("Web");
        assertThat(response.active()).isTrue();
        assertThat(response.secretSet()).isTrue();
    }

    @Test
    void responseHoldsNoSecretValue() {
        assertThat(
                        Arrays.stream(ConnectionResponse.class.getRecordComponents())
                                .map(c -> c.getName()))
                .noneMatch(n -> n.toLowerCase().contains("token") || "secret".equals(n));
    }
}
