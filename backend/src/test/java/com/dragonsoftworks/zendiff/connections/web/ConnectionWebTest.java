package com.dragonsoftworks.zendiff.connections.web;

import static com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig.LAUNCH_TOKEN_HEADER;
import static com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig.withToken;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ConnectionConflict;
import com.dragonsoftworks.zendiff.connections.ConnectionCreateRequest;
import com.dragonsoftworks.zendiff.connections.ConnectionForbidden;
import com.dragonsoftworks.zendiff.connections.ConnectionInvalid;
import com.dragonsoftworks.zendiff.connections.ConnectionNotFound;
import com.dragonsoftworks.zendiff.connections.ConnectionResponse;
import com.dragonsoftworks.zendiff.connections.ConnectionService;
import com.dragonsoftworks.zendiff.connections.ConnectionThrottled;
import com.dragonsoftworks.zendiff.connections.ConnectionUnavailable;
import com.dragonsoftworks.zendiff.connections.ConnectionUpdateRequest;
import com.dragonsoftworks.zendiff.connections.ProviderResponse;
import com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig;
import com.dragonsoftworks.zendiff.shared.provider.Capabilities;
import com.dragonsoftworks.zendiff.shared.provider.CredentialKind;
import com.dragonsoftworks.zendiff.shared.provider.MarkdownFlavor;
import com.dragonsoftworks.zendiff.shared.provider.ProviderGuide;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;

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
                                        new Capabilities(
                                                true,
                                                false,
                                                false,
                                                true,
                                                List.of(ReviewDecision.APPROVE),
                                                false,
                                                false,
                                                MarkdownFlavor.COMMONMARK,
                                                List.of(CredentialKind.PERSONAL_ACCESS_TOKEN)),
                                        new ProviderGuide(
                                                List.of("https://fake.example/org"),
                                                "{serverUrl}/tokens",
                                                List.of("Code (Read)")))));

        assertThat(withToken(mvc.get().uri("/api/connections/providers")))
                .hasStatusOk()
                .bodyText()
                .contains("\"kind\":\"azure-devops\"")
                .contains("\"displayName\":\"Fake\"")
                .contains("\"credentialKinds\":[\"PERSONAL_ACCESS_TOKEN\"]")
                .contains("\"tokenPageUrlTemplate\":\"{serverUrl}/tokens\"")
                .contains("\"requiredScopes\":[\"Code (Read)\"]");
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
                                "connections.forbidden",
                                "The token lacks a scope",
                                List.of("Code (Read & Write)"),
                                "https://dev.azure.com/acme/_usersSettings/tokens"));

        assertThat(
                        withToken(mvc.post().uri("/api/connections"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(createBody("Web")))
                .hasStatus(HttpStatus.FORBIDDEN)
                .bodyText()
                .contains("\"code\":\"connections.forbidden\"")
                .contains("\"requiredScopes\":[\"Code (Read & Write)\"]")
                .contains("\"tokenPageUrl\":\"https://dev.azure.com/acme/_usersSettings/tokens\"");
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

    @Test
    void getReturns200WithTheConnection() {
        UUID id = UUID.randomUUID();
        when(connections.get(id)).thenReturn(response(id, "acme / Web", true));

        assertThat(withToken(mvc.get().uri("/api/connections/{id}", id)))
                .hasStatusOk()
                .bodyText()
                .contains("\"name\":\"acme / Web\"");
    }

    @Test
    void deleteUnknownIdIs404() {
        UUID id = UUID.randomUUID();
        doThrow(new ConnectionNotFound()).when(connections).delete(id);

        assertThat(withToken(mvc.delete().uri("/api/connections/{id}", id)))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyText()
                .contains("\"code\":\"connections.not-found\"");
    }

    @Test
    void plainHttpServerUrlIs400WithFieldError() {
        assertThat(
                        withToken(mvc.post().uri("/api/connections"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"providerKind\":\"azure-devops\",\"serverUrl\":\"http://dev.azure.com/acme\",\"project\":\"P\",\"token\":\"t\"}"))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyText()
                .contains("\"field\":\"serverUrl\"");
        verifyNoInteractions(connections);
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
}
