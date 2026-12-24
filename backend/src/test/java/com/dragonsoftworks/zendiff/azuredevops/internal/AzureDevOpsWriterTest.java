package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.BASIC_AUTH;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;
import com.dragonsoftworks.zendiff.shared.provider.Comment;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.NewThread;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Side;
import com.dragonsoftworks.zendiff.shared.provider.ThreadAnchor;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.client.response.DefaultResponseCreator;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.Duration;

/** Request bodies, response mapping and error mapping of the Azure DevOps writes. */
class AzureDevOpsWriterTest {

    private static final ConnectionTarget TARGET =
            new ConnectionTarget(CLOUD_URL, AzureDevOpsTestSupport.PROJECT);
    private static final PullRequestRef REF = new PullRequestRef("repo-1", 42);
    private static final String PR_URL =
            CLOUD_URL + "/Sample%20Project/_apis/git/repositories/repo-1/pullRequests/42";
    private static final String QUERY = "?api-version=7.1";
    private static final String PATH = "/src/app/inbox/filter.ts";

    private MockRestServiceServer server;
    private AzureDevOpsWriter writer;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder, AzureDevOpsTestSupport.JSON);
        server = MockRestServiceServer.bindTo(builder).build();
        writer =
                new AzureDevOpsWriter(
                        new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), Clock.systemUTC()),
                        JsonMapper.builder().build(),
                        new AzureDevOpsThreadMapperImpl());
    }

    @Test
    void createsLineThreadOnTheRightSide() {
        server.expect(requestTo(PR_URL + "/threads" + QUERY))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andExpect(header(HttpHeaders.CONTENT_TYPE, "application/json"))
                .andExpect(jsonPath("$.status").value("active"))
                .andExpect(jsonPath("$.comments.length()").value(1))
                .andExpect(jsonPath("$.comments[0].parentCommentId").value(0))
                .andExpect(jsonPath("$.comments[0].commentType").value("text"))
                .andExpect(jsonPath("$.comments[0].content").value("Extract a helper."))
                .andExpect(jsonPath("$.threadContext.filePath").value(PATH))
                .andExpect(jsonPath("$.threadContext.rightFileStart.line").value(10))
                .andExpect(jsonPath("$.threadContext.rightFileStart.offset").value(1))
                .andExpect(jsonPath("$.threadContext.rightFileEnd.line").value(12))
                .andExpect(jsonPath("$.threadContext.rightFileEnd.offset").value(1))
                .andExpect(jsonPath("$.threadContext.leftFileStart").doesNotExist())
                .andExpect(jsonPath("$.threadContext.leftFileEnd").doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.pullRequestThreadContext.iterationContext"
                                                + ".firstComparingIteration")
                                .value(1))
                .andExpect(
                        jsonPath(
                                        "$.pullRequestThreadContext.iterationContext"
                                                + ".secondComparingIteration")
                                .value(2))
                .andExpect(jsonPath("$.pullRequestThreadContext.changeTrackingId").value(7))
                .andRespond(
                        withSuccess(fixture("thread-created.json"), MediaType.APPLICATION_JSON));

        CommentThread thread =
                writer.createThread(
                        TARGET,
                        SECRET,
                        REF,
                        new NewThread(
                                new ThreadAnchor(AnchorKind.LINE, PATH, Side.RIGHT, 10, 12),
                                "2",
                                "7",
                                "Extract a helper."));

        server.verify();
        assertThat(thread.id()).isEqualTo("209");
        assertThat(thread.status()).isEqualTo(ThreadStatus.OPEN);
        assertThat(thread.revisionId()).isEqualTo("2");
        assertThat(thread.anchor())
                .isEqualTo(new ThreadAnchor(AnchorKind.LINE, PATH, Side.RIGHT, 10, 10));
        assertThat(thread.comments()).hasSize(1);
        assertThat(thread.comments().get(0).parentId()).isNull();
        assertThat(thread.comments().get(0).author().displayName()).isEqualTo("Alex Reviewer");
    }

    @Test
    void omitsChangeTrackingIdWhenUnknownAndUsesLeftFields() {
        server.expect(requestTo(PR_URL + "/threads" + QUERY))
                .andExpect(jsonPath("$.threadContext.leftFileStart.line").value(3))
                .andExpect(jsonPath("$.threadContext.leftFileEnd.line").value(3))
                .andExpect(jsonPath("$.threadContext.rightFileStart").doesNotExist())
                .andExpect(jsonPath("$.threadContext.rightFileEnd").doesNotExist())
                .andExpect(jsonPath("$.pullRequestThreadContext.changeTrackingId").doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.pullRequestThreadContext.iterationContext"
                                                + ".secondComparingIteration")
                                .value(5))
                .andRespond(
                        withSuccess(fixture("thread-created.json"), MediaType.APPLICATION_JSON));

        writer.createThread(
                TARGET,
                SECRET,
                REF,
                new NewThread(
                        new ThreadAnchor(AnchorKind.LINE, PATH, Side.LEFT, 3, 3), "5", null, "x"));

        server.verify();
    }

    @Test
    void createsFileLevelThreadWithoutLines() {
        server.expect(requestTo(PR_URL + "/threads" + QUERY))
                .andExpect(jsonPath("$.threadContext.filePath").value(PATH))
                .andExpect(jsonPath("$.threadContext.rightFileStart").doesNotExist())
                .andExpect(jsonPath("$.threadContext.leftFileStart").doesNotExist())
                .andExpect(jsonPath("$.pullRequestThreadContext.changeTrackingId").doesNotExist())
                .andRespond(
                        withSuccess(fixture("thread-created.json"), MediaType.APPLICATION_JSON));

        writer.createThread(
                TARGET,
                SECRET,
                REF,
                new NewThread(
                        new ThreadAnchor(AnchorKind.FILE, PATH, null, null, null), "2", null, "x"));

        server.verify();
    }

    @Test
    void createsPullRequestLevelThreadWithoutContexts() {
        server.expect(requestTo(PR_URL + "/threads" + QUERY))
                .andExpect(jsonPath("$.status").value("active"))
                .andExpect(jsonPath("$.comments[0].content").value("Looks good overall."))
                .andExpect(jsonPath("$.threadContext").doesNotExist())
                .andExpect(jsonPath("$.pullRequestThreadContext").doesNotExist())
                .andRespond(
                        withSuccess(fixture("thread-created.json"), MediaType.APPLICATION_JSON));

        writer.createThread(
                TARGET,
                SECRET,
                REF,
                new NewThread(
                        new ThreadAnchor(AnchorKind.PULL_REQUEST, null, null, null, null),
                        null,
                        null,
                        "Looks good overall."));

        server.verify();
    }

    @Test
    void repliesToTheGivenParent() {
        server.expect(requestTo(PR_URL + "/threads/201/comments" + QUERY))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.parentCommentId").value(3))
                .andExpect(jsonPath("$.content").value("Done"))
                .andExpect(jsonPath("$.commentType").value("text"))
                .andRespond(
                        withSuccess(fixture("comment-created.json"), MediaType.APPLICATION_JSON));

        Comment comment = writer.reply(TARGET, SECRET, REF, "201", "3", "Done");

        server.verify();
        assertThat(comment.id()).isEqualTo("4");
        assertThat(comment.parentId()).isEqualTo("1");
        assertThat(comment.system()).isFalse();
    }

    @Test
    void repliesToTheFirstCommentWithoutParent() {
        server.expect(requestTo(PR_URL + "/threads/201/comments" + QUERY))
                .andExpect(jsonPath("$.parentCommentId").value(1))
                .andRespond(
                        withSuccess(fixture("comment-created.json"), MediaType.APPLICATION_JSON));

        writer.reply(TARGET, SECRET, REF, "201", null, "Done");

        server.verify();
    }

    @Test
    void mapsThreadStatusesAndIgnoresTheResponseBody() {
        for (ThreadStatus status : ThreadStatus.values()) {
            server.reset();
            String wire =
                    switch (status) {
                        case OPEN -> "active";
                        case RESOLVED -> "fixed";
                        case WONT_FIX -> "wontFix";
                    };
            server.expect(requestTo(PR_URL + "/threads/201" + QUERY))
                    .andExpect(method(HttpMethod.PATCH))
                    .andExpect(jsonPath("$.status").value(wire))
                    .andRespond(
                            withSuccess(
                                    fixture("thread-status-patched.json"),
                                    MediaType.APPLICATION_JSON));

            writer.setThreadStatus(TARGET, SECRET, REF, "201", status);

            server.verify();
        }
    }

    @Test
    void mapsDecisionsToVotes() {
        record Case(ReviewDecision decision, int vote) {}
        for (Case c :
                new Case[] {
                    new Case(ReviewDecision.APPROVE, 10),
                    new Case(ReviewDecision.APPROVE_WITH_SUGGESTIONS, 5),
                    new Case(ReviewDecision.RESET, 0),
                    new Case(ReviewDecision.WAIT, -5),
                    new Case(ReviewDecision.REJECT, -10)
                }) {
            server.reset();
            server.expect(requestTo(PR_URL + "/reviewers/rev-1" + QUERY))
                    .andExpect(method(HttpMethod.PUT))
                    .andExpect(jsonPath("$.vote").value(c.vote()))
                    .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

            writer.setDecision(TARGET, SECRET, REF, "rev-1", c.decision());

            server.verify();
        }
    }

    @Test
    void forbiddenWriteIsMissingScopeNeverUnauthorized() {
        server.expect(requestTo(PR_URL + "/threads/201" + QUERY))
                .andRespond(
                        withStatus(HttpStatus.FORBIDDEN)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("write-forbidden.json")));

        assertThatThrownBy(
                        () -> writer.setThreadStatus(TARGET, SECRET, REF, "201", ThreadStatus.OPEN))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        f -> {
                            assertThat(f.getOutcome()).isEqualTo(Outcome.MISSING_SCOPE);
                            assertThat(f.getMessage())
                                    .contains(AzureDevOpsWriter.WRITE_SCOPE)
                                    .doesNotContain(SECRET)
                                    .doesNotContain("TF401027");
                        });
    }

    @Test
    void mapsOtherFailureStatuses() {
        record Case(HttpStatus status, String retryAfter, Outcome outcome, Duration delay) {}
        for (Case c :
                new Case[] {
                    new Case(HttpStatus.UNAUTHORIZED, null, Outcome.UNAUTHORIZED, null),
                    new Case(
                            HttpStatus.TOO_MANY_REQUESTS,
                            "7",
                            Outcome.THROTTLED,
                            Duration.ofSeconds(7)),
                    new Case(HttpStatus.SERVICE_UNAVAILABLE, "9", Outcome.UNREACHABLE, null),
                    new Case(HttpStatus.SERVICE_UNAVAILABLE, null, Outcome.UNREACHABLE, null),
                    new Case(HttpStatus.NOT_FOUND, null, Outcome.NOT_FOUND, null)
                }) {
            server.reset();
            DefaultResponseCreator response = withStatus(c.status());
            if (c.retryAfter() != null) {
                response.header(HttpHeaders.RETRY_AFTER, c.retryAfter());
            }
            server.expect(requestTo(PR_URL + "/reviewers/rev-1" + QUERY)).andRespond(response);

            assertThatThrownBy(() ->
                            writer.setDecision(
                                    TARGET, SECRET, REF, "rev-1", ReviewDecision.APPROVE))
                    .isInstanceOfSatisfying(
                            ProviderFailure.class,
                            f -> {
                                assertThat(f.getOutcome()).isEqualTo(c.outcome());
                                assertThat(f.getRetryAfter()).isEqualTo(c.delay());
                                assertThat(f.getMessage()).doesNotContain(SECRET);
                            });
        }
    }
}
