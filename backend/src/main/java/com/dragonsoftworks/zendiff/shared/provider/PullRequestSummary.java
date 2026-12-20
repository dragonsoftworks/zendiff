package com.dragonsoftworks.zendiff.shared.provider;

import java.time.Instant;
import java.util.List;

/**
 * Provider-neutral summary of one pull request; branch names carry no {@code refs/heads/} prefix,
 * {@code repositoryId} is the provider's stable repository id ({@code repo} is its name). {@code
 * updatedAt} is the last activity (comments, pushes), never before {@code createdAt}; {@code
 * commentCount} counts comments written by people, not system messages.
 */
public record PullRequestSummary(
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
        String url) {

    public PullRequestSummary {
        reviewers = List.copyOf(reviewers);
    }
}
