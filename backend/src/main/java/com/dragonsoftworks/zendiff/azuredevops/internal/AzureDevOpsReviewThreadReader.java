package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.shared.anchoring.Side;
import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;
import com.dragonsoftworks.zendiff.shared.provider.Comment;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.ThreadAnchor;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;

import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

/**
 * Reads all comment threads of a pull request with their anchors: pull request level (no context),
 * file level (path only) and line ranges on the left or right side. The revision of a thread is its
 * {@code secondComparingIteration}. Deleted comments and threads left without comments are dropped;
 * system threads are not resolvable.
 */
@RequiredArgsConstructor
class AzureDevOpsReviewThreadReader {

    private static final String SYSTEM_COMMENT = "system";

    private final AzureDevOpsHttp http;
    private final JsonMapper json;

    List<CommentThread> threads(ConnectionTarget target, String secret, PullRequestRef ref) {
        ValidatedTarget valid = AzureDevOpsHttp.requireValid(target, secret);
        if (!AzureDevOpsHttp.isSafeSegment(ref.repositoryId())) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid repository id");
        }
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
        ThreadList list = AzureDevOpsHttp.parse(json, body, ThreadList.class, "threads");
        if (list.value() == null) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid threads JSON");
        }
        return list.value().stream()
                .filter(Objects::nonNull)
                .filter(t -> !Boolean.TRUE.equals(t.isDeleted()))
                .map(this::toThread)
                .filter(Objects::nonNull)
                .toList();
    }

    private @Nullable CommentThread toThread(AdoThread thread) {
        List<AdoComment> live =
                thread.comments() == null
                        ? List.of()
                        : thread.comments().stream()
                                .filter(Objects::nonNull)
                                .filter(c -> !Boolean.TRUE.equals(c.isDeleted()))
                                .filter(c -> c.id() != null)
                                .toList();
        if (live.isEmpty() || thread.id() == null) {
            return null;
        }
        List<Comment> comments =
                live.stream().map(AzureDevOpsReviewThreadReader::toComment).toList();
        Instant updated =
                thread.lastUpdatedDate() != null
                        ? thread.lastUpdatedDate()
                        : comments.stream()
                                .map(Comment::updatedAt)
                                .max(Instant::compareTo)
                                .orElse(Instant.EPOCH);
        return new CommentThread(
                String.valueOf(thread.id()),
                anchor(thread.threadContext()),
                revision(thread.pullRequestThreadContext()),
                status(thread.status()),
                !comments.getFirst().system(),
                comments,
                updated);
    }

    private static Comment toComment(AdoComment c) {
        Instant published = c.publishedDate() != null ? c.publishedDate() : Instant.EPOCH;
        long parent = c.parentCommentId() == null ? 0 : c.parentCommentId();
        AdoAuthor author = c.author();
        return new Comment(
                String.valueOf(c.id()),
                parent <= 0 ? null : String.valueOf(parent),
                new Identity(
                        author == null || author.id() == null ? "" : author.id(),
                        author == null || author.displayName() == null ? "" : author.displayName(),
                        author != null && Boolean.TRUE.equals(author.isContainer())),
                c.content() == null ? "" : c.content(),
                published,
                c.lastUpdatedDate() != null ? c.lastUpdatedDate() : published,
                SYSTEM_COMMENT.equalsIgnoreCase(c.commentType()));
    }

    static ThreadAnchor anchor(@Nullable AdoThreadContext context) {
        if (context == null || context.filePath() == null || context.filePath().isBlank()) {
            return new ThreadAnchor(AnchorKind.PULL_REQUEST, null, null, null, null);
        }
        String path = context.filePath();
        boolean right = context.rightFileStart() != null;
        AdoPosition start = right ? context.rightFileStart() : context.leftFileStart();
        AdoPosition end = right ? context.rightFileEnd() : context.leftFileEnd();
        if (start == null || start.line() == null || start.line() < 1) {
            return new ThreadAnchor(AnchorKind.FILE, path, null, null, null);
        }
        int first = start.line();
        int last = end == null || end.line() == null ? first : Math.max(first, end.line());
        return new ThreadAnchor(AnchorKind.LINE, path, right ? Side.RIGHT : Side.LEFT, first, last);
    }

    private static @Nullable String revision(@Nullable AdoPullRequestContext context) {
        if (context == null
                || context.iterationContext() == null
                || context.iterationContext().secondComparingIteration() == null) {
            return null;
        }
        return String.valueOf(context.iterationContext().secondComparingIteration());
    }

    static ThreadStatus status(@Nullable String status) {
        return switch (status == null ? "" : status.toLowerCase(Locale.ROOT)) {
            case "fixed", "closed", "bydesign" -> ThreadStatus.RESOLVED;
            case "wontfix" -> ThreadStatus.WONT_FIX;
            default -> ThreadStatus.OPEN;
        };
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record ThreadList(List<AdoThread> value) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoThread(
            Long id,
            String status,
            Boolean isDeleted,
            Instant lastUpdatedDate,
            AdoThreadContext threadContext,
            AdoPullRequestContext pullRequestThreadContext,
            List<AdoComment> comments) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoThreadContext(
            String filePath,
            AdoPosition leftFileStart,
            AdoPosition leftFileEnd,
            AdoPosition rightFileStart,
            AdoPosition rightFileEnd) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoPosition(Integer line, Integer offset) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoPullRequestContext(AdoIterationContext iterationContext) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoIterationContext(
            Integer firstComparingIteration, Integer secondComparingIteration) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoComment(
            Long id,
            Long parentCommentId,
            String commentType,
            String content,
            Boolean isDeleted,
            Instant publishedDate,
            Instant lastUpdatedDate,
            AdoAuthor author) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoAuthor(String id, String displayName, Boolean isContainer) {}
}
