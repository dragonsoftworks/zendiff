package com.dragonsoftworks.zendiff.shared.provider;

import java.time.Instant;

/**
 * Provider-neutral summary of one open pull request; branch names carry no {@code refs/heads/}
 * prefix.
 */
public record PullRequestSummary(
        long id,
        String title,
        boolean draft,
        String repo,
        String author,
        String authorId,
        String source,
        String target,
        Instant createdAt,
        String url) {}
