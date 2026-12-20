package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.BASIC_AUTH;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.PROJECT;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.pullRequestsUrl;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.threadsUrl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReader.Limits;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

import java.net.SocketTimeoutException;
import java.time.Clock;
import java.time.Duration;
import java.util.List;

/** Paging, caps and error mapping of the pull request list and its thread fan-out. */
class AzureDevOpsPullRequestReaderTest {

    static final String REPO_A = "33333333-4444-5555-6666-777777777777";
    static final String REPO_B = "44444444-5555-6666-7777-888888888888";
    private static final ConnectionTarget TARGET = new ConnectionTarget(CLOUD_URL, PROJECT);
    private static final Limits SMALL = new Limits(2, 10, Long.MAX_VALUE, 4);

    private MockRestServiceServer server;
    private AzureDevOpsPullRequestReader reader;

    static AzureDevOpsPullRequestReader reader(RestClient.Builder builder) {
        AzureDevOpsHttp http =
                new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), Clock.systemUTC());
        JsonMapper json = JsonMapper.builder().build();
        return new AzureDevOpsPullRequestReader(
                http, json, new AzureDevOpsThreadReader(http, json));
    }

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder);
        server = MockRestServiceServer.bindTo(builder).ignoreExpectOrder(true).build();
        reader = reader(builder);
    }

    private void expectPage(int top, int skip, String body) {
        server.expect(requestTo(pullRequestsUrl(top, skip)))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
    }

    private void expectThreads(String repo, long id, String body) {
        server.expect(requestTo(threadsUrl(repo, id)))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
    }

    private void assertFails(Limits limits, Outcome expected) {
        assertThatThrownBy(() -> reader.openPullRequests(TARGET, SECRET, limits))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> {
                            assertThat(e.getOutcome()).isEqualTo(expected);
                            assertThat(e.getMessage())
                                    .doesNotContain(SECRET)
                                    .doesNotContain(BASIC_AUTH);
                        });
        server.verify();
    }

    @Test
    void pagesUntilAShortPageThenReadsEveryThreadList() {
        expectPage(2, 0, fixture("pull-requests-page-1.json"));
        expectPage(2, 2, fixture("pull-requests-page-2.json"));
        expectThreads(REPO_A, 42, fixture("threads-mixed.json"));
        expectThreads(REPO_B, 41, fixture("threads-empty.json"));
        expectThreads(REPO_A, 39, fixture("threads-empty.json"));

        List<PullRequestSummary> prs =
                reader.openPullRequests(
                        new ConnectionTarget(CLOUD_URL + "/", PROJECT), SECRET, SMALL);

        assertThat(prs).extracting(PullRequestSummary::id).containsExactly(42L, 41L, 39L);
        assertThat(prs).extracting(PullRequestSummary::commentCount).containsExactly(2, 0, 0);
        server.verify();
    }

    @Test
    void emptyPageReadsNoThreads() {
        expectPage(100, 0, fixture("pull-requests-empty.json"));

        assertThat(reader.openPullRequests(TARGET, SECRET)).isEmpty();
        server.verify();
    }

    @Test
    void duplicatesAcrossShiftedPagesAreDroppedAndARepeatedPageFails() {
        expectPage(2, 0, fixture("pull-requests-page-1.json"));
        expectPage(2, 2, fixture("pull-requests-page-1.json"));

        assertFails(SMALL, Outcome.UNREACHABLE);
    }

    @Test
    void totalSizeCapStopsPagingBeforeAnyThreadCall() {
        expectPage(2, 0, fixture("pull-requests-page-1.json"));

        assertFails(new Limits(2, 10, 100, 4), Outcome.UNREACHABLE);
    }

    @Test
    void pageLimitIsAFailureNotATruncatedList() {
        expectPage(2, 0, fixture("pull-requests-page-1.json"));

        assertFails(new Limits(2, 1, Long.MAX_VALUE, 4), Outcome.UNREACHABLE);
    }

    @Test
    void failureOnTheSecondPageFailsTheList() {
        expectPage(2, 0, fixture("pull-requests-page-1.json"));
        server.expect(requestTo(pullRequestsUrl(2, 2)))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        assertFails(SMALL, Outcome.UNREACHABLE);
    }

    @Test
    void mapsListStatusesToOutcomes() {
        record Case(HttpStatus status, String body, Outcome outcome) {}
        for (Case c :
                List.of(
                        new Case(
                                HttpStatus.UNAUTHORIZED,
                                fixture("unauthorized.json"),
                                Outcome.UNAUTHORIZED),
                        new Case(
                                HttpStatus.FORBIDDEN,
                                fixture("code-probe-forbidden.json"),
                                Outcome.MISSING_SCOPE),
                        new Case(
                                HttpStatus.NOT_FOUND,
                                fixture("project-not-found.json"),
                                Outcome.PROJECT_NOT_FOUND))) {
            server.reset();
            server.expect(requestTo(pullRequestsUrl(2, 0)))
                    .andRespond(
                            withStatus(c.status())
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .body(c.body()));
            assertFails(SMALL, c.outcome());
        }
    }

    @Test
    void throttledListKeepsRetryAfter() {
        server.expect(requestTo(pullRequestsUrl(100, 0)))
                .andRespond(
                        withStatus(HttpStatus.TOO_MANY_REQUESTS)
                                .header(HttpHeaders.RETRY_AFTER, "75"));

        assertThatThrownBy(() -> reader.openPullRequests(TARGET, SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> {
                            assertThat(e.getOutcome()).isEqualTo(Outcome.THROTTLED);
                            assertThat(e.getRetryAfter()).isEqualTo(Duration.ofSeconds(75));
                        });
    }

    @Test
    void timeoutIsUnreachable() {
        server.expect(requestTo(pullRequestsUrl(2, 0)))
                .andRespond(withException(new SocketTimeoutException("read timed out")));

        assertFails(SMALL, Outcome.UNREACHABLE);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "{bad",
                "{\"value\":null}",
                "{\"value\":[{\"pullRequestId\":1}]}",
                "{\"value\":[{\"creationDate\":\"2026-12-01T00:00:00Z\"}]}"
            })
    void malformedOrIncompleteListIsUnreachable(String body) {
        expectPage(2, 0, body);

        assertFails(SMALL, Outcome.UNREACHABLE);
    }

    @Test
    void aFailedThreadCallFailsTheList() {
        expectPage(2, 0, fixture("pull-requests-page-1.json"));
        expectThreads(REPO_A, 42, fixture("threads-empty.json"));
        server.expect(requestTo(threadsUrl(REPO_B, 41)))
                .andRespond(withStatus(HttpStatus.FORBIDDEN));
        server.expect(requestTo(pullRequestsUrl(2, 2)))
                .andRespond(
                        withSuccess(
                                fixture("pull-requests-empty.json"), MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader.openPullRequests(TARGET, SECRET, SMALL))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.MISSING_SCOPE));
    }

    @Test
    void threadsOfAPullRequestThatWentAwayCountAsNoActivity() {
        expectPage(2, 0, fixture("pull-requests-page-2.json"));
        server.expect(requestTo(threadsUrl(REPO_A, 39)))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));

        List<PullRequestSummary> prs = reader.openPullRequests(TARGET, SECRET, SMALL);

        assertThat(prs)
                .singleElement()
                .satisfies(pr -> {
                    assertThat(pr.commentCount()).isZero();
                    assertThat(pr.updatedAt()).isEqualTo(pr.createdAt());
                });
        server.verify();
    }

    @Test
    void threadListOverTheBodyCapIsUnreachable() {
        expectPage(2, 0, fixture("pull-requests-page-2.json"));
        String huge =
                "{\"value\":[{\"comments\":[{\"content\":\""
                        + "a".repeat(AzureDevOpsHttp.MAX_LIST_BODY_BYTES)
                        + "\"}]}]}";
        expectThreads(REPO_A, 39, huge);

        assertFails(SMALL, Outcome.UNREACHABLE);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{bad", "{\"value\":null}"})
    void malformedThreadListIsUnreachable(String body) {
        expectPage(2, 0, fixture("pull-requests-page-2.json"));
        expectThreads(REPO_A, 39, body);

        assertFails(SMALL, Outcome.UNREACHABLE);
    }
}
