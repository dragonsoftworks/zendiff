package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReaderTest.REPO_A;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReaderTest.REPO_B;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReaderTest.SMALL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReaderTest.TARGET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReaderTest.assertFails;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReaderTest.expectPage;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReaderTest.expectThreads;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.pullRequestsUrl;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.threadsUrl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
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

import java.net.SocketTimeoutException;
import java.time.Duration;
import java.util.List;

/** Status and malformed-response mapping of the pull request list and its thread fan-out. */
class AzureDevOpsPullRequestReaderErrorTest {

    private MockRestServiceServer server;
    private AzureDevOpsPullRequestReader reader;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder, AzureDevOpsTestSupport.JSON);
        server = MockRestServiceServer.bindTo(builder).ignoreExpectOrder(true).build();
        reader = AzureDevOpsPullRequestReaderTest.reader(builder);
    }

    @Test
    void failureOnTheSecondPageFailsTheList() {
        expectPage(server, 2, 0, fixture("pull-requests-page-1.json"));
        server.expect(requestTo(pullRequestsUrl(2, 2)))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        assertFails(reader, server, SMALL, Outcome.UNREACHABLE);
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
            assertFails(reader, server, SMALL, c.outcome());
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

        assertFails(reader, server, SMALL, Outcome.UNREACHABLE);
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
        expectPage(server, 2, 0, body);

        assertFails(reader, server, SMALL, Outcome.UNREACHABLE);
    }

    @Test
    void aFailedThreadCallFailsTheList() {
        expectPage(server, 2, 0, fixture("pull-requests-page-1.json"));
        expectThreads(server, REPO_A, 42, fixture("threads-empty.json"));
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
        expectPage(server, 2, 0, fixture("pull-requests-page-2.json"));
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

    @ParameterizedTest
    @ValueSource(strings = {"{bad", "{\"value\":null}"})
    void malformedThreadListIsUnreachable(String body) {
        expectPage(server, 2, 0, fixture("pull-requests-page-2.json"));
        expectThreads(server, REPO_A, 39, body);

        assertFails(reader, server, SMALL, Outcome.UNREACHABLE);
    }
}
