package com.dragonsoftworks.zendiff.connections;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.connections.internal.ConnectionService;
import com.dragonsoftworks.zendiff.core.SecretStore;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.util.UUID;

/** HTTP-level behaviour: status codes, the problem shape and that no response holds the token. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ConnectionWebTest {

    private static final String TOKEN = "test-launch-token";

    @TestConfiguration
    static class Fakes {
        @Bean
        FakeProvider fakeProvider() {
            return new FakeProvider();
        }

        @Bean
        @Primary
        MemorySecretStore memorySecretStore() {
            return new MemorySecretStore();
        }
    }

    @LocalServerPort private int port;
    @Autowired private FakeProvider provider;
    @Autowired private ConnectionService service;
    @Autowired private SecretStore secrets;

    @BeforeEach
    void reset() {
        provider.outcome.set(Outcome.OK);
        service.list().forEach(c -> service.delete(c.id()));
    }

    private HttpResponse<String> send(String method, String path, String body) throws Exception {
        try (HttpClient client = HttpClient.newHttpClient()) {
            var builder =
                    HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                            .header("X-App-Token", TOKEN)
                            .header("Content-Type", "application/json")
                            .method(
                                    method,
                                    body == null
                                            ? BodyPublishers.noBody()
                                            : BodyPublishers.ofString(body));
            return client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        }
    }

    private static String createBody(String project) {
        return """
        {"providerKind":"fake","serverUrl":"https://dev.azure.com/acme","project":"%s","token":"pat-123"}
        """
                .formatted(project);
    }

    @Test
    void providersListsInjectedProviders() throws Exception {
        var response = send("GET", "/api/providers", null);
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body())
                .contains("\"kind\":\"fake\"")
                .contains("\"displayName\":\"Fake\"");
    }

    @Test
    void createReturns201WithoutTheToken() throws Exception {
        var response = send("POST", "/api/connections", createBody("Web"));

        assertThat(response.statusCode()).isEqualTo(201);
        assertThat(response.body())
                .contains("\"secretSet\":true")
                .contains("\"name\":\"acme / Web\"")
                .contains("\"active\":true")
                .doesNotContain("pat-123");
        assertThat(send("GET", "/api/connections", null).body()).doesNotContain("pat-123");
    }

    @Test
    void failedCheckIs422WithCodeAndFieldAndSavesNothing() throws Exception {
        provider.outcome.set(Outcome.PROJECT_NOT_FOUND);

        var response = send("POST", "/api/connections", createBody("Nope"));

        assertThat(response.statusCode()).isEqualTo(422);
        assertThat(response.body())
                .contains("\"code\":\"connections.project-not-found\"")
                .contains("\"field\":\"project\"");
        assertThat(service.list()).isEmpty();
    }

    @Test
    void malformedUrlIs400WithFieldError() throws Exception {
        var response =
                send(
                        "POST",
                        "/api/connections",
                        "{\"providerKind\":\"fake\",\"serverUrl\":\"acme\",\"project\":\"P\",\"token\":\"t\"}");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.body()).contains("\"field\":\"serverUrl\"");
    }

    @Test
    void unknownIdIs404() throws Exception {
        var response = send("GET", "/api/connections/" + UUID.randomUUID(), null);
        assertThat(response.statusCode()).isEqualTo(404);
        assertThat(response.body()).contains("\"code\":\"connections.not-found\"");
    }

    @Test
    void activateAndDelete() throws Exception {
        send("POST", "/api/connections", createBody("A"));
        send("POST", "/api/connections", createBody("B"));
        var second = service.list().get(1);

        assertThat(send("PUT", "/api/connections/" + second.id() + "/active", null).body())
                .contains("\"active\":true");
        assertThat(send("DELETE", "/api/connections/" + second.id(), null).statusCode())
                .isEqualTo(204);
        assertThat(secrets.get("connection." + second.id())).isEmpty();
        assertThat(service.list()).singleElement().satisfies(c -> assertThat(c.active()).isTrue());
    }
}
