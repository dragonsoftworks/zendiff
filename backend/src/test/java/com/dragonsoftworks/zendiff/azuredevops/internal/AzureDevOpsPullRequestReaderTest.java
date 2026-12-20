package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.BASIC_AUTH;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.PROJECT;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

import java.net.SocketTimeoutException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

class AzureDevOpsPullRequestReaderTest {

    private MockRestServiceServer server;
    private AzureDevOpsPullRequestReader reader;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder);
        server = MockRestServiceServer.bindTo(builder).build();
        reader =
                new AzureDevOpsPullRequestReader(
                        new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), Clock.systemUTC()),
                        JsonMapper.builder().build());
    }

    @Test
    void openPullRequestsPagesUntilShortPageAndMapsFields() {
        expectPullRequestsPage(2, 0, "pull-requests-page-1.json");
        expectPullRequestsPage(2, 2, "pull-requests-page-2.json");

        List<PullRequestSummary> prs =
                reader.openPullRequests(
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
                reader.openPullRequests(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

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
                        reader.openPullRequests(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET))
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
    void openPullRequestsMaps429ToThrottledWithRetryAfter() {
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/pullrequests"
                                        + "?searchCriteria.status=active&$top=100&$skip=0"
                                        + "&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withStatus(HttpStatus.TOO_MANY_REQUESTS)
                                .header(HttpHeaders.RETRY_AFTER, "75"));

        assertThatThrownBy(() ->
                        reader.openPullRequests(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> {
                            assertThat(e.getOutcome()).isEqualTo(Outcome.THROTTLED);
                            assertThat(e.getRetryAfter()).isEqualTo(Duration.ofSeconds(75));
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
                        reader.openPullRequests(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET))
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
                        reader.openPullRequests(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET))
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
                        reader.openPullRequests(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET))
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
                        reader.openPullRequests(
                                new ConnectionTarget(CLOUD_URL, PROJECT), SECRET, 2, 1))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNREACHABLE));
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
}
