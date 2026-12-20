package com.dragonsoftworks.zendiff.connections.web;

import static com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig.LAUNCH_TOKEN_HEADER;
import static com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig.withToken;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ConnectionConflict;
import com.dragonsoftworks.zendiff.connections.ConnectionCreateRequest;
import com.dragonsoftworks.zendiff.connections.ConnectionForbidden;
import com.dragonsoftworks.zendiff.connections.ConnectionNotFound;
import com.dragonsoftworks.zendiff.connections.ConnectionResponse;
import com.dragonsoftworks.zendiff.connections.ConnectionService;
import com.dragonsoftworks.zendiff.connections.ConnectionThrottled;
import com.dragonsoftworks.zendiff.connections.ConnectionUnavailable;
import com.dragonsoftworks.zendiff.connections.ConnectionUpdateRequest;
import com.dragonsoftworks.zendiff.connections.ProviderResponse;
import com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig;
import com.dragonsoftworks.zendiff.shared.provider.CredentialKind;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

/** HTTP-level behaviour: status codes, the problem shape, headers and the launch-token lock. */
@WebMvcTest(ConnectionController.class)
@Import(CoreWebSliceConfig.class)
class ConnectionWebTest {

    @Autowired private MockMvcTester mvc;
    @MockitoBean private ConnectionService connections;

    private static String createBody(String project) {
        return """
        {"providerKind":"azure-devops","serverUrl":"https://dev.azure.com/acme","project":"%s","token":"pat-123"}
        """
                .formatted(project);
    }

    private static ConnectionResponse response(UUID id, String name, boolean active) {
        return new ConnectionResponse(
                id,
                name,
                ProviderKind.AZURE_DEVOPS,
                "https://dev.azure.com/acme",
                "Web",
                active,
                true,
                0L);
    }

    @Test
    void providersListsInjectedProviders() {
        when(connections.providers())
                .thenReturn(
                        List.of(
                                new ProviderResponse(
                                        ProviderKind.AZURE_DEVOPS,
                                        "Fake",
                                        List.of(CredentialKind.PERSONAL_ACCESS_TOKEN))));

        assertThat(withToken(mvc.get().uri("/api/connections/providers")))
                .hasStatusOk()
                .bodyText()
                .contains("\"kind\":\"azure-devops\"")
                .contains("\"displayName\":\"Fake\"");
    }

    @Test
    void createReturns201WithoutTheToken() {
        var saved = response(UUID.randomUUID(), "acme / Web", true);
        when(connections.create(any(ConnectionCreateRequest.class))).thenReturn(saved);
        when(connections.list()).thenReturn(List.of(saved));

        assertThat(
                        withToken(mvc.post().uri("/api/connections"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(createBody("Web")))
                .hasStatus(HttpStatus.CREATED)
                .bodyText()
                .contains("\"secretSet\":true")
                .contains("\"name\":\"acme / Web\"")
                .contains("\"active\":true")
                .doesNotContain("pat-123");
        assertThat(withToken(mvc.get().uri("/api/connections")))
                .hasStatusOk()
                .bodyText()
                .doesNotContain("pat-123");
    }

    @Test
    void unauthorizedCheckIs403WithConnectionsUnauthorized() {
        when(connections.create(any(ConnectionCreateRequest.class)))
                .thenThrow(
                        new ConnectionForbidden(
                                "connections.unauthorized", "The token was rejected"));

        assertThat(
                        withToken(mvc.post().uri("/api/connections"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(createBody("Web")))
                .hasStatus(HttpStatus.FORBIDDEN)
                .bodyText()
                .contains("\"code\":\"connections.unauthorized\"");
    }

    @Test
    void forbiddenCheckIs403WithConnectionsForbidden() {
        when(connections.create(any(ConnectionCreateRequest.class)))
                .thenThrow(
                        new ConnectionForbidden(
                                "connections.forbidden", "The token lacks a scope"));

        assertThat(
                        withToken(mvc.post().uri("/api/connections"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(createBody("Web")))
                .hasStatus(HttpStatus.FORBIDDEN)
                .bodyText()
                .contains("\"code\":\"connections.forbidden\"");
    }

    @Test
    void missingProjectCheckIs404WithConnectionsNotFound() {
        when(connections.create(any(ConnectionCreateRequest.class)))
                .thenThrow(new ConnectionNotFound("Project not found"));

        assertThat(
                        withToken(mvc.post().uri("/api/connections"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(createBody("Nope")))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyText()
                .contains("\"code\":\"connections.not-found\"");
    }

    @Test
    void throttledCheckIs503WithRetryAfterHeader() {
        when(connections.create(any(ConnectionCreateRequest.class)))
                .thenThrow(new ConnectionThrottled(Duration.ofSeconds(42)));

        assertThat(
                        withToken(mvc.post().uri("/api/connections"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(createBody("Web")))
                .hasStatus(HttpStatus.SERVICE_UNAVAILABLE)
                .hasHeader("Retry-After", "42")
                .bodyText()
                .contains("\"code\":\"connections.throttled\"");
    }

    @Test
    void unreachableCheckIs502WithConnectionsUnavailable() {
        when(connections.create(any(ConnectionCreateRequest.class)))
                .thenThrow(
                        new ConnectionUnavailable("connections.unavailable", "Server unreachable"));

        assertThat(
                        withToken(mvc.post().uri("/api/connections"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(createBody("Web")))
                .hasStatus(HttpStatus.BAD_GATEWAY)
                .bodyText()
                .contains("\"code\":\"connections.unavailable\"");
    }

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
    void unknownIdIs404() {
        UUID id = UUID.randomUUID();
        when(connections.get(id)).thenThrow(new ConnectionNotFound());

        assertThat(withToken(mvc.get().uri("/api/connections/{id}", id)))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyText()
                .contains("\"code\":\"connections.not-found\"");
    }

    @Test
    void activateAndDelete() {
        UUID id = UUID.randomUUID();
        when(connections.setActive(id)).thenReturn(response(id, "acme / B", true));

        assertThat(withToken(mvc.put().uri("/api/connections/{id}/active", id)))
                .hasStatusOk()
                .bodyText()
                .contains("\"active\":true");
        assertThat(withToken(mvc.delete().uri("/api/connections/{id}", id)))
                .hasStatus(HttpStatus.NO_CONTENT);
        verify(connections).delete(id);
    }

    private static final String UPDATE_BODY =
            """
            {"providerKind":"azure-devops","serverUrl":"https://dev.azure.com/acme","project":"Web","token":"","version":3}
            """;

    @Test
    void updateReturns200() {
        UUID id = UUID.randomUUID();
        when(connections.update(
                        org.mockito.ArgumentMatchers.eq(id), any(ConnectionUpdateRequest.class)))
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
        when(connections.update(
                        org.mockito.ArgumentMatchers.eq(id), any(ConnectionUpdateRequest.class)))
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
        when(connections.update(
                        org.mockito.ArgumentMatchers.eq(id), any(ConnectionUpdateRequest.class)))
                .thenThrow(new ConnectionNotFound());

        assertThat(
                        withToken(mvc.put().uri("/api/connections/{id}", id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(UPDATE_BODY))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyText()
                .contains("\"code\":\"connections.not-found\"");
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

    @Test
    void missingOrWrongLaunchTokenIs401WithoutSession() {
        assertThat(mvc.get().uri("/api/connections"))
                .hasStatus(HttpStatus.UNAUTHORIZED)
                .doesNotContainHeader("Set-Cookie")
                .bodyText()
                .contains("\"code\":\"auth.unauthenticated\"");
        assertThat(mvc.get().uri("/api/connections").header(LAUNCH_TOKEN_HEADER, "wrong"))
                .hasStatus(HttpStatus.UNAUTHORIZED)
                .doesNotContainHeader("Set-Cookie")
                .bodyText()
                .contains("\"code\":\"auth.unauthenticated\"");
        verifyNoInteractions(connections);
    }
}
