package com.dragonsoftworks.zendiff.connections.web;

import static com.dragonsoftworks.zendiff.connections.web.ConnectionWebTest.response;
import static com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig.withToken;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ConnectionConflict;
import com.dragonsoftworks.zendiff.connections.ConnectionCreateRequest;
import com.dragonsoftworks.zendiff.connections.ConnectionInvalid;
import com.dragonsoftworks.zendiff.connections.ConnectionNotFound;
import com.dragonsoftworks.zendiff.connections.ConnectionService;
import com.dragonsoftworks.zendiff.connections.ConnectionUpdateRequest;
import com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import java.util.UUID;

/** HTTP-level tests for connection updates, URL/field validation and secret redaction. */
@WebMvcTest(ConnectionController.class)
@Import(CoreWebSliceConfig.class)
class ConnectionWebUpdateTest {

    private static final String UPDATE_BODY =
            """
            {"providerKind":"azure-devops","serverUrl":"https://dev.azure.com/acme","project":"Web","token":"","version":3}
            """;

    @Autowired private MockMvcTester mvc;
    @MockitoBean private ConnectionService connections;

    @Test
    void malformedUrlIs400WithFieldError() {
        assertThat(
                        withToken(mvc.post().uri("/api/connections"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"providerKind\":\"azure-devops\",\"serverUrl\":\"acme\",\"project\":\"P\",\"token\":\"t\"}"))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyText()
                .contains("\"field\":\"serverUrl\"");
        verifyNoInteractions(connections);
    }

    @Test
    void plainHttpServerUrlIs400OnCreateAndUpdate() {
        assertThat(
                        withToken(mvc.post().uri("/api/connections"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"providerKind\":\"azure-devops\",\"serverUrl\":\"http://dev.azure.com/acme\",\"project\":\"P\",\"token\":\"t\"}"))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyText()
                .contains("\"field\":\"serverUrl\"");
        assertThat(
                        withToken(mvc.put().uri("/api/connections/{id}", UUID.randomUUID()))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"providerKind\":\"azure-devops\",\"serverUrl\":\"http://dev.azure.com/acme\",\"project\":\"P\",\"token\":\"\",\"version\":0}"))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyText()
                .contains("\"field\":\"serverUrl\"");
        verifyNoInteractions(connections);
    }

    @Test
    void updateReturns200() {
        UUID id = UUID.randomUUID();
        when(connections.update(eq(id), any(ConnectionUpdateRequest.class)))
                .thenReturn(response(id, "acme / Web", true));

        assertThat(
                        withToken(mvc.put().uri("/api/connections/{id}", id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(UPDATE_BODY))
                .hasStatusOk()
                .bodyText()
                .contains("\"name\":\"acme / Web\"");
    }

    @Test
    void updateWithoutVersionOrWithOversizedFieldIs400() {
        UUID id = UUID.randomUUID();
        assertThat(
                        withToken(mvc.put().uri("/api/connections/{id}", id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"providerKind\":\"azure-devops\",\"serverUrl\":\"https://x.test/o\",\"project\":\"P\"}"))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyText()
                .contains("\"field\":\"version\"");
        assertThat(
                        withToken(mvc.put().uri("/api/connections/{id}", id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"providerKind\":\"azure-devops\",\"serverUrl\":\"https://x.test/o\",\"project\":\"%s\",\"version\":1}"
                                                .formatted("p".repeat(257))))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyText()
                .contains("\"field\":\"project\"");
        verifyNoInteractions(connections);
    }

    @Test
    void updateStaleVersionIs409() {
        UUID id = UUID.randomUUID();
        when(connections.update(eq(id), any(ConnectionUpdateRequest.class)))
                .thenThrow(new ConnectionConflict());

        assertThat(
                        withToken(mvc.put().uri("/api/connections/{id}", id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(UPDATE_BODY))
                .hasStatus(HttpStatus.CONFLICT);
    }

    @Test
    void updateUnknownIdIs404() {
        UUID id = UUID.randomUUID();
        when(connections.update(eq(id), any(ConnectionUpdateRequest.class)))
                .thenThrow(new ConnectionNotFound());

        assertThat(
                        withToken(mvc.put().uri("/api/connections/{id}", id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(UPDATE_BODY))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyText()
                .contains("\"code\":\"connections.not-found\"");
    }

    @ParameterizedTest
    @CsvSource({
        "connections.token-required,Enter the token",
        "connections.token-changed,Enter the token again",
        "connections.unknown-provider,Unknown provider"
    })
    void updateRejectionsAre422WithTheirCode(String code, String message) {
        UUID id = UUID.randomUUID();
        when(connections.update(eq(id), any(ConnectionUpdateRequest.class)))
                .thenThrow(new ConnectionInvalid(code, message, "token"));

        assertThat(
                        withToken(mvc.put().uri("/api/connections/{id}", id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(UPDATE_BODY))
                .hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                .bodyText()
                .contains("\"code\":\"" + code + "\"");
    }

    @Test
    void requestToStringRedactsTheToken() {
        var create =
                new ConnectionCreateRequest(
                        ProviderKind.AZURE_DEVOPS, "https://x.test/o", "P", "pat-123", null);
        var update =
                new ConnectionUpdateRequest(
                        ProviderKind.AZURE_DEVOPS, "https://x.test/o", "P", "pat-123", null, 1L);
        assertThat(create.toString()).doesNotContain("pat-123");
        assertThat(update.toString()).doesNotContain("pat-123");
    }
}
