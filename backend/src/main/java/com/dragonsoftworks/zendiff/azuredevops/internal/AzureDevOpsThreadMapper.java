package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;
import com.dragonsoftworks.zendiff.shared.provider.Comment;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.Side;
import com.dragonsoftworks.zendiff.shared.provider.ThreadAnchor;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import org.jspecify.annotations.Nullable;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;
import org.mapstruct.ReportingPolicy;

import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

/**
 * Azure DevOps comment thread JSON and its mapping onto the neutral model. Deleted comments and
 * threads left without comments are dropped; the revision of a thread is its {@code
 * secondComparingIteration}; a thread is resolvable unless its first comment is a system one.
 */
@Mapper(unmappedTargetPolicy = ReportingPolicy.ERROR)
interface AzureDevOpsThreadMapper {

    String SYSTEM_COMMENT = "system";

    /** The threads of a list response; anything unreadable is a failed read. */
    static List<AdoThread> parseThreads(JsonMapper json, String body) {
        ThreadList list = AzureDevOpsHttp.parse(json, body, ThreadList.class, "threads");
        if (list.value() == null) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid threads JSON");
        }
        return list.value().stream().filter(Objects::nonNull).toList();
    }

    /** The thread with its live comments; null when it has no id or no live comment. */
    default @Nullable CommentThread toThread(AdoThread thread) {
        if (thread.id() == null) {
            return null;
        }
        List<Comment> comments =
                thread.liveComments().stream()
                        .filter(c -> c.id() != null)
                        .map(this::toComment)
                        .toList();
        return comments.isEmpty() ? null : build(thread, comments);
    }

    @Mapping(target = "id", source = "thread.id")
    @Mapping(target = "anchor", source = "thread.threadContext", qualifiedByName = "anchor")
    @Mapping(
            target = "revisionId",
            source = "thread.pullRequestThreadContext",
            qualifiedByName = "revision")
    @Mapping(target = "status", source = "thread.status", qualifiedByName = "threadStatus")
    @Mapping(target = "resolvable", expression = "java(!comments.getFirst().system())")
    @Mapping(target = "comments", source = "comments")
    @Mapping(target = "updatedAt", expression = "java(updatedAt(thread, comments))")
    CommentThread build(AdoThread thread, List<Comment> comments);

    @Mapping(target = "parentId", source = "parentCommentId", qualifiedByName = "parentId")
    @Mapping(target = "author", source = "author", qualifiedByName = "author")
    @Mapping(target = "body", source = "content", qualifiedByName = "text")
    @Mapping(target = "createdAt", expression = "java(published(comment))")
    @Mapping(target = "updatedAt", expression = "java(edited(comment))")
    @Mapping(
            target = "system",
            expression = "java(SYSTEM_COMMENT.equalsIgnoreCase(comment.commentType()))")
    Comment toComment(AdoComment comment);

    default Instant updatedAt(AdoThread thread, List<Comment> comments) {
        return thread.lastUpdatedDate() != null
                ? thread.lastUpdatedDate()
                : comments.stream()
                        .map(Comment::updatedAt)
                        .max(Instant::compareTo)
                        .orElse(Instant.EPOCH);
    }

    default Instant published(AdoComment comment) {
        return comment.publishedDate() != null ? comment.publishedDate() : Instant.EPOCH;
    }

    default Instant edited(AdoComment comment) {
        return comment.lastUpdatedDate() != null ? comment.lastUpdatedDate() : published(comment);
    }

    @Named("text")
    default String text(@Nullable String value) {
        return value == null ? "" : value;
    }

    @Named("parentId")
    default @Nullable String parentId(@Nullable Long parent) {
        return parent == null || parent <= 0 ? null : String.valueOf(parent);
    }

    @Named("author")
    default Identity author(@Nullable AdoAuthor author) {
        return author == null
                ? new Identity("", "", false)
                : new Identity(
                        text(author.id()),
                        text(author.displayName()),
                        Boolean.TRUE.equals(author.isContainer()));
    }

    @Named("anchor")
    default ThreadAnchor anchor(@Nullable AdoThreadContext context) {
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

    @Named("revision")
    default @Nullable String revision(@Nullable AdoPullRequestContext context) {
        if (context == null
                || context.iterationContext() == null
                || context.iterationContext().secondComparingIteration() == null) {
            return null;
        }
        return String.valueOf(context.iterationContext().secondComparingIteration());
    }

    @Named("threadStatus")
    default ThreadStatus status(@Nullable String status) {
        return switch (status == null ? "" : status.toLowerCase(Locale.ROOT)) {
            case "fixed", "closed", "bydesign" -> ThreadStatus.RESOLVED;
            case "wontfix" -> ThreadStatus.WONT_FIX;
            default -> ThreadStatus.OPEN;
        };
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ThreadList(List<AdoThread> value) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoThread(
            Long id,
            String status,
            Boolean isDeleted,
            Instant lastUpdatedDate,
            AdoThreadContext threadContext,
            AdoPullRequestContext pullRequestThreadContext,
            List<AdoComment> comments) {

        boolean isLive() {
            return !Boolean.TRUE.equals(isDeleted);
        }

        /** Comments that are present and not deleted; empty when the thread has none. */
        List<AdoComment> liveComments() {
            if (comments == null) {
                return List.of();
            }
            return comments.stream().filter(Objects::nonNull).filter(AdoComment::isLive).toList();
        }
    }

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
    record AdoPullRequestContext(AdoIterationContext iterationContext) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoIterationContext(Integer secondComparingIteration) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoComment(
            Long id,
            Long parentCommentId,
            String commentType,
            String content,
            Boolean isDeleted,
            Instant publishedDate,
            Instant lastUpdatedDate,
            AdoAuthor author) {

        boolean isLive() {
            return !Boolean.TRUE.equals(isDeleted);
        }

        /** Written by a person, not generated by Azure DevOps (pushes, votes, merges). */
        boolean byPerson() {
            return !SYSTEM_COMMENT.equalsIgnoreCase(commentType);
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoAuthor(String id, String displayName, Boolean isContainer) {}
}
