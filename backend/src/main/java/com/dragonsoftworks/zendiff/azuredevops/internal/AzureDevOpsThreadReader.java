package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ProbeResult;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsThreadMapper.AdoThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;

import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Reads the comment threads of one pull request and keeps only what the inbox shows: how many
 * comments people wrote and when the last thread changed. The body is capped at {@link
 * AzureDevOpsHttp#MAX_LIST_BODY_BYTES}.
 */
@RequiredArgsConstructor
class AzureDevOpsThreadReader {

    private final AzureDevOpsHttp http;
    private final JsonMapper json;

    Activity activity(
            ValidatedTarget target,
            String repositoryId,
            long pullRequestId,
            AtomicLong threadBytes,
            long maxTotalThreadBytes) {
        AzureDevOpsHttp.requireSafeRepositoryId(repositoryId);
        ProbeResult result =
                http.execute(
                        target,
                        "threads",
                        Outcome.NOT_FOUND,
                        api ->
                                api.threads(
                                        target.uriFactory(),
                                        target.project(),
                                        repositoryId,
                                        pullRequestId,
                                        AzureDevOpsClient.API_VERSION,
                                        target.authHeader(),
                                        AzureDevOpsHttp.MAX_LIST_BODY_BYTES));
        if (result.rejection() != null) {
            // The list call just found this pull request; a 404 now means it went away since.
            if (result.rejection().outcome() == Outcome.NOT_FOUND) {
                return Activity.NONE;
            }
            throw AzureDevOpsHttp.toFailure(result.rejection());
        }
        if (threadBytes.addAndGet(result.byteLength()) > maxTotalThreadBytes) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "pull request threads too large");
        }
        return parse(result.body());
    }

    private Activity parse(String body) {
        List<AdoThread> threads = AzureDevOpsThreadMapper.parseThreads(json, body);
        List<AdoThread> live =
                threads.stream().filter(t -> !Boolean.TRUE.equals(t.isDeleted())).toList();
        int comments = live.stream().mapToInt(AzureDevOpsThreadReader::peopleComments).sum();
        Instant last =
                live.stream()
                        .map(AdoThread::lastUpdatedDate)
                        .filter(Objects::nonNull)
                        .max(Instant::compareTo)
                        .orElse(null);
        return new Activity(comments, last);
    }

    private static int peopleComments(AdoThread thread) {
        return (int)
                Optional.ofNullable(thread.comments()).orElseGet(List::of).stream()
                        .filter(Objects::nonNull)
                        .filter(c -> !Boolean.TRUE.equals(c.isDeleted()))
                        .filter(c ->
                                !AzureDevOpsThreadMapper.SYSTEM_COMMENT.equalsIgnoreCase(
                                        c.commentType()))
                        .count();
    }

    /** Comment count and the last thread change; {@code lastUpdated} is null without threads. */
    record Activity(int commentCount, @Nullable Instant lastUpdated) {
        static final Activity NONE = new Activity(0, null);
    }
}
