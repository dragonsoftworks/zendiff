package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestState;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;

import org.jspecify.annotations.Nullable;

import java.time.Instant;
import java.util.List;

/**
 * One pull request shown in the inbox; {@code updatedAt} is its last activity and {@code mine}
 * whether the current user created it; {@code myDecision} is the current user's decision as a
 * reviewer, null when they have none; {@code awaitingMyVote} is true when they are a required
 * reviewer by name and have not voted yet.
 */
public record PullRequestResponse(
        long id,
        String title,
        boolean draft,
        PullRequestState state,
        String repositoryId,
        String repo,
        Identity author,
        List<Reviewer> reviewers,
        String source,
        String target,
        Instant createdAt,
        Instant updatedAt,
        int commentCount,
        boolean mine,
        @Nullable ReviewDecision myDecision,
        boolean awaitingMyVote,
        String url) {}
