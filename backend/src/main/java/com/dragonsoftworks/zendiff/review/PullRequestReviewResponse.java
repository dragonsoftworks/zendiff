package com.dragonsoftworks.zendiff.review;

import org.jspecify.annotations.Nullable;

import java.util.List;

/**
 * Everything the review screen needs in one answer: the latest revision's files, the threads and
 * the paths viewed at their current object id; {@code revisionId} is null before the first push.
 */
public record PullRequestReviewResponse(
        PullRequestDetailResponse pullRequest,
        List<RevisionResponse> revisions,
        @Nullable String revisionId,
        List<FileChangeResponse> files,
        int skippedFiles,
        List<CommentThreadResponse> threads,
        List<String> viewed) {}
