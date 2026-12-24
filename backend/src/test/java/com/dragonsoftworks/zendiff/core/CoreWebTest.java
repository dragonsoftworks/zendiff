package com.dragonsoftworks.zendiff.core;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

/** Core web tests, with the launch token in place of a JWT. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class CoreWebTest {

    private static final String TOKEN = "test-launch-token";

    @LocalServerPort private int port;

    @Test
    void apiWithoutTokenIs401ProblemWithoutSession() throws Exception {
        HttpResponse<String> response = get("/api/connections/providers", null);
        assertThat(response.statusCode()).isEqualTo(401);
        assertThat(response.body()).contains("\"code\":\"auth.unauthenticated\"");
        assertThat(response.headers().firstValue("Set-Cookie")).isEmpty();
    }

    @Test
    void apiWithWrongTokenIs401() throws Exception {
        assertThat(get("/api/connections/providers", "wrong").statusCode()).isEqualTo(401);
    }

    @Test
    void apiWithTokenIs200() throws Exception {
        assertThat(get("/api/connections/providers", TOKEN).statusCode()).isEqualTo(200);
    }

    @Test
    void unknownApiPathIs404Problem() throws Exception {
        HttpResponse<String> response = get("/api/nothing-here", TOKEN);
        assertThat(response.statusCode()).isEqualTo(404);
        assertThat(response.body()).contains("\"code\":\"http.404\"");
    }

    @Test
    void bareBackendPrefixesAre404NotIndex() throws Exception {
        HttpResponse<String> v3 = get("/v3", TOKEN);
        assertThat(v3.statusCode()).isEqualTo(404);
        assertThat(v3.body()).contains("\"code\":\"http.404\"");
        // bare /api is caught by the security rule for /api/** first: a problem, never index.html
        HttpResponse<String> api = get("/api", null);
        assertThat(api.statusCode()).isEqualTo(401);
        assertThat(api.body()).doesNotContain("<html");
        HttpResponse<String> apiWithToken = get("/api", TOKEN);
        assertThat(apiWithToken.statusCode()).isEqualTo(404);
        assertThat(apiWithToken.body()).contains("\"code\":\"http.404\"");
        assertThat(apiWithToken.body()).doesNotContain("<html");
    }

    @Test
    void clientRouteFallsBackToIndexWithCsp() throws Exception {
        HttpResponse<String> response = get("/welcome", null);
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("<html");
        assertThat(response.headers().firstValue("Content-Security-Policy"))
                .hasValue(
                        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                                + "base-uri 'self'; form-action 'self'; frame-ancestors 'none'; "
                                + "object-src 'none'");
    }

    @Test
    void clientErrorReportIs204() throws Exception {
        assertThat(post("/api/client-errors", TOKEN, report("boom")).statusCode()).isEqualTo(204);
    }

    @Test
    void clientErrorReportWithoutTokenIs401() throws Exception {
        assertThat(post("/api/client-errors", null, report("boom")).statusCode()).isEqualTo(401);
    }

    @Test
    void oversizedClientErrorReportIs400() throws Exception {
        HttpResponse<String> response = post("/api/client-errors", TOKEN, report("x".repeat(501)));
        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.body()).contains("\"code\":\"validation\"");
    }

    private static String report(String message) {
        return "{\"message\":\""
                + message
                + "\",\"stack\":null,\"route\":\"/a\",\"appVersion\":\"1.0.0\"}";
    }

    private HttpResponse<String> post(String path, String token, String body)
            throws IOException, InterruptedException {
        HttpRequest.Builder request =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(body));
        if (token != null) {
            request.header("X-App-Token", token);
        }
        try (HttpClient client = HttpClient.newHttpClient()) {
            return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        }
    }

    private HttpResponse<String> get(String path, String token)
            throws IOException, InterruptedException {
        HttpRequest.Builder request =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path));
        if (token != null) {
            request.header("X-App-Token", token);
        }
        try (HttpClient client = HttpClient.newHttpClient()) {
            return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        }
    }
}
