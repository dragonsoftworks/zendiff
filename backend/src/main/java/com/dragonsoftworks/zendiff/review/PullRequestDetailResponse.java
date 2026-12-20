package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestState;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;

import org.jspecify.annotations.Nullable;

import java.time.Instant;
import java.util.List;

/** An inbox row plus the full markdown {@code description}. */
public record PullRequestDetailResponse(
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
        String url,
        String description) {}
