package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

import com.dragonsoftworks.zendiff.DswRecorded;
import com.dragonsoftworks.zendiff.connections.ConnectionCreateRequest;
import com.dragonsoftworks.zendiff.connections.ConnectionService;
import com.dragonsoftworks.zendiff.core.SecretStore;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.client.response.DefaultResponseCreator;
import org.springframework.web.client.support.RestClientHttpServiceGroupConfigurer;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;

/**
 * The M3 chain end to end: HTTP request, review module, Azure DevOps service, and Azure DevOps HTTP
 * served from the {@code azuredevops/} fixtures. Only the keychain and the network are stubbed; the
 * SQLite state, the connection module and the transport settings are real.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ReviewEndToEndTest {

    private static final String TOKEN = "test-launch-token";
    private static final String PR = "/api/review/repositories/repo-1/pull-requests/42";
    private static final String TEXT_BLOB = "2dd8a26f73f69b5bb4ccdd0194c807085dbeb740";
    private static final String BINARY_BLOB = "e927cf8fa242655834d2bfb320d0e84f5c0a5796";
    private static final String FILE = "/src/app/inbox/filter.ts";
    private static final JsonMapper JSON = JsonMapper.builder().build();

    /** In-memory keychain and a mock server bound to the Azure DevOps HTTP service group. */
    @TestConfiguration(proxyBeanMethods = false)
    static class Wiring {

        static final AtomicReference<MockRestServiceServer> SERVER = new AtomicReference<>();

        @Bean
        @Primary
        SecretStore memorySecretStore() {
            return new MemoryKeychain();
        }

        @Bean
        @Order(Ordered.LOWEST_PRECEDENCE)
        RestClientHttpServiceGroupConfigurer mockAzureDevOps() {
            return groups ->
                    groups.filterByName("azuredevops")
                            .forEachClient((group, builder) ->
                                    SERVER.set(
                                            MockRestServiceServer.bindTo(builder)
                                                    .ignoreExpectOrder(true)
                                                    .build()));
        }
    }

    private static final class MemoryKeychain implements SecretStore {

        private final Map<String, String> data = new ConcurrentHashMap<>();

        @Override
        public Optional<String> get(String key) {
            return Optional.ofNullable(data.get(key));
        }

        @Override
        public void put(String key, String secret) {
            data.put(key, secret);
        }

        @Override
        public void delete(String key) {
            data.remove(key);
        }
    }

    @LocalServerPort private int port;
    @Autowired private ConnectionService connections;
    @Autowired private JdbcTemplate jdbc;

    private MockRestServiceServer server;
    private final List<String> bodies = new CopyOnWriteArrayList<>();

    @BeforeEach
    void connect() {
        server = Wiring.SERVER.get();
        jdbc.update("DELETE FROM connection");
        server.reset();
        stub(HttpMethod.GET, "/_apis/connectionData", 200, "connection-data-ok.json");
        stub(HttpMethod.GET, "/_apis/projects/", 200, "project-ok.json");
        stub(HttpMethod.GET, "/_apis/git/repositories?", 200, "repositories-ok.json");
        connections.create(
                new ConnectionCreateRequest(
                        ProviderKind.AZURE_DEVOPS,
                        "https://dev.azure.com/sample-org",
                        "Sample Project",
                        "super-secret-pat-value",
                        null));
        server.reset();
        bodies.clear();
    }

    @Test
    void reviewMapsFilesThreadsAndRevisions() throws Exception {
        stubReviewReads();

        Response response = send("GET", PR, null);

        assertThat(response.status()).isEqualTo(200);
        JsonNode review = response.json();
        DswRecorded.record("reviewGet.pull-request", review.path("pullRequest").toString());
        assertThat(review.path("revisionId").asString()).isEqualTo("2");
        assertThat(review.path("skippedFiles").asInt()).isEqualTo(1);
        assertThat(review.path("revisions")).hasSize(2);
        for (JsonNode revision : review.path("revisions")) {
            assertThat(revision.path("baseSha").asString())
                    .isEqualTo("650443eb4e028c9940493fe8afc60a3d7bd29b5d");
        }
        assertThat(review.path("revisions").get(1).path("headSha").asString())
                .isEqualTo("cf131a9a22da4a67e6c995e734cc99d1215c0ca0");

        JsonNode renamed = file(review, "/src/app/inbox/queryParser.ts");
        assertThat(renamed.path("oldPath").asString()).isEqualTo("/src/app/inbox/search.ts");
        JsonNode deleted = file(review, "/src/app/inbox/legacyFilter.ts");
        assertThat(deleted.path("kind").asString()).isEqualTo("DELETE");
        assertThat(deleted.path("newObjectId").asString("")).isEmpty();
        assertThat(file(review, "/src/app/inbox/README.md").path("trackingId").asString(""))
                .isEmpty();
        assertThat(file(review, FILE).path("trackingId").asString()).isEqualTo("1");

        JsonNode threads = review.path("threads");
        assertThat(threads).hasSize(7);
        assertThat(thread(threads, "207")).isNull();
        JsonNode line = thread(threads, "201");
        assertThat(line.path("anchor").path("kind").asString()).isEqualTo("LINE");
        assertThat(line.path("anchor").path("side").asString()).isEqualTo("RIGHT");
        assertThat(line.path("anchor").path("startLine").asInt()).isEqualTo(8);
        assertThat(line.path("status").asString()).isEqualTo("OPEN");
        assertThat(line.path("resolvable").asBoolean()).isTrue();
        assertThat(thread(threads, "202").path("anchor").path("side").asString()).isEqualTo("LEFT");
        assertThat(thread(threads, "203").path("anchor").path("kind").asString()).isEqualTo("FILE");
        assertThat(thread(threads, "203").path("status").asString()).isEqualTo("RESOLVED");
        assertThat(thread(threads, "204").path("anchor").path("kind").asString())
                .isEqualTo("PULL_REQUEST");
        assertThat(thread(threads, "204").path("status").asString()).isEqualTo("WONT_FIX");
        assertThat(thread(threads, "205").path("status").asString()).isEqualTo("RESOLVED");
        assertThat(thread(threads, "206").path("status").asString()).isEqualTo("RESOLVED");
        assertThat(thread(threads, "208").path("resolvable").asBoolean()).isFalse();
    }

    @Test
    void contentIsClassifiedAndServedFromCacheTheSecondTime() throws Exception {
        server.expect(ExpectedCount.once(), requestTo(containsString("/blobs/" + TEXT_BLOB + "?")))
                .andRespond(bytes("blob-text.bin"));
        server.expect(
                        ExpectedCount.once(),
                        requestTo(containsString("/blobs/" + BINARY_BLOB + "?")))
                .andRespond(bytes("blob-binary.bin"));

        String text = content(FILE, TEXT_BLOB);
        JsonNode first = JSON.readTree(send("GET", text, null).body());
        JsonNode second = JSON.readTree(send("GET", text, null).body());
        JsonNode binary =
                JSON.readTree(
                        send("GET", content("/assets/inbox-empty.png", BINARY_BLOB), null).body());

        assertThat(first.path("kind").asString()).isEqualTo("TEXT");
        assertThat(first.path("text").asString()).isNotBlank();
        assertThat(second).isEqualTo(first);
        assertThat(binary.path("kind").asString()).isEqualTo("BINARY");
        server.verify();
    }

    @Test
    void createThreadSendsTrackingIdOnlyWhenKnown() throws Exception {
        stub(HttpMethod.POST, "/pullRequests/42/threads?", 200, "thread-created.json", true);

        Response line =
                send(
                        "POST",
                        PR + "/threads",
                        """
                        {"kind":"LINE","path":"/src/app/inbox/filter.ts","side":"RIGHT",
                         "startLine":8,"endLine":8,"revisionId":"2","trackingId":"1","body":"Hi"}
                        """);
        Response file =
                send(
                        "POST",
                        PR + "/threads",
                        """
                        {"kind":"FILE","path":"/src/app/inbox/filter.ts","revisionId":"2",
                         "body":"Hi"}
                        """);

        assertThat(line.status()).isEqualTo(201);
        assertThat(line.json().path("id").asString()).isEqualTo("209");
        assertThat(file.status()).isEqualTo(201);
        JsonNode withTracking = JSON.readTree(bodies.get(0));
        assertThat(withTracking.path("pullRequestThreadContext").path("changeTrackingId").asInt())
                .isEqualTo(1);
        JsonNode withoutTracking = JSON.readTree(bodies.get(1));
        assertThat(withoutTracking.path("pullRequestThreadContext").has("changeTrackingId"))
                .isFalse();
    }

    @Test
    void replyStatusAndDecisionReachTheProvider() throws Exception {
        stub(HttpMethod.POST, "/threads/201/comments?", 200, "comment-created.json", true);
        stub(HttpMethod.PATCH, "/threads/201?", 200, "thread-status-patched.json", true);
        stub(HttpMethod.GET, "/_apis/connectionData", 200, "connection-data-ok.json");
        stub(
                HttpMethod.PUT,
                "/reviewers/11111111-2222-3333-4444-555555555555?",
                200,
                "pull-request-detail.json",
                true);

        Response reply = send("POST", PR + "/threads/201/comments", "{\"body\":\"Thanks\"}");
        Response status = send("PATCH", PR + "/threads/201", "{\"status\":\"RESOLVED\"}");
        Response decision = send("PUT", PR + "/decision", "{\"decision\":\"APPROVE\"}");

        assertThat(reply.status()).isEqualTo(201);
        assertThat(JSON.readTree(bodies.get(0)).path("content").asString()).isEqualTo("Thanks");
        assertThat(status.status()).isEqualTo(204);
        assertThat(JSON.readTree(bodies.get(1)).path("status").asString()).isEqualTo("fixed");
        assertThat(decision.status()).isEqualTo(204);
        assertThat(JSON.readTree(bodies.get(2)).path("vote").asInt()).isEqualTo(10);
    }

    @Test
    void refusedWriteIsAMissingScopeProblemWithTheTokenPage() throws Exception {
        stub(HttpMethod.POST, "/pullRequests/42/threads?", 403, "write-forbidden.json");

        Response response =
                send("POST", PR + "/threads", "{\"kind\":\"PULL_REQUEST\",\"body\":\"Hi\"}");

        assertThat(response.status()).isEqualTo(403);
        JsonNode problem = response.json();
        assertThat(problem.path("code").asString()).isEqualTo("review.forbidden");
        assertThat(problem.toString()).contains("Code (Read & Write)");
        assertThat(problem.toString()).contains("_usersSettings/tokens");
    }

    @Test
    void deletedPullRequestIsItemNotFound() throws Exception {
        stub(HttpMethod.GET, "/pullRequests/42?", 404, "project-not-found.json");
        stub(HttpMethod.GET, "/pullRequests/42/iterations?", 200, "iterations.json");
        stub(HttpMethod.GET, "/pullRequests/42/threads?", 200, "threads-review.json");
        stub(HttpMethod.GET, "/_apis/connectionData", 200, "connection-data-ok.json");

        Response response = send("GET", PR, null);

        assertThat(response.status()).isEqualTo(404);
        assertThat(response.json().path("code").asString()).isEqualTo("review.item-not-found");
    }

    @Test
    void viewedMarkCountsOnlyAtTheObjectIdTheUserSaw() throws Exception {
        stubReviewReads();

        assertThat(viewed(send("GET", PR, null))).isEmpty();
        assertThat(send("PUT", PR + "/viewed", viewedBody(TEXT_BLOB)).status()).isEqualTo(204);
        assertThat(viewed(send("GET", PR, null))).containsExactly(FILE);
        assertThat(send("PUT", PR + "/viewed", viewedBody("ffffffffffffffffffffffffffff")).status())
                .isEqualTo(204);
        assertThat(viewed(send("GET", PR, null))).isEmpty();
    }

    @Test
    void draftsAreSavedListedAndDeletedWhenBlank() throws Exception {
        String url = PR + "/drafts?key=pr";

        assertThat(send("PUT", url, "{\"body\":\"later\"}").status()).isEqualTo(204);
        JsonNode drafts = send("GET", PR + "/drafts", null).json();
        assertThat(drafts).hasSize(1);
        assertThat(drafts.get(0).path("key").asString()).isEqualTo("pr");
        assertThat(drafts.get(0).path("body").asString()).isEqualTo("later");

        assertThat(send("PUT", url, "{\"body\":\"  \"}").status()).isEqualTo(204);
        assertThat(send("GET", PR + "/drafts", null).json()).isEmpty();
    }

    @Test
    void draftKeysOutsideTheDocumentedFormatsAreRejected() throws Exception {
        for (String key : List.of("other", "file:a.ts:MIDDLE:3", "file:a.ts:RIGHT:x", "reply:")) {
            Response response = send("PUT", PR + "/drafts?key=" + key, "{\"body\":\"x\"}");
            assertThat(response.status()).isEqualTo(422);
            assertThat(response.json().path("code").asString())
                    .isEqualTo("review.invalid-draft-key");
        }
        assertThat(send("PUT", PR + "/drafts?key=file:a.ts:LEFT:3", "{\"body\":\"x\"}").status())
                .isEqualTo(204);
        assertThat(send("PUT", PR + "/drafts?key=reply:12", "{\"body\":\"x\"}").status())
                .isEqualTo(204);
    }

    private void stubReviewReads() {
        stub(HttpMethod.GET, "/pullRequests/42?", 200, "pull-request-detail.json");
        stub(HttpMethod.GET, "/pullRequests/42/iterations?", 200, "iterations.json");
        stub(HttpMethod.GET, "/pullRequests/42/threads?", 200, "threads-review.json");
        stub(HttpMethod.GET, "/_apis/connectionData", 200, "connection-data-ok.json");
        stub(
                HttpMethod.GET,
                "/iterations/2/changes?",
                200,
                "iteration-changes-page-1.json",
                "skip=0");
        stub(
                HttpMethod.GET,
                "/iterations/2/changes?",
                200,
                "iteration-changes-page-2.json",
                "skip=5");
    }

    private void stub(HttpMethod verb, String part, int status, String fixture) {
        stub(verb, part, status, fixture, false);
    }

    private void stub(HttpMethod verb, String part, int status, String fixture, boolean capture) {
        server.expect(ExpectedCount.manyTimes(), requestTo(containsString(part)))
                .andExpect(method(verb))
                .andExpect(request -> {
                    if (capture && request instanceof MockClientHttpRequest mockRequest) {
                        bodies.add(mockRequest.getBodyAsString());
                    }
                })
                .andRespond(json(status, fixture));
    }

    private void stub(HttpMethod verb, String part, int status, String fixture, String query) {
        server.expect(ExpectedCount.manyTimes(), requestTo(containsString(part)))
                .andExpect(request -> {
                    if (!request.getURI().toString().contains(query)) {
                        throw new AssertionError("not " + query);
                    }
                })
                .andExpect(method(verb))
                .andRespond(json(status, fixture));
    }

    private static DefaultResponseCreator json(int status, String fixture) {
        return withStatus(HttpStatus.valueOf(status))
                .contentType(MediaType.APPLICATION_JSON)
                .body(read(fixture));
    }

    private static DefaultResponseCreator bytes(String fixture) {
        return withStatus(HttpStatus.OK)
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(read(fixture));
    }

    private static byte[] read(String fixture) {
        try {
            return new ClassPathResource("azuredevops/" + fixture).getContentAsByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("Missing test fixture: " + fixture, e);
        }
    }

    private static String content(String path, String objectId) {
        return PR + "/content?path=" + path + "&objectId=" + objectId + "&commit=bec57fd0";
    }

    private static String viewedBody(String objectId) {
        return "{\"path\":\"" + FILE + "\",\"objectId\":\"" + objectId + "\",\"viewed\":true}";
    }

    private static List<String> viewed(Response response) {
        return response.json().path("viewed").valueStream().map(JsonNode::asString).toList();
    }

    private static JsonNode file(JsonNode review, String path) {
        return review.path("files")
                .valueStream()
                .filter(f -> path.equals(f.path("path").asString()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("no file " + path));
    }

    private static JsonNode thread(JsonNode threads, String id) {
        return threads.valueStream()
                .filter(t -> id.equals(t.path("id").asString()))
                .findFirst()
                .orElse(null);
    }

    private record Response(int status, String body) {
        JsonNode json() {
            return JSON.readTree(body);
        }
    }

    private Response send(String verb, String path, String body) throws Exception {
        HttpRequest.Builder request =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                        .header("X-App-Token", TOKEN);
        if (body != null) {
            request.header("Content-Type", "application/json");
        }
        request.method(
                verb,
                body == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8));
        try (HttpClient client = HttpClient.newHttpClient()) {
            HttpResponse<String> response =
                    client.send(request.build(), HttpResponse.BodyHandlers.ofString());
            return new Response(response.statusCode(), response.body());
        }
    }
}
