package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ProbeResult;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.jspecify.annotations.Nullable;

import tools.jackson.core.JacksonException;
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
@Slf4j
@RequiredArgsConstructor
class AzureDevOpsThreadReader {

    private static final String SYSTEM_COMMENT = "system";

    private final AzureDevOpsHttp http;
    private final JsonMapper json;

    Activity activity(
            ValidatedTarget target,
            String repositoryId,
            long pullRequestId,
            AtomicLong threadBytes,
            long maxTotalThreadBytes) {
        if (!AzureDevOpsHttp.isSafeSegment(repositoryId)) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid repository id");
        }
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
        return parse(result.body(), target.host());
    }

    private Activity parse(String body, String host) {
        ThreadList list;
        try {
            list = json.readValue(body, ThreadList.class);
        } catch (JacksonException e) {
            log.debug("Azure DevOps threads response was not valid JSON on {}", host);
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid threads JSON", e);
        }
        if (list == null || list.value() == null) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid threads JSON");
        }
        List<AdoThread> threads = list.value().stream().filter(Objects::nonNull).toList();
        int comments =
                threads.stream()
                        .filter(t -> !Boolean.TRUE.equals(t.isDeleted()))
                        .mapToInt(AzureDevOpsThreadReader::peopleComments)
                        .sum();
        Instant last =
                threads.stream()
                        .filter(t -> !Boolean.TRUE.equals(t.isDeleted()))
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
                        .filter(c -> !SYSTEM_COMMENT.equalsIgnoreCase(c.commentType()))
                        .count();
    }

    /** Comment count and the last thread change; {@code lastUpdated} is null without threads. */
    record Activity(int commentCount, @Nullable Instant lastUpdated) {
        static final Activity NONE = new Activity(0, null);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record ThreadList(List<AdoThread> value) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoThread(
            Instant lastUpdatedDate, Boolean isDeleted, List<AdoComment> comments) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoComment(String commentType, Boolean isDeleted) {}
}
