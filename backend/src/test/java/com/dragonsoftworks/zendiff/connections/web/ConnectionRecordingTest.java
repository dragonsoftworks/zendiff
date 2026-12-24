package com.dragonsoftworks.zendiff.connections.web;

import static com.dragonsoftworks.zendiff.RecordedExchange.record;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.DswRecorded;
import com.dragonsoftworks.zendiff.connections.ConnectionNotFound;
import com.dragonsoftworks.zendiff.connections.ConnectionResponse;
import com.dragonsoftworks.zendiff.connections.ConnectionService;
import com.dragonsoftworks.zendiff.connections.ProjectResponse;
import com.dragonsoftworks.zendiff.connections.ProviderResponse;
import com.dragonsoftworks.zendiff.core.CoreWebSliceConfig;
import com.dragonsoftworks.zendiff.shared.provider.Capabilities;
import com.dragonsoftworks.zendiff.shared.provider.CredentialKind;
import com.dragonsoftworks.zendiff.shared.provider.MarkdownFlavor;
import com.dragonsoftworks.zendiff.shared.provider.ProviderGuide;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import java.util.List;
import java.util.UUID;

/**
 * Records the connection responses the frontend specs load. The names below are the {@link
 * DswRecorded} recordings.
 */
@WebMvcTest(ConnectionController.class)
@Import(CoreWebSliceConfig.class)
class ConnectionRecordingTest {

    private static final UUID ID = UUID.fromString("0199e0a0-0000-7000-8000-000000000001");
    private static final String ONE = "/api/connections/" + ID;

    @Autowired private MockMvcTester mvc;
    @MockitoBean private ConnectionService connections;

    @Test
    void connectionResponses() {
        ConnectionResponse saved =
                new ConnectionResponse(
                        ID,
                        "acme / Web",
                        ProviderKind.AZURE_DEVOPS,
                        "https://dev.azure.com/acme",
                        "Web",
                        true,
                        true);
        when(connections.list()).thenReturn(List.of(saved));
        when(connections.get(ID)).thenReturn(saved);
        when(connections.create(any())).thenReturn(saved);
        when(connections.update(any(), any())).thenReturn(saved);
        when(connections.setActive(ID)).thenReturn(saved);
        when(connections.projects(any())).thenReturn(List.of(new ProjectResponse("p-1", "Web")));
        String body =
                """
                {"providerKind":"azure-devops","serverUrl":"https://dev.azure.com/acme",\
                "project":"Web","token":"pat-123"}
                """;

        record("connectionsList", mvc.get().uri("/api/connections"));
        record("connectionsGet", mvc.get().uri(ONE));
        record("connectionsCreate", json(mvc.post().uri("/api/connections"), body));
        record("connectionsUpdate", json(mvc.put().uri(ONE), body));
        record("connectionsActivate", mvc.put().uri(ONE + "/active"));
        record("connectionsProjects", json(mvc.post().uri("/api/connections/projects"), body));
    }

    @Test
    void providers() {
        when(connections.providers())
                .thenReturn(
                        List.of(
                                new ProviderResponse(
                                        ProviderKind.AZURE_DEVOPS,
                                        "Azure DevOps",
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
                                                List.of("https://dev.azure.com/acme"),
                                                "{serverUrl}/_usersSettings/tokens",
                                                List.of("Code (Read)")))));

        record("connectionsProviders", mvc.get().uri("/api/connections/providers"));
    }

    @Test
    void deleteOfAMissingConnection() {
        org.mockito.Mockito.doThrow(new ConnectionNotFound("Connection not found"))
                .when(connections)
                .delete(ID);

        record("connectionsDelete", mvc.delete().uri(ONE));
    }

    private static MockMvcTester.MockMvcRequestBuilder json(
            MockMvcTester.MockMvcRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }
}
