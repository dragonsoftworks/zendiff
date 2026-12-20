package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ProbeResult;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.shared.anchoring.Side;
import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;
import com.dragonsoftworks.zendiff.shared.provider.Comment;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.NewThread;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.ThreadAnchor;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;
import org.springframework.http.ResponseEntity;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.function.Function;

/**
 * Azure DevOps review writes: new threads, replies, thread status and the reviewer vote. A refused
 * write (403) is a missing {@code vso.code_write} scope, never a rejected credential.
 */
@RequiredArgsConstructor
class AzureDevOpsWriter {

    static final String WRITE_SCOPE = "vso.code_write";

    /** Comments of a freshly created thread: the first one has this parent. */
    private static final int NO_PARENT = 0;

    /** Azure DevOps numbers the comments of a thread from 1; the first one is the root. */
    private static final String FIRST_COMMENT_ID = "1";

    private static final String TEXT = "text";
    private static final String SYSTEM = "system";

    private final AzureDevOpsHttp http;
    private final JsonMapper json;

    CommentThread createThread(
            ConnectionTarget connection, String secret, PullRequestRef ref, NewThread thread) {
        ValidatedTarget target = target(connection, secret, ref);
        String body = createThreadBody(thread);
        ProbeResult result =
                write(
                        target,
                        "createThread",
                        api ->
                                api.createThread(
                                        target.uriFactory(),
                                        target.project(),
                                        ref.repositoryId(),
                                        ref.id(),
                                        AzureDevOpsClient.API_VERSION,
                                        target.authHeader(),
                                        AzureDevOpsHttp.MAX_BODY_BYTES,
                                        body));
        AdoThread created = parse(result.body(), AdoThread.class);
        CommentThread mapped = created == null ? null : map(created);
        if (mapped == null) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid created thread JSON");
        }
        return mapped;
    }

    Comment reply(
            ConnectionTarget connection,
            String secret,
            PullRequestRef ref,
            String threadId,
            @Nullable String parentId,
            String text) {
        ValidatedTarget target = target(connection, secret, ref);
        long thread = numeric(threadId, "thread id");
        ObjectNode body = json.createObjectNode();
        body.put("content", text);
        body.put(
                "parentCommentId",
                numeric(parentId == null ? FIRST_COMMENT_ID : parentId, "parent id"));
        body.put("commentType", TEXT);
        String payload = json.writeValueAsString(body);
        ProbeResult result =
                write(
                        target,
                        "reply",
                        api ->
                                api.createComment(
                                        target.uriFactory(),
                                        target.project(),
                                        ref.repositoryId(),
                                        ref.id(),
                                        thread,
                                        AzureDevOpsClient.API_VERSION,
                                        target.authHeader(),
                                        AzureDevOpsHttp.MAX_BODY_BYTES,
                                        payload));
        AdoComment created = parse(result.body(), AdoComment.class);
        Comment mapped = created == null ? null : map(created);
        if (mapped == null) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid created comment JSON");
        }
        return mapped;
    }

    void setThreadStatus(
            ConnectionTarget connection,
            String secret,
            PullRequestRef ref,
            String threadId,
            ThreadStatus status) {
        ValidatedTarget target = target(connection, secret, ref);
        long thread = numeric(threadId, "thread id");
        ObjectNode body = json.createObjectNode();
        body.put("status", wireStatus(status));
        String payload = json.writeValueAsString(body);
        write(
                target,
                "setThreadStatus",
                api ->
                        api.updateThread(
                                target.uriFactory(),
                                target.project(),
                                ref.repositoryId(),
                                ref.id(),
                                thread,
                                AzureDevOpsClient.API_VERSION,
                                target.authHeader(),
                                AzureDevOpsHttp.MAX_BODY_BYTES,
                                payload));
    }

    void setDecision(
            ConnectionTarget connection,
            String secret,
            PullRequestRef ref,
            String reviewerId,
            ReviewDecision decision) {
        ValidatedTarget target = target(connection, secret, ref);
        if (!AzureDevOpsHttp.isSafeSegment(reviewerId)) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid reviewer id");
        }
        ObjectNode body = json.createObjectNode();
        body.put("vote", vote(decision));
        String payload = json.writeValueAsString(body);
        write(
                target,
                "setDecision",
                api ->
                        api.vote(
                                target.uriFactory(),
                                target.project(),
                                ref.repositoryId(),
                                ref.id(),
                                reviewerId,
                                AzureDevOpsClient.API_VERSION,
                                target.authHeader(),
                                AzureDevOpsHttp.MAX_BODY_BYTES,
                                payload));
    }

    static String wireStatus(ThreadStatus status) {
        return switch (status) {
            case OPEN -> "active";
            case RESOLVED -> "fixed";
            case WONT_FIX -> "wontFix";
        };
    }

    static int vote(ReviewDecision decision) {
        return switch (decision) {
            case APPROVE -> 10;
            case APPROVE_WITH_SUGGESTIONS -> 5;
            case RESET -> 0;
            case WAIT -> -5;
            case REJECT -> -10;
            case COMMENT -> throw new ProviderFailure(Outcome.UNREACHABLE, "unsupported decision");
        };
    }

    private String createThreadBody(NewThread thread) {
        ThreadAnchor anchor = thread.anchor();
        ObjectNode root = json.createObjectNode();
        root.put("status", wireStatus(ThreadStatus.OPEN));
        ObjectNode comment = root.putArray("comments").addObject();
        comment.put("parentCommentId", NO_PARENT);
        comment.put("content", thread.body());
        comment.put("commentType", TEXT);
        if (anchor.kind() != AnchorKind.PULL_REQUEST) {
            ObjectNode context = root.putObject("threadContext");
            context.put("filePath", anchor.path());
            if (anchor.kind() == AnchorKind.LINE) {
                String prefix = anchor.side() == Side.LEFT ? "leftFile" : "rightFile";
                position(context.putObject(prefix + "Start"), anchor.startLine());
                position(context.putObject(prefix + "End"), anchor.endLine());
            }
            ObjectNode pr = root.putObject("pullRequestThreadContext");
            ObjectNode iterations = pr.putObject("iterationContext");
            iterations.put("firstComparingIteration", 1);
            iterations.put("secondComparingIteration", numeric(thread.revisionId(), "revision id"));
            if (thread.trackingId() != null) {
                pr.put("changeTrackingId", numeric(thread.trackingId(), "tracking id"));
            }
        }
        return json.writeValueAsString(root);
    }

    private static void position(ObjectNode node, @Nullable Integer line) {
        node.put("line", Objects.requireNonNull(line));
        node.put("offset", 1);
    }

    private static long numeric(@Nullable String value, String what) {
        if (value == null) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "missing " + what);
        }
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException e) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid " + what, e);
        }
    }

    private static ValidatedTarget target(
            ConnectionTarget connection, String secret, PullRequestRef ref) {
        ValidatedTarget target = AzureDevOpsHttp.requireValid(connection, secret);
        if (!AzureDevOpsHttp.isSafeSegment(ref.repositoryId())) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid repository id");
        }
        return target;
    }

    /** Runs one write; a refusal throws, with 403 as the missing write scope. */
    private ProbeResult write(
            ValidatedTarget target,
            String step,
            Function<AzureDevOpsApi, ResponseEntity<byte[]>> call) {
        ProbeResult result = http.execute(target, step, Outcome.NOT_FOUND, call);
        ConnectionCheck rejection = result.rejection();
        if (rejection != null) {
            if (rejection.outcome() == Outcome.MISSING_SCOPE) {
                throw new ProviderFailure(
                        Outcome.MISSING_SCOPE, rejection.detail() + ", needs " + WRITE_SCOPE);
            }
            throw AzureDevOpsHttp.toFailure(rejection);
        }
        return result;
    }

    @Nullable
    private <T> T parse(String body, Class<T> type) {
        try {
            return json.readValue(body, type);
        } catch (JacksonException e) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid response JSON", e);
        }
    }

    @Nullable
    private static CommentThread map(AdoThread thread) {
        if (thread.id() == null) {
            return null;
        }
        List<Comment> comments =
                thread.comments() == null
                        ? List.of()
                        : thread.comments().stream()
                                .filter(Objects::nonNull)
                                .filter(c -> !Boolean.TRUE.equals(c.isDeleted()))
                                .map(AzureDevOpsWriter::map)
                                .filter(Objects::nonNull)
                                .toList();
        boolean system = comments.stream().anyMatch(Comment::system);
        Instant updated =
                thread.lastUpdatedDate() != null ? thread.lastUpdatedDate() : Instant.EPOCH;
        AdoPullRequestContext pr = thread.pullRequestThreadContext();
        Integer revision =
                pr == null || pr.iterationContext() == null
                        ? null
                        : pr.iterationContext().secondComparingIteration();
        return new CommentThread(
                String.valueOf(thread.id()),
                anchor(thread.threadContext()),
                revision == null ? null : String.valueOf(revision),
                status(thread.status()),
                !system,
                comments,
                updated);
    }

    @Nullable
    private static Comment map(AdoComment comment) {
        if (comment.id() == null) {
            return null;
        }
        AdoAuthor author = comment.author();
        Identity identity =
                new Identity(
                        author == null || author.id() == null ? "" : author.id(),
                        author == null || author.displayName() == null ? "" : author.displayName(),
                        false);
        Instant created = comment.publishedDate() != null ? comment.publishedDate() : Instant.EPOCH;
        Instant updated = comment.lastUpdatedDate() != null ? comment.lastUpdatedDate() : created;
        Integer parent = comment.parentCommentId();
        return new Comment(
                String.valueOf(comment.id()),
                parent == null || parent == 0 ? null : String.valueOf(parent),
                identity,
                comment.content() == null ? "" : comment.content(),
                created,
                updated,
                SYSTEM.equalsIgnoreCase(comment.commentType()));
    }

    private static ThreadAnchor anchor(@Nullable AdoThreadContext context) {
        if (context == null || context.filePath() == null) {
            return new ThreadAnchor(AnchorKind.PULL_REQUEST, null, null, null, null);
        }
        Side side = null;
        AdoPosition start = null;
        AdoPosition end = null;
        if (context.rightFileStart() != null) {
            side = Side.RIGHT;
            start = context.rightFileStart();
            end = context.rightFileEnd();
        } else if (context.leftFileStart() != null) {
            side = Side.LEFT;
            start = context.leftFileStart();
            end = context.leftFileEnd();
        }
        if (side == null || start == null || start.line() == null || start.line() < 1) {
            return new ThreadAnchor(AnchorKind.FILE, context.filePath(), null, null, null);
        }
        int endLine = end == null || end.line() == null ? start.line() : end.line();
        return new ThreadAnchor(
                AnchorKind.LINE,
                context.filePath(),
                side,
                start.line(),
                Math.max(start.line(), endLine));
    }

    private static ThreadStatus status(@Nullable String wire) {
        if (wire == null) {
            return ThreadStatus.OPEN;
        }
        return switch (wire) {
            case "fixed", "closed", "byDesign" -> ThreadStatus.RESOLVED;
            case "wontFix" -> ThreadStatus.WONT_FIX;
            default -> ThreadStatus.OPEN;
        };
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoThread(
            Integer id,
            Instant lastUpdatedDate,
            String status,
            AdoThreadContext threadContext,
            AdoPullRequestContext pullRequestThreadContext,
            List<AdoComment> comments) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoThreadContext(
            String filePath,
            AdoPosition rightFileStart,
            AdoPosition rightFileEnd,
            AdoPosition leftFileStart,
            AdoPosition leftFileEnd) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoPosition(Integer line) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoPullRequestContext(AdoIterationContext iterationContext) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoIterationContext(Integer secondComparingIteration) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoComment(
            Integer id,
            Integer parentCommentId,
            AdoAuthor author,
            String content,
            String commentType,
            Boolean isDeleted,
            Instant publishedDate,
            Instant lastUpdatedDate) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoAuthor(String id, String displayName) {}
}
