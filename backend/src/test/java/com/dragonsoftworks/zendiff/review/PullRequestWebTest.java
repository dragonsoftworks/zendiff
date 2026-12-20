package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ConnectionService;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PullRequestWebTest {

    private static final String TOKEN = "test-launch-token";
    private static final ConnectionTarget TARGET =
            new ConnectionTarget("https://dev.azure.com/acme", "Web");
    private static final ActiveConnection ACTIVE = new ActiveConnection("mock", TARGET, "pat-123");

    @LocalServerPort private int port;
    @MockitoBean private ConnectionService connections;
    @MockitoBean private PullRequestProvider provider;

    private HttpResponse<String> getPullRequests() throws Exception {
        try (HttpClient client = HttpClient.newHttpClient()) {
            var request =
                    HttpRequest.newBuilder(
                                    URI.create("http://127.0.0.1:" + port + "/api/pull-requests"))
                            .header("X-App-Token", TOKEN)
                            .GET()
                            .build();
            return client.send(request, HttpResponse.BodyHandlers.ofString());
        }
    }

    @Test
    void returnsOpenPullRequestsWithoutSecretOrAuthorId() throws Exception {
        when(connections.active()).thenReturn(Optional.of(ACTIVE));
        when(provider.kind()).thenReturn("mock");
        when(provider.currentUserId(TARGET, "pat-123")).thenReturn("u-1");
        when(provider.openPullRequests(TARGET, "pat-123"))
                .thenReturn(
                        List.of(
                                new PullRequestSummary(
                                        7L,
                                        "Add PR inbox",
                                        true,
                                        "web",
                                        "Alex",
                                        "u-1",
                                        "feat/inbox",
                                        "main",
                                        Instant.parse("2026-12-10T09:15:30Z"),
                                        "https://dev.azure.com/acme/Web/_git/web/pullrequest/7")));

        var response = getPullRequests();

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body())
                .contains("\"id\":7")
                .contains("\"title\":\"Add PR inbox\"")
                .contains("\"draft\":true")
                .contains("\"repo\":\"web\"")
                .contains("\"author\":\"Alex\"")
                .contains("\"source\":\"feat/inbox\"")
                .contains("\"target\":\"main\"")
                .contains("\"createdAt\":\"2026-12-10T09:15:30Z\"")
                .contains("\"mine\":true")
                .contains("\"url\":\"https://dev.azure.com/acme/Web/_git/web/pullrequest/7\"")
                .doesNotContain("authorId")
                .doesNotContain("pat-123");
    }

    @Test
    void noActiveConnectionReturns404() throws Exception {
        when(connections.active()).thenReturn(Optional.empty());

        var response = getPullRequests();

        assertThat(response.statusCode()).isEqualTo(404);
        assertThat(response.body()).contains("\"code\":\"connections.not-found\"");
    }

    @Test
    void rejectedTokenReturns502TokenRejected() throws Exception {
        when(connections.active()).thenReturn(Optional.of(ACTIVE));
        when(provider.kind()).thenReturn("mock");
        when(provider.currentUserId(TARGET, "pat-123"))
                .thenThrow(new ProviderFailure(Outcome.UNAUTHORIZED, "http 401"));

        var response = getPullRequests();

        assertThat(response.statusCode()).isEqualTo(502);
        assertThat(response.body()).contains("\"code\":\"connections.token-rejected\"");
    }

    @Test
    void unreachableProviderReturns502Unavailable() throws Exception {
        when(connections.active()).thenReturn(Optional.of(ACTIVE));
        when(provider.kind()).thenReturn("mock");
        when(provider.currentUserId(TARGET, "pat-123"))
                .thenThrow(new ProviderFailure(Outcome.UNREACHABLE, "timeout"));

        var response = getPullRequests();

        assertThat(response.statusCode()).isEqualTo(502);
        assertThat(response.body()).contains("\"code\":\"connections.unavailable\"");
    }
}
