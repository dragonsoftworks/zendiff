package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.JSON;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

class AzureDevOpsTransportErrorMessageTest {

    private static String message(String body) throws IOException {
        return AzureDevOpsTransport.errorMessage(
                new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)), JSON);
    }

    @Test
    void readsTheMessageField() throws IOException {
        assertThat(message("{\"message\":\"TF401019: no access\"}"))
                .isEqualTo("TF401019: no access");
    }

    @Test
    void capsALongMessage() throws IOException {
        String result = message("{\"message\":\"" + "x".repeat(2000) + "\"}");

        assertThat(result).isNotNull();
        assertThat(result.length()).isLessThanOrEqualTo(AzureDevOpsTransport.MAX_MESSAGE_CHARS + 1);
    }

    @Test
    void returnsNullForANonJsonBody() throws IOException {
        assertThat(message("<html>502 Bad Gateway</html>")).isNull();
    }

    @Test
    void returnsNullWhenMessageIsNotText() throws IOException {
        assertThat(message("{\"message\":42}")).isNull();
    }
}
