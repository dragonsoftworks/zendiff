package com.dragonsoftworks.zendiff.connections.web;

import static com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig.LAUNCH_TOKEN_HEADER;
import static com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig.withToken;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ConnectionCreateRequest;
import com.dragonsoftworks.zendiff.connections.ConnectionForbidden;
import com.dragonsoftworks.zendiff.connections.ConnectionManager;
import com.dragonsoftworks.zendiff.connections.ConnectionNotFound;
import com.dragonsoftworks.zendiff.connections.ConnectionResponse;
import com.dragonsoftworks.zendiff.connections.ConnectionThrottled;
import com.dragonsoftworks.zendiff.connections.ConnectionUnavailable;
import com.dragonsoftworks.zendiff.connections.ProviderResponse;
import com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig;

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
    @MockitoBean private ConnectionManager manager;

    private static String createBody(String project) {
        return """
        {"providerKind":"fake","serverUrl":"https://dev.azure.com/acme","project":"%s","token":"pat-123"}
        """
                .formatted(project);
    }

    private static ConnectionResponse response(UUID id, String name, boolean active) {
        return new ConnectionResponse(
                id, name, "fake", "https://dev.azure.com/acme", "Web", active, true, 0L);
    }

    @Test
    void providersListsInjectedProviders() {
        when(manager.providers()).thenReturn(List.of(new ProviderResponse("fake", "Fake")));

        assertThat(withToken(mvc.get().uri("/api/connections/providers")))
                .hasStatusOk()
                .bodyText()
                .contains("\"kind\":\"fake\"")
                .contains("\"displayName\":\"Fake\"");
    }

    @Test
    void createReturns201WithoutTheToken() {
        var saved = response(UUID.randomUUID(), "acme / Web", true);
        when(manager.create(any(ConnectionCreateRequest.class))).thenReturn(saved);
        when(manager.list()).thenReturn(List.of(saved));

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
        when(manager.create(any(ConnectionCreateRequest.class)))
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
        when(manager.create(any(ConnectionCreateRequest.class)))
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
        when(manager.create(any(ConnectionCreateRequest.class)))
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
        when(manager.create(any(ConnectionCreateRequest.class)))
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
        when(manager.create(any(ConnectionCreateRequest.class)))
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
                                        "{\"providerKind\":\"fake\",\"serverUrl\":\"acme\",\"project\":\"P\",\"token\":\"t\"}"))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyText()
                .contains("\"field\":\"serverUrl\"");
        verifyNoInteractions(manager);
    }

    @Test
    void unknownIdIs404() {
        UUID id = UUID.randomUUID();
        when(manager.get(id)).thenThrow(new ConnectionNotFound());

        assertThat(withToken(mvc.get().uri("/api/connections/{id}", id)))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyText()
                .contains("\"code\":\"connections.not-found\"");
    }

    @Test
    void activateAndDelete() {
        UUID id = UUID.randomUUID();
        when(manager.setActive(id)).thenReturn(response(id, "acme / B", true));

        assertThat(withToken(mvc.put().uri("/api/connections/{id}/active", id)))
                .hasStatusOk()
                .bodyText()
                .contains("\"active\":true");
        assertThat(withToken(mvc.delete().uri("/api/connections/{id}", id)))
                .hasStatus(HttpStatus.NO_CONTENT);
        verify(manager).delete(id);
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
        verifyNoInteractions(manager);
    }
}
