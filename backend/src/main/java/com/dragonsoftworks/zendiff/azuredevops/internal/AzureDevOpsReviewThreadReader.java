package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsThreadMapper.AdoThread;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;

import lombok.RequiredArgsConstructor;

import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Objects;

/**
 * Reads all comment threads of a pull request with their anchors: pull request level (no context),
 * file level (path only) and line ranges on the left or right side. The revision of a thread is its
 * {@code secondComparingIteration}. Deleted comments and threads left without comments are dropped;
 * system threads are not resolvable.
 */
@RequiredArgsConstructor
class AzureDevOpsReviewThreadReader {

    private final AzureDevOpsHttp http;
    private final JsonMapper json;
    private final AzureDevOpsThreadMapper mapper;

    List<CommentThread> threads(ConnectionTarget target, String secret, PullRequestRef ref) {
        ValidatedTarget valid = AzureDevOpsHttp.requireValid(target, secret);
        AzureDevOpsHttp.requireSafeRepositoryId(ref.repositoryId());
        String body =
                http.text(
                        valid,
                        "threads",
                        api ->
                                api.threads(
                                        valid.uriFactory(),
                                        valid.project(),
                                        ref.repositoryId(),
                                        ref.id(),
                                        AzureDevOpsClient.API_VERSION,
                                        valid.authHeader(),
                                        AzureDevOpsHttp.MAX_LIST_BODY_BYTES));
        return AzureDevOpsThreadMapper.parseThreads(json, body).stream()
                .filter(AdoThread::isLive)
                .map(mapper::toThread)
                .filter(Objects::nonNull)
                .toList();
    }
}
