package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReaderTest.REPO_A;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReaderTest.REPO_B;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.PROJECT;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.pullRequestsUrl;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.threadsUrl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReader.Limits;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestState;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.List;

/** Recorded pull request and thread JSON mapped onto the neutral summary. */
class AzureDevOpsPullRequestMapperTest {

    private static final Limits LIMITS = new Limits(10, 10, Long.MAX_VALUE, 4, 100, Long.MAX_VALUE);
    private static final ConnectionTarget TARGET = new ConnectionTarget(CLOUD_URL, PROJECT);

    private MockRestServiceServer server;
    private AzureDevOpsPullRequestReader reader;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder, AzureDevOpsTestSupport.JSON);
        server = MockRestServiceServer.bindTo(builder).ignoreExpectOrder(true).build();
        reader = AzureDevOpsPullRequestReaderTest.reader(builder);
    }

    private void respond(String url, String body) {
        server.expect(requestTo(url)).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
    }

    @Test
    void mapsFieldsReviewersVotesCommentCountAndLastActivity() {
        respond(pullRequestsUrl(10, 0), fixture("pull-requests-page-1.json"));
        respond(threadsUrl(REPO_A, 42), fixture("threads-mixed.json"));
        respond(threadsUrl(REPO_B, 41), fixture("threads-empty.json"));

        List<PullRequestSummary> prs = reader.openPullRequests(TARGET, SECRET, LIMITS);

        assertThat(prs)
                .containsExactly(
                        new PullRequestSummary(
                                42L,
                                "Add inbox filtering",
                                false,
                                PullRequestState.OPEN,
                                REPO_A,
                                "sample repo",
                                new Identity(
                                        "11111111-2222-3333-4444-555555555555",
                                        "Alex Reviewer",
                                        false),
                                List.of(
                                        new Reviewer(
                                                new Identity(
                                                        "22222222-3333-4444-5555-666666666666",
                                                        "Dana Developer",
                                                        false),
                                                true,
                                                ReviewDecision.APPROVE),
                                        new Reviewer(
                                                new Identity(
                                                        "77777777-8888-9999-aaaa-bbbbbbbbbbbb",
                                                        "[Sample Project]\\Sample Project Team",
                                                        true),
                                                false,
                                                ReviewDecision.WAIT)),
                                "feat/inbox-filter",
                                "main",
                                Instant.parse("2026-12-10T09:15:30.1234567Z"),
                                Instant.parse("2026-12-12T08:00:00Z"),
                                2,
                                CLOUD_URL + "/Sample%20Project/_git/sample%20repo/pullrequest/42"),
                        new PullRequestSummary(
                                41L,
                                "Draft keyboard navigation",
                                true,
                                PullRequestState.OPEN,
                                REPO_B,
                                "api",
                                new Identity(
                                        "22222222-3333-4444-5555-666666666666",
                                        "Dana Developer",
                                        false),
                                List.of(),
                                "fix/keys",
                                "develop",
                                Instant.parse("2026-12-09T14:00:00Z"),
                                Instant.parse("2026-12-09T14:00:00Z"),
                                0,
                                CLOUD_URL + "/Sample%20Project/_git/api/pullrequest/41"));
        server.verify();
    }

    @Test
    void pullRequestWithoutIdIsRejectedNotMappedToZero() {
        var pr =
                new AzureDevOpsPullRequestMapper.AdoPullRequest(
                        null, "t", false, "active", null, null, null, null, null, Instant.EPOCH);
        assertThatThrownBy(() ->
                        new AzureDevOpsPullRequestMapperImpl()
                                .toSummary(
                                        pr,
                                        AzureDevOpsThreadReader.Activity.NONE,
                                        CLOUD_URL,
                                        PROJECT))
                .isInstanceOf(NullPointerException.class);
    }

    @Test
    void missingOptionalFieldsGetNeutralDefaultsAndNoThreadCall() {
        respond(pullRequestsUrl(10, 0), fixture("pull-requests-edge-cases.json"));

        List<PullRequestSummary> prs = reader.openPullRequests(TARGET, SECRET, LIMITS);

        PullRequestSummary merged = prs.get(0);
        assertThat(merged.state()).isEqualTo(PullRequestState.MERGED);
        assertThat(merged.title()).isEmpty();
        assertThat(merged.repositoryId()).isEmpty();
        assertThat(merged.repo()).isEmpty();
        assertThat(merged.author()).isEqualTo(new Identity("", "", false));
        assertThat(merged.source()).isEqualTo("refs/pull/12/merge");
        assertThat(merged.target()).isEmpty();
        assertThat(merged.url()).isEqualTo(CLOUD_URL + "/Sample%20Project/pullrequest/77");
        assertThat(merged.reviewers())
                .extracting(Reviewer::decision)
                .containsExactly(
                        ReviewDecision.APPROVE_WITH_SUGGESTIONS,
                        ReviewDecision.RESET,
                        ReviewDecision.REJECT,
                        ReviewDecision.RESET);
        assertThat(merged.reviewers()).extracting(Reviewer::isRequired).containsOnly(false);
        PullRequestSummary closed = prs.get(1);
        assertThat(closed.state()).isEqualTo(PullRequestState.CLOSED);
        assertThat(closed.target()).isEqualTo("refs/tags/v1");
        assertThat(closed.commentCount()).isZero();
        server.verify();
    }

    @Test
    void lastActivityIsNeverBeforeCreation() {
        respond(pullRequestsUrl(10, 0), fixture("pull-requests-page-2.json"));
        respond(
                threadsUrl(REPO_A, 39),
                "{\"value\":[{\"lastUpdatedDate\":\"2020-01-01T00:00:00Z\",\"comments\":null}]}");

        PullRequestSummary pr = reader.openPullRequests(TARGET, SECRET, LIMITS).getFirst();

        assertThat(pr.updatedAt()).isEqualTo(pr.createdAt());
        assertThat(pr.commentCount()).isZero();
    }

    @Test
    void deletedNewerThreadDoesNotAdvanceLastActivity() {
        respond(pullRequestsUrl(10, 0), fixture("pull-requests-page-2.json"));
        respond(
                threadsUrl(REPO_A, 39),
                """
                {"value":[
                  {"lastUpdatedDate":"2026-12-10T08:00:00Z","isDeleted":false,"comments":[{"commentType":"text","isDeleted":false}]},
                  {"lastUpdatedDate":"2026-12-15T12:00:00Z","isDeleted":true,"comments":[{"commentType":"text","isDeleted":false}]}
                ]}
                """);

        PullRequestSummary pr = reader.openPullRequests(TARGET, SECRET, LIMITS).getFirst();

        assertThat(pr.updatedAt()).isEqualTo(Instant.parse("2026-12-10T08:00:00Z"));
        assertThat(pr.commentCount()).isEqualTo(1);
    }

    @Test
    void encodedServerUrlIsNotEncodedTwice() {
        var pr =
                new AzureDevOpsPullRequestMapper.AdoPullRequest(
                        7L,
                        "Title",
                        false,
                        "active",
                        new AzureDevOpsPullRequestMapper.AdoRepository(REPO_A, "repo"),
                        null,
                        List.of(),
                        "refs/heads/feat",
                        "refs/heads/main",
                        Instant.parse("2026-12-10T00:00:00Z"));
        PullRequestSummary summary =
                new AzureDevOpsPullRequestMapperImpl()
                        .toSummary(
                                pr,
                                AzureDevOpsThreadReader.Activity.NONE,
                                "https://srv/My%20Coll",
                                PROJECT);
        assertThat(summary.url())
                .isEqualTo("https://srv/My%20Coll/Sample%20Project/_git/repo/pullrequest/7");
    }

    @Test
    void specialCharactersInRepoNameDoNotCorruptWebUrl() {
        var specialRepo =
                new AzureDevOpsPullRequestMapper.AdoPullRequest(
                        55L,
                        "Title",
                        false,
                        "active",
                        new AzureDevOpsPullRequestMapper.AdoRepository(REPO_A, "a?b#c"),
                        null,
                        List.of(),
                        "refs/heads/feat",
                        "refs/heads/main",
                        Instant.parse("2026-12-10T00:00:00Z"));
        PullRequestSummary encoded =
                new AzureDevOpsPullRequestMapperImpl()
                        .toSummary(
                                specialRepo,
                                AzureDevOpsThreadReader.Activity.NONE,
                                CLOUD_URL,
                                PROJECT);
        assertThat(encoded.url())
                .isEqualTo(CLOUD_URL + "/Sample%20Project/_git/a%3Fb%23c/pullrequest/55");

        for (String unsafe : List.of(".", "..", "a/b", "a\\b")) {
            var unsafePr =
                    new AzureDevOpsPullRequestMapper.AdoPullRequest(
                            56L,
                            "Title",
                            false,
                            "active",
                            new AzureDevOpsPullRequestMapper.AdoRepository(REPO_A, unsafe),
                            null,
                            List.of(),
                            "refs/heads/feat",
                            "refs/heads/main",
                            Instant.parse("2026-12-10T00:00:00Z"));
            PullRequestSummary summary =
                    new AzureDevOpsPullRequestMapperImpl()
                            .toSummary(
                                    unsafePr,
                                    AzureDevOpsThreadReader.Activity.NONE,
                                    CLOUD_URL,
                                    PROJECT);
            assertThat(summary.url()).isEqualTo(CLOUD_URL + "/Sample%20Project/pullrequest/56");
        }
    }

    @ParameterizedTest
    @CsvSource({
        "10, APPROVE",
        "5, APPROVE_WITH_SUGGESTIONS",
        "0, RESET",
        "-5, WAIT",
        "-10, REJECT",
        "7, RESET",
        ", RESET"
    })
    void votesMapToNeutralDecisions(Integer vote, ReviewDecision expected) {
        assertThat(AzureDevOpsPullRequestMapper.decision(vote)).isEqualTo(expected);
    }

    @ParameterizedTest
    @CsvSource({"active, OPEN", "completed, MERGED", "abandoned, CLOSED", "notSet, OPEN", ", OPEN"})
    void statusesMapToNeutralStates(String status, PullRequestState expected) {
        assertThat(AzureDevOpsPullRequestMapper.state(status)).isEqualTo(expected);
    }
}
