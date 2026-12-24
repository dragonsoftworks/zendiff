package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReader.Limits;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTransport.StatusFailure;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.ProjectSummary;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.util.UriBuilderFactory;

import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Wires the real Azure DevOps probe, pull request reader, thread reader and mapping code to an
 * in-memory {@link AzureDevOpsApi} backed by {@code azuredevops/*.json} test fixtures.
 */
public final class AzureDevOpsFixtureClient {

    private static final int FIXTURE_PAGE_SIZE = 2;

    /** The inbox fixture's draft pull request: its detail is the draft variant. */
    private static final long DRAFT_PULL_REQUEST_ID = 41;

    private static final long PR_WITH_MIXED_THREADS = 42L;
    private static final Limits FIXTURE_LIMITS =
            new Limits(
                    FIXTURE_PAGE_SIZE,
                    AzureDevOpsPullRequestReader.LIMITS.maxPages(),
                    AzureDevOpsPullRequestReader.LIMITS.maxTotalChars(),
                    AzureDevOpsPullRequestReader.LIMITS.parallelism(),
                    AzureDevOpsPullRequestReader.LIMITS.maxThreadCalls(),
                    AzureDevOpsPullRequestReader.LIMITS.maxTotalThreadBytes());

    public final AtomicReference<Outcome> outcome = new AtomicReference<>(Outcome.OK);
    public final AtomicReference<Duration> retryAfter = new AtomicReference<>();
    public final AzureDevOpsClient client;

    private final AzureDevOpsPullRequestReader pullRequests;

    public AzureDevOpsFixtureClient() {
        AzureDevOpsHttp http =
                new AzureDevOpsHttp(new FixtureApi(outcome, retryAfter), Clock.systemUTC());
        JsonMapper json = JsonMapper.builder().build();
        AzureDevOpsConnectionProbe probe =
                new AzureDevOpsConnectionProbe(http, json, new AzureDevOpsUserMapperImpl());
        this.pullRequests =
                new AzureDevOpsPullRequestReader(
                        http,
                        json,
                        new AzureDevOpsThreadReader(http, json),
                        new AzureDevOpsPullRequestMapperImpl());
        this.client =
                new AzureDevOpsClient(
                        probe,
                        new AzureDevOpsProjectReader(http, json),
                        pullRequests,
                        new AzureDevOpsWriter(http, json, new AzureDevOpsThreadMapperImpl()),
                        new AzureDevOpsRevisionReader(
                                http, json, new AzureDevOpsRevisionMapperImpl()),
                        new AzureDevOpsReviewThreadReader(
                                http, json, new AzureDevOpsThreadMapperImpl()),
                        new AzureDevOpsContentReader(http));
    }

    /** The production provider wired to this fixture client. */
    public PullRequestProvider provider() {
        return new AzureDevOpsService(client);
    }

    public ConnectionCheck check(ConnectionTarget target, String secret) {
        return client.check(target, secret);
    }

    public CurrentUser currentUser(ConnectionTarget target, String secret) {
        return client.currentUser(target, secret);
    }

    public List<ProjectSummary> projects(ConnectionTarget target, String secret) {
        return client.projects(target, secret);
    }

    public List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret) {
        return pullRequests.openPullRequests(target, secret, FIXTURE_LIMITS);
    }

    @RequiredArgsConstructor
    private static final class FixtureApi implements AzureDevOpsApi {

        private final AtomicReference<Outcome> outcome;
        private final AtomicReference<Duration> retryAfter;

        @Override
        public ResponseEntity<byte[]> connectionData(
                UriBuilderFactory base, String authorization, int maxBodyBytes) {
            return switch (outcome.get()) {
                case OK, PROJECT_NOT_FOUND, NOT_FOUND ->
                        json(HttpStatus.OK, "connection-data-ok.json");
                case UNAUTHORIZED -> json(HttpStatus.UNAUTHORIZED, "unauthorized.json");
                case MISSING_SCOPE -> json(HttpStatus.FORBIDDEN, "code-probe-forbidden.json");
                case THROTTLED -> throw throttled();
                case UNREACHABLE -> json(HttpStatus.SERVICE_UNAVAILABLE, "server-error.json");
            };
        }

        @Override
        public ResponseEntity<byte[]> projects(
                UriBuilderFactory base,
                int top,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            ResponseEntity<byte[]> page = respondOrFail("projects-page-1.json");
            return page.getStatusCode().is2xxSuccessful()
                    ? ResponseEntity.ok()
                            .contentType(MediaType.APPLICATION_JSON)
                            .header(AzureDevOpsProjectReader.CONTINUATION_HEADER, "next")
                            .body(page.getBody())
                    : page;
        }

        @Override
        public ResponseEntity<byte[]> projectsPage(
                UriBuilderFactory base,
                int top,
                String continuationToken,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return respondOrFail("projects-page-2.json");
        }

        @Override
        public ResponseEntity<byte[]> project(
                UriBuilderFactory base,
                String project,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return respondOrFail("project-ok.json");
        }

        @Override
        public ResponseEntity<byte[]> repositories(
                UriBuilderFactory base,
                String project,
                int top,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return respondOrFail("repositories-ok.json");
        }

        @Override
        public ResponseEntity<byte[]> pullRequests(
                UriBuilderFactory base,
                String project,
                int top,
                int skip,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            String page =
                    switch (skip) {
                        case 0 -> "pull-requests-page-1.json";
                        case FIXTURE_PAGE_SIZE -> "pull-requests-page-2.json";
                        default -> "pull-requests-empty.json";
                    };
            return respondOrFail(page);
        }

        @Override
        public ResponseEntity<byte[]> threads(
                UriBuilderFactory base,
                String project,
                String repositoryId,
                long pullRequestId,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            String name =
                    pullRequestId == PR_WITH_MIXED_THREADS
                            ? "threads-mixed.json"
                            : "threads-empty.json";
            return respondOrFail(name);
        }

        @Override
        public ResponseEntity<byte[]> pullRequest(
                UriBuilderFactory base,
                String project,
                String repositoryId,
                long pullRequestId,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return respondOrFail(
                    pullRequestId == DRAFT_PULL_REQUEST_ID
                            ? "pull-request-detail-draft.json"
                            : "pull-request-detail.json");
        }

        @Override
        public ResponseEntity<byte[]> iterations(
                UriBuilderFactory base,
                String project,
                String repositoryId,
                long pullRequestId,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return respondOrFail("iterations.json");
        }

        @Override
        public ResponseEntity<byte[]> iterationChanges(
                UriBuilderFactory base,
                String project,
                String repositoryId,
                long pullRequestId,
                String iterationId,
                int top,
                int skip,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return respondOrFail(
                    skip == 0 ? "iteration-changes-page-1.json" : "iteration-changes-page-2.json");
        }

        @Override
        public ResponseEntity<byte[]> blob(
                UriBuilderFactory base,
                String project,
                String repositoryId,
                String objectId,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return respondOrFail("blob-text.bin");
        }

        @Override
        public ResponseEntity<byte[]> item(
                UriBuilderFactory base,
                String project,
                String repositoryId,
                String path,
                String commitId,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return respondOrFail("blob-text.bin");
        }

        @Override
        public ResponseEntity<byte[]> createThread(
                UriBuilderFactory base,
                String project,
                String repositoryId,
                long pullRequestId,
                String apiVersion,
                String authorization,
                int maxBodyBytes,
                String body) {
            throw new UnsupportedOperationException("writes are covered by AzureDevOpsWriterTest");
        }

        @Override
        public ResponseEntity<byte[]> createComment(
                UriBuilderFactory base,
                String project,
                String repositoryId,
                long pullRequestId,
                long threadId,
                String apiVersion,
                String authorization,
                int maxBodyBytes,
                String body) {
            throw new UnsupportedOperationException("writes are covered by AzureDevOpsWriterTest");
        }

        @Override
        public ResponseEntity<byte[]> updateThread(
                UriBuilderFactory base,
                String project,
                String repositoryId,
                long pullRequestId,
                long threadId,
                String apiVersion,
                String authorization,
                int maxBodyBytes,
                String body) {
            throw new UnsupportedOperationException("writes are covered by AzureDevOpsWriterTest");
        }

        @Override
        public ResponseEntity<byte[]> vote(
                UriBuilderFactory base,
                String project,
                String repositoryId,
                long pullRequestId,
                String reviewerId,
                String apiVersion,
                String authorization,
                int maxBodyBytes,
                String body) {
            throw new UnsupportedOperationException("writes are covered by AzureDevOpsWriterTest");
        }

        private ResponseEntity<byte[]> respondOrFail(String okFixture) {
            return switch (outcome.get()) {
                case OK -> json(HttpStatus.OK, okFixture);
                case UNAUTHORIZED -> json(HttpStatus.UNAUTHORIZED, "unauthorized.json");
                case MISSING_SCOPE -> json(HttpStatus.FORBIDDEN, "code-probe-forbidden.json");
                case PROJECT_NOT_FOUND, NOT_FOUND ->
                        json(HttpStatus.NOT_FOUND, "project-not-found.json");
                case THROTTLED -> throw throttled();
                case UNREACHABLE -> json(HttpStatus.SERVICE_UNAVAILABLE, "server-error.json");
            };
        }

        private StatusFailure throttled() {
            Duration retry = retryAfter.get();
            String header = retry == null ? null : String.valueOf(retry.toSeconds());
            return new StatusFailure(HttpStatus.TOO_MANY_REQUESTS.value(), header);
        }

        private static ResponseEntity<byte[]> json(HttpStatus status, String fixture) {
            byte[] body = AzureDevOpsTestSupport.fixture(fixture).getBytes(StandardCharsets.UTF_8);
            return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON).body(body);
        }
    }
}
