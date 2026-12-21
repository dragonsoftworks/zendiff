package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.DemoWorld.DemoProject;
import com.dragonsoftworks.zendiff.azuredevops.internal.DemoWorld.DemoPullRequest;

import lombok.RequiredArgsConstructor;

import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.util.UriBuilderFactory;

import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.List;
import java.util.function.Function;

/**
 * Wires the real Azure DevOps readers to an in-memory {@link AzureDevOpsApi} backed by the {@link
 * DemoWorld} data set of {@code make demo}. The project name of a request picks the project.
 */
public final class AzureDevOpsDemoClient {

    private static final String USER_ID = "11111111-2222-3333-4444-555555555555";
    private static final String CONNECTION_DATA =
            "{\"authenticatedUser\":{\"id\":\""
                    + USER_ID
                    + "\",\"providerDisplayName\":\"Alex Reviewer\",\"isActive\":true},"
                    + "\"authorizedUser\":{\"id\":\""
                    + USER_ID
                    + "\",\"providerDisplayName\":\"Alex Reviewer\",\"isActive\":true}}";

    public final AzureDevOpsClient client;

    public AzureDevOpsDemoClient(
            DemoWorld world,
            AzureDevOpsPullRequestMapper pullRequestMapper,
            AzureDevOpsUserMapper userMapper,
            AzureDevOpsThreadMapper threadMapper,
            AzureDevOpsRevisionMapper revisionMapper) {
        AzureDevOpsHttp http = new AzureDevOpsHttp(new DemoApi(world), Clock.systemUTC());
        JsonMapper json = JsonMapper.builder().build();
        AzureDevOpsPullRequestReader pullRequests =
                new AzureDevOpsPullRequestReader(
                        http, json, new AzureDevOpsThreadReader(http, json), pullRequestMapper);
        this.client =
                new AzureDevOpsClient(
                        new AzureDevOpsConnectionProbe(http, json, userMapper),
                        new AzureDevOpsProjectReader(http, json),
                        pullRequests,
                        new AzureDevOpsWriter(http, json, threadMapper),
                        new AzureDevOpsRevisionReader(http, json, revisionMapper),
                        new AzureDevOpsReviewThreadReader(http, json, threadMapper),
                        new AzureDevOpsContentReader(http));
    }

    /** Replaces the {@link AzureDevOpsApi} HTTP proxy with the in-memory demo API. */
    public static BeanPostProcessor apiPostProcessor(DemoWorld world) {
        return new DemoApiPostProcessor(world);
    }

    private record DemoApiPostProcessor(DemoWorld world) implements BeanPostProcessor {
        @Override
        public Object postProcessAfterInitialization(Object bean, String beanName) {
            return bean instanceof AzureDevOpsApi ? new DemoApi(world) : bean;
        }
    }

    @RequiredArgsConstructor
    private static final class DemoApi implements AzureDevOpsApi {

        private final DemoWorld world;

        @Override
        public ResponseEntity<byte[]> connectionData(
                UriBuilderFactory base, String authorization, int maxBodyBytes) {
            return ok(CONNECTION_DATA);
        }

        @Override
        public ResponseEntity<byte[]> projects(
                UriBuilderFactory base,
                int top,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return ok(world.projectsJson());
        }

        @Override
        public ResponseEntity<byte[]> projectsPage(
                UriBuilderFactory base,
                int top,
                String continuationToken,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return ok("{\"count\":0,\"value\":[]}");
        }

        @Override
        public ResponseEntity<byte[]> project(
                UriBuilderFactory base,
                String project,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return inProject(project, DemoProject::projectJson);
        }

        @Override
        public ResponseEntity<byte[]> repositories(
                UriBuilderFactory base,
                String project,
                int top,
                String apiVersion,
                String authorization,
                int maxBodyBytes) {
            return inProject(project, DemoProject::repositoriesJson);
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
            return inProject(
                    project,
                    p -> {
                        List<DemoPullRequest> all = p.pullRequests();
                        List<String> page =
                                all.stream()
                                        .skip(skip)
                                        .limit(top)
                                        .map(DemoPullRequest::listJson)
                                        .toList();
                        return "{\"count\":"
                                + page.size()
                                + ",\"value\":["
                                + String.join(",", page)
                                + "]}";
                    });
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
            return inPullRequest(project, pullRequestId, DemoPullRequest::threadsJson);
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
            return inPullRequest(project, pullRequestId, DemoPullRequest::detailJson);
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
            return inPullRequest(project, pullRequestId, DemoPullRequest::iterationsJson);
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
            if (skip > 0) {
                return ok("{\"changeEntries\":[]}");
            }
            return inPullRequest(
                    project,
                    pullRequestId,
                    pr ->
                            pr.changesByIteration()
                                    .getOrDefault(iterationId, "{\"changeEntries\":[]}"));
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
            return world.blob(objectId)
                    .map(bytes ->
                            ResponseEntity.ok()
                                    .contentType(MediaType.APPLICATION_OCTET_STREAM)
                                    .body(bytes))
                    .orElseGet(DemoApi::notFound);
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
            return world.item(project, path, commitId)
                    .map(bytes ->
                            ResponseEntity.ok()
                                    .contentType(MediaType.APPLICATION_OCTET_STREAM)
                                    .body(bytes))
                    .orElseGet(DemoApi::notFound);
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
            return write(project, pullRequestId, pr -> pr.createThread(body));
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
            return write(project, pullRequestId, pr -> pr.createComment(threadId, body));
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
            return write(project, pullRequestId, pr -> pr.updateThread(threadId, body));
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
            return write(project, pullRequestId, pr -> pr.vote(reviewerId, body));
        }

        private ResponseEntity<byte[]> inProject(
                String project, Function<DemoProject, String> read) {
            return world.project(project).map(p -> ok(read.apply(p))).orElseGet(DemoApi::notFound);
        }

        private ResponseEntity<byte[]> inPullRequest(
                String project, long id, Function<DemoPullRequest, String> read) {
            return world.project(project)
                    .flatMap(p -> p.pullRequest(id))
                    .map(pr -> ok(read.apply(pr)))
                    .orElseGet(DemoApi::notFound);
        }

        /** Applies a write in memory; a null result means the thread does not exist. */
        private ResponseEntity<byte[]> write(
                String project, long id, Function<DemoPullRequest, String> change) {
            return world.project(project)
                    .flatMap(p -> p.pullRequest(id))
                    .map(change)
                    .map(DemoApi::ok)
                    .orElseGet(DemoApi::notFound);
        }

        private static ResponseEntity<byte[]> ok(String body) {
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body.getBytes(StandardCharsets.UTF_8));
        }

        private static ResponseEntity<byte[]> notFound() {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body("{\"message\":\"not found\"}".getBytes(StandardCharsets.UTF_8));
        }
    }
}
