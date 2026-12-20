package com.dragonsoftworks.zendiff.review;

import java.time.Instant;

/** One open pull request shown in the inbox. */
public record PullRequestResponse(
        long id,
        String title,
        boolean draft,
        String repo,
        String author,
        String source,
        String target,
        Instant createdAt,
        boolean mine,
        String url) {}
