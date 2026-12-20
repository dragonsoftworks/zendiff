package com.dragonsoftworks.zendiff.azuredevops.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.List;

import javax.net.ssl.SSLHandshakeException;

class AzureDevOpsClientTest {

    private static final String CLOUD_URL = "https://dev.azure.com/sample-org";
    private static final String PROJECT = "Sample Project";
    private static final String SECRET = "super-secret-pat-value";
    private static final String BASIC_AUTH =
            "Basic "
                    + Base64.getEncoder()
                            .encodeToString((":" + SECRET).getBytes(StandardCharsets.UTF_8));

    private MockRestServiceServer server;
    private AzureDevOpsClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new AzureDevOpsClient(builder.build(), JsonMapper.builder().build());
    }

    @Test
    void cloudConnectionSucceedsWithBasicAuthAndVersion71() {
        expectConnectionDataOk(CLOUD_URL);
        expectProjectOk(CLOUD_URL, "Sample%20Project");
        expectCodeProbeOk(CLOUD_URL, "Sample%20Project");

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertThat(result.outcome()).isEqualTo(Outcome.OK);
        assertThat(result.detail()).isEmpty();
        server.verify();
    }

    @Test
    void cloudUrlWithTrailingSlashesIsNormalized() {
        expectConnectionDataOk(CLOUD_URL);
        expectProjectOk(CLOUD_URL, "Sample%20Project");
        expectCodeProbeOk(CLOUD_URL, "Sample%20Project");

        ConnectionCheck result =
                client.check(new ConnectionTarget(CLOUD_URL + "///", PROJECT), SECRET);

        assertThat(result.outcome()).isEqualTo(Outcome.OK);
        server.verify();
    }

    @Test
    void onPremCollectionUrlWithTrailingSlashSucceeds() {
        String base = "https://tfs.example.com/tfs/DefaultCollection";
        expectConnectionDataOk(base);
        expectProjectOk(base, "Platform");
        expectCodeProbeOk(base, "Platform");

        ConnectionCheck result = client.check(new ConnectionTarget(base + "/", "Platform"), SECRET);

        assertThat(result.outcome()).isEqualTo(Outcome.OK);
        server.verify();
    }

    @Test
    void http401OnConnectionDataIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andRespond(
                        withStatus(HttpStatus.UNAUTHORIZED)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("unauthorized.json")));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void http203SignInPageIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withStatus(HttpStatus.NON_AUTHORITATIVE_INFORMATION)
                                .contentType(MediaType.TEXT_HTML)
                                .body(fixture("login-page.html")));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void http200HtmlLoginPageIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(fixture("login-page.html"), MediaType.TEXT_HTML));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void http200TextPlainHtmlLoginPageIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(fixture("login-page.html"), MediaType.TEXT_PLAIN));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void redirectToSignInPageIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withStatus(HttpStatus.FOUND)
                                .header(HttpHeaders.LOCATION, "https://spsprod.example/_signin"));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void anonymousConnectionDataIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withSuccess(
                                fixture("connection-data-anonymous.json"),
                                MediaType.APPLICATION_JSON));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void http401OnCodeProbeIsUnauthorized() {
        expectConnectionDataOk(CLOUD_URL);
        expectProjectOk(CLOUD_URL, "Sample%20Project");
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/repositories?$top=1&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withStatus(HttpStatus.UNAUTHORIZED)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("unauthorized.json")));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void http403OnCodeProbeIsMissingScope() {
        expectConnectionDataOk(CLOUD_URL);
        expectProjectOk(CLOUD_URL, "Sample%20Project");
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/repositories?$top=1&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withStatus(HttpStatus.FORBIDDEN)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("code-probe-forbidden.json")));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.MISSING_SCOPE);
        server.verify();
    }

    @Test
    void http404OnProjectIsProjectNotFound() {
        expectConnectionDataOk(CLOUD_URL);
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/_apis/projects/missing-project?api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withStatus(HttpStatus.NOT_FOUND)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("project-not-found.json")));

        ConnectionCheck result =
                client.check(new ConnectionTarget(CLOUD_URL, "missing-project"), SECRET);

        assertRejectedWithoutSecret(result, Outcome.PROJECT_NOT_FOUND);
        server.verify();
    }

    @Test
    void html404OnProjectIsProjectNotFoundNotUnauthorized() {
        expectConnectionDataOk(CLOUD_URL);
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/_apis/projects/missing-project?api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withStatus(HttpStatus.NOT_FOUND)
                                .contentType(MediaType.TEXT_HTML)
                                .body(fixture("login-page.html")));

        ConnectionCheck result =
                client.check(new ConnectionTarget(CLOUD_URL, "missing-project"), SECRET);

        assertRejectedWithoutSecret(result, Outcome.PROJECT_NOT_FOUND);
        server.verify();
    }

    @Test
    void http404OnConnectionDataIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withStatus(HttpStatus.NOT_FOUND)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("project-not-found.json")));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void server5xxIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withStatus(HttpStatus.SERVICE_UNAVAILABLE)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("server-error.json")));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void timeoutIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withException(new SocketTimeoutException("read timed out")));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void connectionRefusedIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withException(new ConnectException("connection refused")));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void tlsFailureIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withException(new SSLHandshakeException("untrusted cert")));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void invalidInputsNeverThrow() {
        assertRejectedWithoutSecret(
                client.check(new ConnectionTarget("not a url", PROJECT), SECRET),
                Outcome.UNREACHABLE);
        assertRejectedWithoutSecret(
                client.check(new ConnectionTarget("ftp://example.com/org", PROJECT), SECRET),
                Outcome.UNREACHABLE);
        assertRejectedWithoutSecret(
                client.check(new ConnectionTarget(CLOUD_URL, " "), SECRET),
                Outcome.PROJECT_NOT_FOUND);
        assertRejectedWithoutSecret(
                client.check(new ConnectionTarget(CLOUD_URL, PROJECT), ""), Outcome.UNAUTHORIZED);
    }

    @Test
    void malformedJsonOnConnectionDataIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess("{not-json", MediaType.APPLICATION_JSON));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void oversizedResponseBodyIsBoundedAndRejectedSafely() {
        String huge = "{" + "\"x\":\"" + "a".repeat(300 * 1024) + "\"}";
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(huge, MediaType.APPLICATION_JSON));

        ConnectionCheck result = client.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void openPullRequestsPagesUntilShortPageAndMapsFields() {
        expectPullRequestsPage(2, 0, "pull-requests-page-1.json");
        expectPullRequestsPage(2, 2, "pull-requests-page-2.json");

        List<PullRequestSummary> prs =
                client.openPullRequests(
                        new ConnectionTarget(CLOUD_URL + "/", PROJECT), SECRET, 2, 10);

        assertThat(prs)
                .containsExactly(
                        new PullRequestSummary(
                                42L,
                                "Add inbox filtering",
                                false,
                                "sample repo",
                                "Alex Reviewer",
                                "11111111-2222-3333-4444-555555555555",
                                "feat/inbox-filter",
                                "main",
                                Instant.parse("2026-12-10T09:15:30.1234567Z"),
                                CLOUD_URL + "/Sample%20Project/_git/sample%20repo/pullrequest/42"),
                        new PullRequestSummary(
                                41L,
                                "Draft keyboard navigation",
                                true,
                                "api",
                                "Dana Developer",
                                "22222222-3333-4444-5555-666666666666",
                                "fix/keys",
                                "develop",
                                Instant.parse("2026-12-09T14:00:00Z"),
                                CLOUD_URL + "/Sample%20Project/_git/api/pullrequest/41"),
                        new PullRequestSummary(
                                39L,
                                "Tidy theme tokens",
                                false,
                                "sample repo",
                                "Sam Maintainer",
                                "55555555-6666-7777-8888-999999999999",
                                "chore/tokens",
                                "main",
                                Instant.parse("2026-12-01T08:30:00.5Z"),
                                CLOUD_URL + "/Sample%20Project/_git/sample%20repo/pullrequest/39"));
        server.verify();
    }

    @Test
    void openPullRequestsHandlesEmptyPage() {
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/pullrequests"
                                        + "?searchCriteria.status=active&$top=100&$skip=0"
                                        + "&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withSuccess(
                                fixture("pull-requests-empty.json"), MediaType.APPLICATION_JSON));

        List<PullRequestSummary> prs =
                client.openPullRequests(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertThat(prs).isEmpty();
        server.verify();
    }

    @Test
    void openPullRequestsMapsErrorsToProviderFailure() {
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/pullrequests"
                                        + "?searchCriteria.status=active&$top=100&$skip=0"
                                        + "&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withStatus(HttpStatus.UNAUTHORIZED)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("unauthorized.json")));

        assertThatThrownBy(() ->
                        client.openPullRequests(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> {
                            assertThat(e.getOutcome()).isEqualTo(Outcome.UNAUTHORIZED);
                            assertThat(e.getMessage())
                                    .doesNotContain(SECRET)
                                    .doesNotContain(BASIC_AUTH);
                        });
        server.verify();
    }

    @Test
    void openPullRequestsMapsForbiddenToMissingScope() {
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/pullrequests"
                                        + "?searchCriteria.status=active&$top=100&$skip=0"
                                        + "&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withStatus(HttpStatus.FORBIDDEN)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("code-probe-forbidden.json")));

        assertThatThrownBy(() ->
                        client.openPullRequests(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.MISSING_SCOPE));
        server.verify();
    }

    @Test
    void openPullRequestsMapsTimeoutAndMalformedJsonToUnreachable() {
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/pullrequests"
                                        + "?searchCriteria.status=active&$top=100&$skip=0"
                                        + "&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(withException(new SocketTimeoutException("read timed out")));

        assertThatThrownBy(() ->
                        client.openPullRequests(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNREACHABLE));
        server.verify();

        server.reset();
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/pullrequests"
                                        + "?searchCriteria.status=active&$top=100&$skip=0"
                                        + "&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(withSuccess("{bad", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() ->
                        client.openPullRequests(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNREACHABLE));
        server.verify();
    }

    @Test
    void openPullRequestsFailsWhenPageLimitExceeded() {
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/pullrequests"
                                        + "?searchCriteria.status=active&$top=2&$skip=0&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withSuccess(
                                fixture("pull-requests-page-1.json"), MediaType.APPLICATION_JSON));

        assertThatThrownBy(() ->
                        client.openPullRequests(
                                new ConnectionTarget(CLOUD_URL, PROJECT), SECRET, 2, 1))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNREACHABLE));
        server.verify();
    }

    @Test
    void currentUserIdReturnsAuthenticatedUserId() {
        expectConnectionDataOk(CLOUD_URL);

        String id = client.currentUserId(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertThat(id).isEqualTo("11111111-2222-3333-4444-555555555555");
        server.verify();
    }

    @Test
    void currentUserIdRejectsAnonymousAndUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withSuccess(
                                fixture("connection-data-anonymous.json"),
                                MediaType.APPLICATION_JSON));

        assertThatThrownBy(() ->
                        client.currentUserId(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNAUTHORIZED));
        server.verify();
    }

    private void expectPullRequestsPage(int top, int skip, String fixtureName) {
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/pullrequests"
                                        + "?searchCriteria.status=active&$top="
                                        + top
                                        + "&$skip="
                                        + skip
                                        + "&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andExpect(header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE))
                .andRespond(withSuccess(fixture(fixtureName), MediaType.APPLICATION_JSON));
    }

    private void expectConnectionDataOk(String base) {
        server.expect(requestTo(base + "/_apis/connectionData"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andExpect(header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE))
                .andRespond(
                        withSuccess(
                                fixture("connection-data-ok.json"), MediaType.APPLICATION_JSON));
    }

    private void expectProjectOk(String base, String encodedProject) {
        server.expect(
                        requestTo(
                                base
                                        + "/_apis/projects/"
                                        + encodedProject
                                        + "?api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andExpect(header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE))
                .andRespond(withSuccess(fixture("project-ok.json"), MediaType.APPLICATION_JSON));
    }

    private void expectCodeProbeOk(String base, String encodedProject) {
        server.expect(
                        requestTo(
                                base
                                        + "/"
                                        + encodedProject
                                        + "/_apis/git/repositories?$top=1&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andExpect(header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE))
                .andRespond(
                        withSuccess(fixture("repositories-ok.json"), MediaType.APPLICATION_JSON));
    }

    private static void assertRejectedWithoutSecret(ConnectionCheck check, Outcome expected) {
        assertThat(check.outcome()).isEqualTo(expected);
        assertThat(check.detail()).doesNotContain(SECRET).doesNotContain(BASIC_AUTH);
        assertThat(check.toString()).doesNotContain(SECRET).doesNotContain(BASIC_AUTH);
    }

    private static String fixture(String name) {
        try {
            return new ClassPathResource("azuredevops/" + name)
                    .getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("Missing test fixture: " + name, e);
        }
    }
}
