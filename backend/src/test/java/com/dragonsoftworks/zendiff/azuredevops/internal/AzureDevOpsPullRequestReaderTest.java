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
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.util.List;

/** Paging, fan-out budgets and size caps of the pull request list and its thread fan-out. */
class AzureDevOpsPullRequestReaderTest {

    static final String REPO_A = "33333333-4444-5555-6666-777777777777";
    static final String REPO_B = "44444444-5555-6666-7777-888888888888";
    static final ConnectionTarget TARGET = new ConnectionTarget(CLOUD_URL, PROJECT);
    static final Limits SMALL = new Limits(2, 10, Long.MAX_VALUE, 4, 100, Long.MAX_VALUE);

    private MockRestServiceServer server;
    private AzureDevOpsPullRequestReader reader;

    static AzureDevOpsPullRequestReader reader(RestClient.Builder builder) {
        AzureDevOpsHttp http =
                new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), Clock.systemUTC());
        JsonMapper json = JsonMapper.builder().build();
        return new AzureDevOpsPullRequestReader(
                http,
                json,
                new AzureDevOpsThreadReader(http, json),
                new AzureDevOpsPullRequestMapperImpl());
    }

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder, AzureDevOpsTestSupport.JSON);
        server = MockRestServiceServer.bindTo(builder).ignoreExpectOrder(true).build();
        reader = reader(builder);
    }

    static void expectPage(MockRestServiceServer server, int top, int skip, String body) {
        server.expect(requestTo(pullRequestsUrl(top, skip)))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
    }

    static void expectThreads(MockRestServiceServer server, String repo, long id, String body) {
        server.expect(requestTo(threadsUrl(repo, id)))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
    }

    static void assertFails(
            AzureDevOpsPullRequestReader reader,
            MockRestServiceServer server,
            Limits limits,
            Outcome expected) {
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

    private void expectPage(int top, int skip, String body) {
        expectPage(server, top, skip, body);
    }

    private void expectThreads(String repo, long id, String body) {
        expectThreads(server, repo, id, body);
    }

    private void assertFails(Limits limits, Outcome expected) {
        assertFails(reader, server, limits, expected);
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

        assertFails(new Limits(2, 10, 100, 4, 100, Long.MAX_VALUE), Outcome.UNREACHABLE);
    }

    @Test
    void pageLimitIsAFailureNotATruncatedList() {
        expectPage(2, 0, fixture("pull-requests-page-1.json"));

        assertFails(new Limits(2, 1, Long.MAX_VALUE, 4, 100, Long.MAX_VALUE), Outcome.UNREACHABLE);
    }

    @Test
    void threadCallBudgetStopsBeforeCallingAnyThreadEndpoint() {
        expectPage(2, 0, fixture("pull-requests-page-1.json"));
        expectPage(2, 2, fixture("pull-requests-empty.json"));

        assertFails(new Limits(2, 10, Long.MAX_VALUE, 4, 1, Long.MAX_VALUE), Outcome.UNREACHABLE);
    }

    @Test
    void cumulativeThreadByteCapFailsFanOut() {
        String threads = fixture("threads-mixed.json");
        expectPage(2, 0, fixture("pull-requests-page-1.json"));
        expectPage(2, 2, fixture("pull-requests-empty.json"));
        expectThreads(REPO_A, 42, threads);
        expectThreads(REPO_B, 41, threads);

        assertFails(
                new Limits(2, 10, Long.MAX_VALUE, 2, 10, threads.length() + 10L),
                Outcome.UNREACHABLE);
    }

    @ParameterizedTest
    @ValueSource(strings = {".", "..", "a/b", "a\\b"})
    void unsafeRepositoryIdIsRejectedBeforeCallingThreads(String repositoryId) {
        String body =
                """
                {"value":[{"pullRequestId":39,"creationDate":"2026-12-01T00:00:00Z",\
                "repository":{"id":"%s","name":"r"}}]}
                """
                        .formatted(repositoryId.replace("\\", "\\\\"));
        expectPage(2, 0, body);

        assertFails(SMALL, Outcome.UNREACHABLE);
    }
}
